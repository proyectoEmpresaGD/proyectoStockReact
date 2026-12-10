#!/usr/bin/env node
'use strict';
// Comprobación local sin despliegue ni conexiones deliberadas a producción.
// NO instala dependencias, ejecuta migraciones ni inicia el backend.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { snapshot } = require('./phase29SourceSnapshot.cjs');
const { summarizeTap, isCompleteSuiteCounts } = require('./phase28IntegrationGate.cjs');
const root = path.resolve(__dirname, '..');
const reportDir = path.join(root, 'reports', 'phase7');

function allTests(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(dir, entry.name);
    if (entry.isDirectory()) return allTests(name);
    return entry.isFile() && /\.test\.(?:js|cjs|mjs)$/.test(entry.name) ? [name] : [];
  });
}

function launch(name, cmd, args, condition = true) {
  const dest = path.join(reportDir, name + '.log');
  if (!condition) return { name, status: 'BLOCKED', reason: 'Dependencias locales no instaladas', log: null };
  const started = Date.now();
  const p = spawnSync(cmd, args, {
    cwd: root, shell: process.platform === 'win32' && cmd === 'npm.cmd', encoding: 'utf8', maxBuffer: 24 * 1024 * 1024,
    // Las pruebas automáticas se ejecutan con configuración de test; no se arranca servidor.
    env: { ...process.env, NODE_ENV: 'test', APP_SCHEMA_MODE: 'verify' },
  });
  const output = (p.stdout || '') + '\n' + (p.stderr || '');
  fs.writeFileSync(dest, output, 'utf8');
  const counts = args.includes('--test') ? summarizeTap(output) : null;
  const complete = !counts || isCompleteSuiteCounts(counts);
  const status = p.status === 0 && !p.error && complete ? 'PASS' : 'FAIL';
  const result = { name, status, exitCode: p.status, durationMs: Date.now() - started, log: path.relative(root, dest),
    ...(counts ? { counts } : {}),
    ...(counts && !complete ? { reason: 'TAP_INCOMPLETO_O_CASOS_OMITIDOS' } : {}) };
  if (p.error) result.error = p.error.message;
  const summary = output.match(/^# (?:tests|pass|fail|skipped) \d+$/gm);
  if (summary) result.summary = summary;
  console.log(`${status === 'PASS' ? 'OK' : 'ERROR'} ${name} (${result.durationMs} ms)${summary ? ': ' + summary.join(', ') : ''}`);
  if (status === 'FAIL') {
    const matches = output.match(/^(?:not ok .*|(?:npm )?error .*|Error \[ERR_MODULE_NOT_FOUND\].*|# fail \d+)$/gm);
    for (const line of (matches || []).slice(0, 12)) console.log('  ' + line);
    console.log('  Detalles: ' + result.log);
  }
  return result;
}

function gateDecision(results, backendDepsPresent) {
  const technicalGate = results.every((item) => item.status === 'PASS') && backendDepsPresent
    ? 'PASS' : 'NOT_VALIDATED';
  return {
    technicalGate,
    releaseStatus: technicalGate === 'PASS'
      ? 'PENDING_STAGING_E2E_AND_APPROVAL'
      : 'BLOCKED_TECHNICAL_GATE',
  };
}

function main() {
  fs.mkdirSync(reportDir, { recursive: true });
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const hasFrontendDeps = fs.existsSync(path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'));
  const hasBackendDeps = fs.existsSync(path.join(root, 'server', 'node_modules', 'pg'))
      && fs.existsSync(path.join(root, 'server', 'node_modules', 'multer'));
  const results = [
    launch('runtime', process.execPath, ['scripts/checkRuntime.js']),
    launch('dependency-locks', process.execPath, ['scripts/verifyDependencyLocks.cjs']),
    launch('css-imports', process.execPath, ['scripts/checkStyleImports.cjs']),
    launch('relative-imports', process.execPath, ['scripts/checkReachableImports.cjs']),
    // La inspección informativa no bloqueaba aunque hubiera CVE abiertas.
    // Esta comprobación sí impide declarar correcta la puerta técnica.
    launch('dependency-risk-gate', process.execPath, ['scripts/checkDependencyRisks.cjs', '--fail-on-open']),
    launch('full-unit-suite', process.execPath, ['--test', '--test-concurrency=3', ...allTests(path.join(root, 'tests'))]),
    launch('eslint', npm, ['run', 'lint'], hasFrontendDeps),
    launch('frontend-build', npm, ['run', 'build'], hasFrontendDeps),
  ];
  const summary = {
    tool: 'APP STOCK / Fase 7 - puerta local de validación',
    generatedAt: new Date().toISOString(), sourceDigest: snapshot().digest,
    versions: { node: process.versions.node, npmExpected: '11.x', nodeExpected: '24.x' },
    frontendDepsPresent: hasFrontendDeps, backendDepsPresent: hasBackendDeps,
    ...gateDecision(results, hasBackendDeps),
    results,
    pendingManual: ['Staging: ejecutar node scripts/stagingReadOnlySmoke.cjs tras arrancar frontend/backend aislados', 'Staging: flujos E2E por rol', 'Responsive real y accesibilidad asistida', 'TLS/ERP/Neon en entorno aislado', 'Pruebas de backup y reversión'],
  };
  const filename = path.join(reportDir, 'resultado.json');
  fs.writeFileSync(filename, JSON.stringify(summary, null, 2) + '\n');
  console.log(`\nPuerta técnica: ${summary.technicalGate}. Publicación: ${summary.releaseStatus}`);
  console.log(`Informe: ${path.relative(root, filename)}`);
  if (!hasBackendDeps) console.log('AVISO: faltan dependencias del backend; las pruebas de carga pueden fallar por este motivo.');
  if (!hasFrontendDeps) console.log('AVISO: sin npm ci del frontend, lint y build figuran BLOQUEADOS.');
  if (summary.technicalGate !== 'PASS') process.exitCode = 1;
}
if (require.main === module) main();
module.exports = { gateDecision, allTests };
