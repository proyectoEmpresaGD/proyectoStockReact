'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { snapshot, listFiles, compare } = require('../../scripts/phase29SourceSnapshot.cjs');
const { evaluate, isRecent, asMarkdown, MAX_AGE_MS } = require('../../scripts/phase29ReleaseReadiness.cjs');
const { DOMAINS, REQUIRED_TECH } = require('../../scripts/phase28IntegrationGate.cjs');
const { makeEvidence, EXPECTED } = require('../../scripts/phase31SmokeEvidence.cjs');
const fakeDigest = 'a'.repeat(64);
const now = Date.parse('2026-12-03T08:00:00.000Z');
function evidence() {
  const generatedAt = new Date(now).toISOString();
  const integration = {
    generatedAt, sourceDigest: fakeDigest, runtime: { node: '24.21.0' },
    prerequisites: { node24: true, frontendDeps: true, backendDeps: true },
    decision: { offlineStatus: 'PASS', technicalStatus: 'PASS', stagingReadOnlyStatus: 'PASS' },
    results: [
      ...DOMAINS.map((name) => ({ name, type: 'suite', status: 'PASS', counts: { tests: 5, pass: 5, fail: 0, cancelled: 0, skipped: 0, todo: 0 } })),
      ...REQUIRED_TECH.map((name) => ({ name, type: 'technical', status: 'PASS' })),
      { name: 'staging-anonimo', type: 'staging', status: 'PASS' },
    ],
  };
  const technical = {
    generatedAt, sourceDigest: fakeDigest, technicalGate: 'PASS', backendDepsPresent: true, frontendDepsPresent: true,
    results: Array.from({ length: 8 }, (_, i) => ({ name: `check-${i}`, status: 'PASS' })),
  };
  const checks = EXPECTED.map((name) => ({ name, status: 'PASS', httpStatus: name.startsWith('no-auth:') ? 401 : 200 }));
  const stagingEvidence = makeEvidence(checks, fakeDigest, new Date(now));
  return { integration, technical, stagingEvidence, sourceDigest: fakeDigest, now };
}
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'stock-phase29-')); }

