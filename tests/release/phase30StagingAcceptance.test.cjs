'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { listFiles, snapshot, compare } = require('../../scripts/phase29SourceSnapshot.cjs');
const { evaluate } = require('../../scripts/phase29ReleaseReadiness.cjs');
const { DOMAINS, REQUIRED_TECH } = require('../../scripts/phase28IntegrationGate.cjs');
const { makeEvidence, EXPECTED } = require('../../scripts/phase31SmokeEvidence.cjs');

const stamp = '2026-12-03T08:00:00.000Z';
const now = Date.parse(stamp);
const digest = 'b'.repeat(64);
function evidence() {
  return {
    sourceDigest: digest, now,
    integration: {
      generatedAt: stamp, sourceDigest: digest, runtime: { node: '24.1.0' },
      prerequisites: { node24: true, frontendDeps: true, backendDeps: true },
      decision: { offlineStatus: 'PASS', technicalStatus: 'PASS', stagingReadOnlyStatus: 'NOT_RUN' },
      results: [
        ...DOMAINS.map((name) => ({ name, type: 'suite', status: 'PASS', counts: { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0, todo: 0 } })),
        ...REQUIRED_TECH.map((name) => ({ name, type: 'technical', status: 'PASS' })),
      ],
    },
    technical: {
      generatedAt: stamp, sourceDigest: digest, technicalGate: 'PASS',
      backendDepsPresent: true, frontendDepsPresent: true,
      results: Array.from({ length: 8 }, (_, i) => ({ name: `step-${i}`, status: 'PASS' })),
    },
  };
}
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'stock-phase30-')); }
function write(base, file, content) {
  const target = path.join(base, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

test('la aceptación NO avanza sin smoke de staging ejecutado', () => {
  const result = evaluate(evidence());
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.stagingSmoke, 'NOT_VERIFIED');
  assert.ok(result.reasons.includes('STAGING_ANONIMO_NO_VALIDADO'));
  assert.equal(result.releaseAuthorized, false);
});
test('no acepta una bandera PASS sin el resultado de la comprobación', () => {
  const ctx = evidence(); ctx.integration.decision.stagingReadOnlyStatus = 'PASS';
  assert.ok(evaluate(ctx).reasons.includes('STAGING_ANONIMO_NO_VALIDADO'));
});
test('una ejecución de staging que falle bloquea aun si el resumen afirma PASS', () => {
  const ctx = evidence(); ctx.integration.decision.stagingReadOnlyStatus = 'PASS';
  ctx.integration.results.push({ name: 'staging-anonimo', type: 'staging', status: 'FAIL' });
  assert.ok(evaluate(ctx).reasons.includes('STAGING_ANONIMO_NO_VALIDADO'));
});
test('smoke real registrado y resumen coherente avanza SOLO a revisión humana', () => {
  const ctx = evidence(); ctx.integration.decision.stagingReadOnlyStatus = 'PASS';
  ctx.integration.results.push({ name: 'staging-anonimo', type: 'staging', status: 'PASS' });
  ctx.stagingEvidence = makeEvidence(EXPECTED.map((name) => ({ name, status: 'PASS', httpStatus: name.startsWith('no-auth:') ? 401 : 200 })), digest, new Date(now));
  const result = evaluate(ctx);
  assert.equal(result.status, 'PENDING_HUMAN_REVIEW');
  assert.equal(result.stagingSmoke, 'PASS');
  assert.equal(result.releaseAuthorized, false);
  assert.equal(result.deploymentPerformed, false);
});
test('huella incluye traducciones, logos binarios y otros assets públicos', () => {
  const dir = tmp();
  try {
    write(dir, 'src/main.jsx', 'export default true');
    write(dir, 'public/locales/es/instructions.json', '{"title":"Hola"}');
    write(dir, 'public/logos/logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    write(dir, 'public/data/world.json', '{}');
    const files = listFiles(dir);
    assert.ok(files.includes('public/locales/es/instructions.json'));
    assert.ok(files.includes('public/logos/logo.png'));
    assert.ok(files.includes('public/data/world.json'));
    const before = snapshot(dir);
    write(dir, 'public/locales/es/instructions.json', '{"title":"Adiós"}');
    write(dir, 'public/logos/logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x48]));
    const diff = compare(before, snapshot(dir));
    assert.equal(diff.same, false);
    assert.deepEqual(diff.modified, ['public/locales/es/instructions.json', 'public/logos/logo.png']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('añadir o quitar recursos de public invalida la huella', () => {
  const dir = tmp();
  try {
    write(dir, 'public/logo.svg', '<svg/>');
    const before = snapshot(dir);
    write(dir, 'public/new.svg', '<svg/>');
    assert.deepEqual(compare(before, snapshot(dir)).added, ['public/new.svg']);
    fs.rmSync(path.join(dir, 'public/logo.svg'));
    assert.deepEqual(compare(before, snapshot(dir)).removed, ['public/logo.svg']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('no incluye secretos, uploads, enlaces simbólicos ni ficheros privados', (t) => {
  const dir = tmp();
  try {
    write(dir, 'public/.env', 'SECRET=1');
    write(dir, 'public/uploads/customer.json', '{"private":true}');
    write(dir, 'server/.env', 'DATABASE_URL=private');
    write(dir, 'public/logo.svg', '<svg/>');
    try { fs.symlinkSync(path.join(dir, 'server/.env'), path.join(dir, 'public/external.svg')); }
    catch (e) { t.diagnostic(`Sin permisos para crear enlace simbólico: ${e.message}`); }
    const files = listFiles(dir);
    assert.deepEqual(files, ['public/logo.svg']);
    assert.ok(!JSON.stringify(snapshot(dir)).includes('SECRET'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
