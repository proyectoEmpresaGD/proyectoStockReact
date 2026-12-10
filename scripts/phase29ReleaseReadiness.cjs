#!/usr/bin/env node
'use strict';
// Puerta SOLO documental para revisar una versión candidata: nunca despliega ni autoriza producción.
// Cruza evidencias de las fases 7, 28 y una huella SHA-256 del checkout actual.
const fs = require('node:fs');
const path = require('node:path');
const { snapshot } = require('./phase29SourceSnapshot.cjs');
const { DOMAINS, REQUIRED_TECH, isCompleteSuiteCounts } = require('./phase28IntegrationGate.cjs');
const { validateEvidence } = require('./phase31SmokeEvidence.cjs');
const root = path.resolve(__dirname, '..');
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const PENDING_MANUAL = Object.freeze([
  'E2E con sesiones y roles reales sobre staging aislado (admin, comercial, almacén, contabilidad)',
  'Conciliación de stock, SGA, clientes, Facturación en solo lectura e informes con fixtures',
  'Smoke anónimo de staging autorizado, responsive y accesibilidad en navegadores reales',
  'Resultado completo de npm audit frontend/backend y resolución o aceptación formal de riesgos',
  'Paridad Intrastat con archivos autorizados y migración verificada de React Router',
  'Backup restaurable de aplicación Y base de datos de staging, rollback ensayado',
  'Aprobación humana documentada para cualquier despliegue (nunca automática)',
]);
function isRecent(timestamp, now) {
  const date = Date.parse(timestamp || '');
  return Number.isFinite(date) && date <= now + 5 * 60_000 && now - date <= MAX_AGE_MS;
}
function evaluate({ integration, technical, stagingEvidence, sourceDigest, now = Date.now() }) {
  const reasons = [];
  const requireThat = (ok, code) => { if (!ok) reasons.push(code); };
  const validSource = typeof sourceDigest === 'string' && /^[a-f0-9]{64}$/.test(sourceDigest);
  requireThat(validSource, 'HUELLA_CODIGO_NO_DISPONIBLE');
  requireThat(Boolean(integration), 'FALTA_MATRIZ_FASE28');
  requireThat(Boolean(technical), 'FALTA_PUERTA_FASE7');
  const evidenceCheck = validateEvidence(stagingEvidence, sourceDigest, now);
  if (integration) {
    requireThat(isRecent(integration.generatedAt, now), 'MATRIZ_FASE28_CADUCADA_O_SIN_FECHA');
    requireThat(integration.sourceDigest === sourceDigest && validSource, 'CODIGO_CAMBIADO_DESDE_MATRIZ');
    requireThat(integration.runtime?.node?.startsWith('24.'), 'FASE28_NODE24_NO_COMPROBADO');
    requireThat(Object.values(integration.prerequisites || {}).length === 3 &&
      Object.values(integration.prerequisites).every((item) => item === true), 'DEPENDENCIAS_O_RUNTIME_INCOMPLETOS');
    requireThat(integration.decision?.offlineStatus === 'PASS', 'REGRESION_INTEGRAL_NO_VERDE');
    requireThat(integration.decision?.technicalStatus === 'PASS', 'PUERTA_TECNICA_FASE28_BLOQUEADA');
    // No basta con marcar PASS en el resumen: debe existir la ejecución real
    // del smoke anónimo dentro de la matriz Fase 28. No sustituye E2E por rol.
    requireThat(integration.decision?.stagingReadOnlyStatus === 'PASS' &&
      integration.results?.some((entry) => entry.type === 'staging' &&
        entry.name === 'staging-anonimo' && entry.status === 'PASS') &&
      evidenceCheck.ok, 'STAGING_ANONIMO_NO_VALIDADO');
    for (const domain of DOMAINS) {
      const matching = integration.results?.filter((entry) => entry.type === 'suite' && entry.name === domain) || [];
      requireThat(matching.length === 1 && matching[0].status === 'PASS' &&
        isCompleteSuiteCounts(matching[0].counts), `SUITE_NO_VERIFICADA:${domain}`);
    }
    for (const tech of REQUIRED_TECH) {
      requireThat(integration.results?.some((entry) => entry.type === 'technical' && entry.name === tech && entry.status === 'PASS'),
        `CHECK_NO_SUPERADO:${tech}`);
    }
  }
  if (technical) {
    requireThat(isRecent(technical.generatedAt, now), 'FASE7_CADUCADA_O_SIN_FECHA');
    requireThat(technical.sourceDigest === sourceDigest && validSource, 'CODIGO_CAMBIADO_DESDE_FASE7');
    requireThat(technical.technicalGate === 'PASS', 'PUERTA_FASE7_NO_VERDE');
    requireThat(technical.backendDepsPresent === true && technical.frontendDepsPresent === true, 'INSTALACION_INCOMPLETA');
    requireThat(Array.isArray(technical.results) && technical.results.length >= 8 &&
      technical.results.every((entry) => entry.status === 'PASS'), 'PRUEBAS_TECNICAS_FASE7_INCOMPLETAS');
  }
  const stagingSmoke = integration?.decision?.stagingReadOnlyStatus === 'PASS' &&
    integration.results?.some((entry) => entry.type === 'staging' &&
      entry.name === 'staging-anonimo' && entry.status === 'PASS') && evidenceCheck.ok ? 'PASS' : 'NOT_VERIFIED';
  const unique = [...new Set(reasons)];
  return {
    status: unique.length ? 'BLOCKED' : 'PENDING_HUMAN_REVIEW',
    technicalEvidence: unique.length ? 'NOT_VALIDATED' : 'PASS',
    stagingSmoke,
    reasons: unique,
    manualPending: PENDING_MANUAL,
    releaseAuthorized: false,
    deploymentPerformed: false,
  };
}
function load(relative) {
  try { return JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8')); }
  catch { return null; }
}
function asMarkdown(report) {
  const lines = [
    '# APP STOCK — Fase 29: revisión de publicación', '',
    `**Estado:** ${report.decision.status}. **Publicación autorizada:** NO.`, '',
    `Huella SHA-256 del código y pruebas: \`${report.sourceDigest}\`.`,
    `Archivos incluidos en la huella: ${report.sourceFiles}.`, '',
    '## Requisitos automáticos no superados', '',
    ...(report.decision.reasons.length ? report.decision.reasons.map((r) => `- FAIL: ${r}`) : ['- Ninguno en los informes disponibles; aún requiere validación humana.']),
    '', '## Comprobaciones manuales obligatorias', '',
    ...report.decision.manualPending.map((r) => `- NOT_RUN / PENDIENTE: ${r}`),
    '', 'La mera existencia de este archivo no certifica ni despliega ninguna versión.',
  ];
  return lines.join('\n') + '\n';
}
function main(args = process.argv.slice(2)) {
  if (args.length || process.env.CI_RELEASE_AUTO_APPROVE) {
    console.error('Uso: node scripts/phase29ReleaseReadiness.cjs (sin opciones ni aprobación automática)');
    return 2;
  }
  const source = snapshot();
  const integration = load('reports/phase28/resultado.json');
  const technical = load('reports/phase7/resultado.json');
  const stagingEvidence = load('reports/phase28/staging-anonimo.json');
  const decision = evaluate({ integration, technical, stagingEvidence, sourceDigest: source.digest });
  const report = {
    name: 'APP STOCK Fase 29 — preflight de publicación (no es autorización)',
    generatedAt: new Date().toISOString(),
    sourceDigest: source.digest, sourceFiles: Object.keys(source.files).length,
    inputs: ['reports/phase28/resultado.json', 'reports/phase28/staging-anonimo.json', 'reports/phase7/resultado.json'],
    decision,
  };
  const dir = path.join(root, 'reports', 'phase29');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'resultado.json'), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, 'RELEASE_READINESS.md'), asMarkdown(report));
  console.log(`Revisión: ${decision.status}; evidencia técnica: ${decision.technicalEvidence}`);
  for (const reason of decision.reasons) console.error('BLOQUEO:', reason);
  console.log('La aprobación humana, el respaldo y los E2E siguen siendo obligatorios. NUNCA despliega.');
  console.log('Detalle: reports/phase29/RELEASE_READINESS.md');
  return decision.technicalEvidence === 'PASS' ? 0 : 1;
}
if (require.main === module) process.exitCode = main();
module.exports = { evaluate, isRecent, asMarkdown, main, MAX_AGE_MS, PENDING_MANUAL };