test('la huella es determinista y omite logs, binarios, credenciales y archivos de usuario', () => {
  const dir = tmp();
  try {
    for (const [file, value] of Object.entries({
      'src/App.jsx': 'export default 1', 'server/index.js': 'export const a = 1',
      'server/uploads/document.js': 'private', 'server/.env': 'PASSWORD=hidden',
      'reports/phase28/resultado.json': '{}', 'tests/a.test.cjs': 'test', 'package.json': '{}',
    })) {
      const target = path.join(dir, file); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, value);
    }
    assert.deepEqual(listFiles(dir), ['package.json', 'server/index.js', 'src/App.jsx', 'tests/a.test.cjs']);
    const first = snapshot(dir), second = snapshot(dir);
    assert.equal(first.digest, second.digest);
    assert.equal(first.digest.length, 64);
    assert.ok(!JSON.stringify(first).includes('PASSWORD'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('detecta modificación y archivos nuevos o eliminados en la huella', () => {
  const dir = tmp();
  try {
    fs.mkdirSync(path.join(dir, 'src'));
    fs.writeFileSync(path.join(dir, 'src', 'App.jsx'), 'A');
    const original = snapshot(dir);
    fs.writeFileSync(path.join(dir, 'src', 'App.jsx'), 'B');
    fs.writeFileSync(path.join(dir, 'src', 'new.js'), 'C');
    let diff = compare(original, snapshot(dir));
    assert.deepEqual(diff.modified, ['src/App.jsx']);
    assert.deepEqual(diff.added, ['src/new.js']);
    assert.equal(diff.same, false);
    fs.rmSync(path.join(dir, 'src', 'App.jsx'));
    diff = compare(original, snapshot(dir));
    assert.deepEqual(diff.removed, ['src/App.jsx']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('rechaza manifiestos corruptos', () => {
  assert.throws(() => compare({}, snapshot(tmp())), /inválido/);
});

test('no declara producción autorizada aunque TODO lo automatizado pase', () => {
  const decision = evaluate(evidence());
  assert.equal(decision.status, 'PENDING_HUMAN_REVIEW');
  assert.equal(decision.technicalEvidence, 'PASS');
  assert.equal(decision.releaseAuthorized, false);
  assert.equal(decision.deploymentPerformed, false);
  assert.equal(decision.stagingSmoke, 'PASS');
  assert.ok(decision.manualPending.some((entry) => /backup/i.test(entry)));
});

test('un smoke de staging que pasa no sustituye E2E ni aprobación', () => {
  const ctx = evidence(); ctx.integration.decision.stagingReadOnlyStatus = 'PASS';
  const result = evaluate(ctx);
  assert.equal(result.stagingSmoke, 'PASS');
  assert.equal(result.releaseAuthorized, false);
  assert.equal(result.status, 'PENDING_HUMAN_REVIEW');
});

test('bloquea informes ausentes o huella de código distinta', () => {
  assert.equal(evaluate({ sourceDigest: fakeDigest, now }).status, 'BLOCKED');
  const ctx = evidence(); ctx.integration.sourceDigest = 'b'.repeat(64);
  assert.ok(evaluate(ctx).reasons.includes('CODIGO_CAMBIADO_DESDE_MATRIZ'));
  ctx.integration.sourceDigest = fakeDigest; ctx.technical.sourceDigest = 'b'.repeat(64);
  assert.ok(evaluate(ctx).reasons.includes('CODIGO_CAMBIADO_DESDE_FASE7'));
});

test('impide reutilizar resultados caducados o futuros', () => {
  assert.equal(isRecent(new Date(now - MAX_AGE_MS - 1).toISOString(), now), false);
  assert.equal(isRecent(new Date(now + 6 * 60_000).toISOString(), now), false);
  const ctx = evidence(); ctx.integration.generatedAt = new Date(now - MAX_AGE_MS - 1).toISOString();
  assert.ok(evaluate(ctx).reasons.includes('MATRIZ_FASE28_CADUCADA_O_SIN_FECHA'));
});

test('exige exactamente Node 24, dependencias instaladas y regresión completa', () => {
  const ctx = evidence();
  ctx.integration.runtime.node = '22.16.0';
  ctx.integration.prerequisites.backendDeps = false;
  ctx.integration.results[0].counts.fail = 1;
  const reasons = evaluate(ctx).reasons;
  assert.ok(reasons.includes('FASE28_NODE24_NO_COMPROBADO'));
  assert.ok(reasons.includes('DEPENDENCIAS_O_RUNTIME_INCOMPLETOS'));
  assert.ok(reasons.some((text) => text.startsWith('SUITE_NO_VERIFICADA:')));
});

test('no acepta resultados de lint, build o vulnerabilidades faltantes', () => {
  const ctx = evidence();
  ctx.integration.results = ctx.integration.results.filter((r) => r.name !== 'riesgos-dependencias' && r.name !== 'build');
  const reasons = evaluate(ctx).reasons;
  assert.ok(reasons.includes('CHECK_NO_SUPERADO:riesgos-dependencias'));
  assert.ok(reasons.includes('CHECK_NO_SUPERADO:build'));
});

test('no confunde informe técnico incompleto con comprobaciones realizadas', () => {
  const ctx = evidence(); ctx.technical.results[0].status = 'BLOCKED';
  assert.ok(evaluate(ctx).reasons.includes('PRUEBAS_TECNICAS_FASE7_INCOMPLETAS'));
});

test('el resumen de cierre es explícito sobre publicación y pruebas manuales', () => {
  const result = evaluate(evidence());
  const text = asMarkdown({ sourceDigest: fakeDigest, sourceFiles: 12, decision: result });
  assert.match(text, /Publicación autorizada:\*\* NO/);
  assert.match(text, /E2E/);
  assert.match(text, /SHA-256/);
});

test('ambas puertas guardan la huella del código para evitar evidencias reutilizadas', () => {
  const root = path.resolve(__dirname, '../..');
  for (const file of ['scripts/phase28IntegrationGate.cjs', 'scripts/phase7Validate.cjs']) {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(src, /sourceDigest: snapshot\(\)\.digest/);
  }
});
