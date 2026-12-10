#!/usr/bin/env node
'use strict';
// Fase 28: regresión por dominios y evidencia reproducible, sin escrituras ni red.
// Este comando NO ejecuta E2E ni valida producción. El smoke de staging requiere --staging
// y las confirmaciones explícitas del script stagingReadOnlySmoke.cjs.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { snapshot } = require('./phase29SourceSnapshot.cjs');
const { validateEvidence } = require('./phase31SmokeEvidence.cjs');
const root = path.resolve(__dirname, '..');
const outputDir = path.join(root, 'reports', 'phase28');

const DOMAINS = Object.freeze([
  'autenticacion-permisos', 'stock-catalogos', 'sga-reservas',
  'clientes', 'facturacion', 'informes', 'intrastat', 'interfaz-integracion',
]);

function findTests(dir, prefix = '') {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((entry) => {
      const relative = path.posix.join(prefix || dir, entry.name);
      if (entry.isDirectory()) return findTests(relative, relative);
      return entry.isFile() && /\.test\.(?:js|mjs|cjs)$/.test(entry.name) ? [relative] : [];
    });
}

function domainFor(file) {
  if (/^tests\/(auth|security)\//.test(file)) return 'autenticacion-permisos';
  if (/^tests\/(stock|catalogos|performance)\//.test(file)) return 'stock-catalogos';
  if (/^tests\/(sga|reservas)\//.test(file)) return 'sga-reservas';
  if (/^tests\/clients\//.test(file) || /analyticsReportClientSearch/.test(file)) return 'clientes';
  if (/^tests\/(facturacion|gastos)\//.test(file)) return 'facturacion';
  if (/^server\/tests\/intrastat/i.test(file) || /intrastatIsolatedReader/.test(file)) return 'intrastat';
  if (/^server\/tests\//.test(file) || /^tests\/(reportsHub|reportNavigation)/.test(file)) return 'informes';
  return 'interfaz-integracion';
}

function manifest(files = [...findTests('tests'), ...findTests('server/tests')]) {
  const groups = Object.fromEntries(DOMAINS.map((key) => [key, []]));
  for (const file of files) groups[domainFor(file)].push(file);
  return groups;
}

function summarizeTap(output) {
  const read = (key) => {
    const matches = [...output.matchAll(new RegExp(`^# ${key} (\\d+)$`, 'gm'))];
    return matches.length ? Number(matches[matches.length - 1][1]) : null;
  };
  return { tests: read('tests'), pass: read('pass'), fail: read('fail'), cancelled: read('cancelled'), skipped: read('skipped'), todo: read('todo') };
}

// Una salida exitosa sin resumen TAP completo, o con casos omitidos/todo,
// no constituye evidencia suficiente para aprobar una versión candidata.
function isCompleteSuiteCounts(counts) {
  const names = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
  return counts && names.every((name) => Number.isSafeInteger(counts[name]) && counts[name] >= 0) &&
    counts.tests > 0 && counts.pass === counts.tests &&
    counts.fail === 0 && counts.cancelled === 0 && counts.skipped === 0 && counts.todo === 0;
}

function runCommand(name, cmd, args, { condition = true, reason = '', env = process.env } = {}) {
  if (!condition) return { name, status: 'BLOCKED', reason };
  const started = Date.now();
  const result = spawnSync(cmd, args, {
    cwd: root, encoding: 'utf8', env: { ...env, NODE_ENV: 'test', APP_SCHEMA_MODE: 'verify' },
    maxBuffer: 32 * 1024 * 1024, shell: process.platform === 'win32' && cmd.endsWith('.cmd'),
  });
  const log = path.join(outputDir, `${name}.log`);
  const output = (result.stdout || '') + '\n' + (result.stderr || '');
  fs.writeFileSync(log, output, 'utf8');
  const counts = args.includes('--test') ? summarizeTap(output) : null;
  const complete = !counts || isCompleteSuiteCounts(counts);
  return {
    name, status: result.status === 0 && !result.error && complete ? 'PASS' : 'FAIL',
    exitCode: result.status, durationMs: Date.now() - started,
    log: path.relative(root, log).replace(/\\/g, '/'),
    ...(counts ? { counts } : {}),
    ...(counts && !complete ? { reason: 'TAP_INCOMPLETO_O_CASOS_OMITIDOS' } : {}),
    ...(result.error ? { error: result.error.code || 'ERROR_AL_EJECUTAR' } : {}),
  };
}

const REQUIRED_TECH = Object.freeze(['imports', 'css', 'locks', 'runtime', 'riesgos-dependencias', 'lint', 'build']);

function evaluate(results, prerequisites, withStaging) {
  const suites = results.filter((r) => r.type === 'suite');
  const offlineStatus = suites.length === DOMAINS.length && DOMAINS.every((name) => {
    const matching = suites.filter((r) => r.name === name);
    return matching.length === 1 && matching[0].status === 'PASS' && isCompleteSuiteCounts(matching[0].counts);
  }) ? 'PASS' : 'FAIL';
  const techStatus = Object.values(prerequisites).every(Boolean)
    && REQUIRED_TECH.every((name) => results.some((r) => r.type === 'technical' && r.name === name && r.status === 'PASS'))
    && results.filter((r) => r.type === 'technical').every((r) => r.status === 'PASS')
    && offlineStatus === 'PASS' ? 'PASS' : 'BLOCKED';
  const smoke = results.find((r) => r.name === 'staging-anonimo');
  return {
    offlineStatus, technicalStatus: techStatus,
    stagingReadOnlyStatus: withStaging ? (smoke?.status || 'NOT_RUN') : 'NOT_RUN',
    productionReady: false,
    nextAction: 'Ejecutar build y E2E reales por roles en staging, resolver riesgos y obtener aprobación expresa antes de publicar',
  };
}

function main(argv = process.argv.slice(2)) {
  const withStaging = argv.includes('--staging');
  if (argv.some((a) => a !== '--staging')) {
    console.error('Uso: node scripts/phase28IntegrationGate.cjs [--staging]');
    return 2;
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const groups = manifest();
  const frontendDeps = fs.existsSync(path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'));
  const backendDeps = ['pg', 'multer'].every((name) => fs.existsSync(path.join(root, 'server', 'node_modules', name)));
  const prerequisites = {
    node24: /^24\./.test(process.versions.node), frontendDeps, backendDeps,
  };
  const results = [];
  const opts = { env: process.env };
  for (const [domain, files] of Object.entries(groups)) {
    if (!files.length) {
      results.push({ name: domain, type: 'suite', status: 'FAIL', reason: 'Área sin archivos de prueba' });
      continue;
    }
    const result = runCommand(domain, process.execPath, ['--experimental-vm-modules', '--test', '--test-concurrency=3', ...files], opts);
    results.push({ ...result, type: 'suite', files: files.length });
    console.log(`${result.status} ${domain}: ${result.counts?.pass ?? '?'} / ${result.counts?.tests ?? '?'} pruebas`);
  }
  const technical = [
    ['imports', 'scripts/checkReachableImports.cjs'],
    ['css', 'scripts/checkStyleImports.cjs'],
    ['locks', 'scripts/verifyDependencyLocks.cjs'],
    ['runtime', 'scripts/checkRuntime.js'],
  ];
  for (const [name, script] of technical) {
    results.push({ ...runCommand(name, process.execPath, [script]), type: 'technical' });
  }
  results.push({ ...runCommand('riesgos-dependencias', process.execPath, ['scripts/checkDependencyRisks.cjs', '--fail-on-open']), type: 'technical' });
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  for (const [name, script] of [['lint', 'lint'], ['build', 'build']]) {
    results.push({ ...runCommand(name, npm, ['run', script], { condition: frontendDeps, reason: 'No instalado npm ci en frontend' }), type: 'technical' });
  }
  if (withStaging) {
    const evidenceFile = path.join(outputDir, 'staging-anonimo.json');
    // No reutilizar un PASS de una ejecución anterior, ni aunque el código sea idéntico.
    fs.rmSync(evidenceFile, { force: true });
    const executed = runCommand('staging-anonimo', process.execPath, ['scripts/stagingReadOnlySmoke.cjs']);
    let evidence = null;
    try { evidence = JSON.parse(fs.readFileSync(evidenceFile, 'utf8')); } catch { /* sin evidencia */ }
    const verdict = validateEvidence(evidence, snapshot().digest);
    results.push({ ...executed, type: 'staging',
      status: executed.status === 'PASS' && verdict.ok ? 'PASS' : 'FAIL',
      evidence: evidence ? 'reports/phase28/staging-anonimo.json' : null,
      coverage: evidence?.checks?.length || 0,
      ...(verdict.ok ? {} : { reasons: verdict.reasons }),
    });
  }
  const decision = evaluate(results, prerequisites, withStaging);
  const report = {
    name: 'APP STOCK Fase 28: matriz de integración', generatedAt: new Date().toISOString(), sourceDigest: snapshot().digest,
    runtime: { node: process.versions.node, platform: process.platform }, prerequisites,
    scope: 'Pruebas offline reales y smoke anónimo opcional. NO sustituye E2E por rol.',
    domains: Object.fromEntries(Object.entries(groups).map(([domain, files]) => [domain, { testFiles: files.length }])),
    results, decision,
    manualPending: [
      'Login/logout y expiración de sesión real',
      'Usuarios admin, comercial, almacén y contabilidad con datos sintéticos',
      'Reservas, picking/SGA y entradas en empresa TEST aislada y con reversión',
      'Facturación: solamente lectura/comparación, sin modificar facturas ni cifras',
      'Conciliación pantalla/Excel/PDF y series H/HH en informes comerciales',
      'Responsive y teclado en navegadores reales',
      'Revisión de CVE abiertas y pruebas del cambio a React Router 7',
    ],
  };
  fs.writeFileSync(path.join(outputDir, 'resultado.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\nIntegración offline: ${decision.offlineStatus}; puerta técnica: ${decision.technicalStatus}; staging: ${decision.stagingReadOnlyStatus}`);
  console.log('Producción: NO AUTORIZADA. Evidencias en reports/phase28/resultado.json');
  return decision.offlineStatus === 'PASS' && decision.technicalStatus === 'PASS'
    && (!withStaging || decision.stagingReadOnlyStatus === 'PASS') ? 0 : 1;
}

if (require.main === module) process.exitCode = main();
module.exports = { DOMAINS, REQUIRED_TECH, findTests, domainFor, manifest, summarizeTap, isCompleteSuiteCounts, evaluate, main };
