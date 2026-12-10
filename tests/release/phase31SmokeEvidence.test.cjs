'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeEvidence, validateEvidence, EXPECTED, MAX_AGE_MS } = require('../../scripts/phase31SmokeEvidence.cjs');
const { evaluate } = require('../../scripts/phase29ReleaseReadiness.cjs');
const { DOMAINS, REQUIRED_TECH } = require('../../scripts/phase28IntegrationGate.cjs');
const now = Date.parse('2026-12-03T10:00:00Z');
const digest = 'c'.repeat(64);
const okChecks = () => EXPECTED.map((name) => ({ name, status: 'PASS', httpStatus: name.startsWith('no-auth:') ? 403 : 200 }));
const fresh = () => makeEvidence(okChecks(), digest, new Date(now));

// La prueba anterior exigía solo el PASS resumido: ahora también se exige cada GET.
test('una evidencia completa de GET anónimos tiene cobertura exacta y huella correcta', () => {
  const record = fresh();
  assert.equal(record.outcome, 'PASS');
  assert.deepEqual(validateEvidence(record, digest, now), { ok: true, reasons: [] });
  assert.equal(record.checks.length, EXPECTED.length);
});
test('rechaza una ruta protegida omitida aunque las demás pasen', () => {
  const record = fresh(); record.checks.pop();
  assert.ok(validateEvidence(record, digest, now).reasons.includes('COBERTURA_SMOKE_INCOMPLETA'));
});
test('rechaza rutas extra y nombres duplicados en la lista', () => {
  const extra = fresh(); extra.checks.push({ name: 'no-auth:/api/extra', status: 'PASS', httpStatus: 403 });
  assert.equal(validateEvidence(extra, digest, now).ok, false);
  const duplicate = fresh(); duplicate.checks[2] = duplicate.checks[3];
  assert.equal(validateEvidence(duplicate, digest, now).ok, false);
});
test('rechaza 200 anónimo, redirecciones y 404 para rutas protegidas', () => {
  for (const status of [200, 302, 404]) {
    const record = fresh(); record.checks[2].httpStatus = status;
    assert.ok(validateEvidence(record, digest, now).reasons.some((reason) => reason.startsWith('CHECK_SMOKE_INVALIDO:')));
  }
});
test('rechaza un frontend o health sin 200 aunque haya el número correcto de checks', () => {
  const record = fresh(); record.checks[0].httpStatus = 302;
  assert.equal(validateEvidence(record, digest, now).ok, false);
  const health = fresh(); health.checks[1].httpStatus = 503;
  assert.equal(validateEvidence(health, digest, now).ok, false);
});
test('rechaza huella distinta, evidencia caducada y fecha futura', () => {
  assert.ok(validateEvidence(fresh(), 'd'.repeat(64), now).reasons.includes('HUELLA_SMOKE_NO_COINCIDE'));
  assert.ok(validateEvidence(fresh(), digest, now + MAX_AGE_MS + 1).reasons.includes('SMOKE_CADUCADO_O_SIN_FECHA'));
  assert.ok(validateEvidence(fresh(), digest, now - 6 * 60_000).reasons.includes('SMOKE_CADUCADO_O_SIN_FECHA'));
});
test('no declara PASS si una comprobación falla o falta el resultado', () => {
  const checks = okChecks(); checks[2].status = 'FAIL';
  const fail = makeEvidence(checks, digest, new Date(now));
  assert.equal(fail.outcome, 'FAIL');
  assert.equal(validateEvidence(fail, digest, now).ok, false);
  assert.equal(validateEvidence(null, digest, now).ok, false);
});
test('la evidencia no guarda cuerpos, cookies, tokens ni URLs completas', () => {
  const raw = okChecks().map((entry) => ({ ...entry, body: 'TOKEN=secreto', headers: { cookie: 'secreto' }, url: 'https://test:secreto@ejemplo' }));
  const serial = JSON.stringify(makeEvidence(raw, digest, new Date(now)));
  for (const forbidden of ['TOKEN=', 'secreto', 'cookie', 'https://']) assert.ok(!serial.includes(forbidden));
});
test('la puerta de publicación no admite PASS de staging sin evidencia por ruta', () => {
  const date = new Date(now).toISOString();
  const integration = { sourceDigest: digest, generatedAt: date, runtime: { node: '24.0.0' },
    prerequisites: { node24: true, frontendDeps: true, backendDeps: true },
    decision: { offlineStatus: 'PASS', technicalStatus: 'PASS', stagingReadOnlyStatus: 'PASS' },
    results: [
      ...DOMAINS.map((name) => ({ type: 'suite', name, status: 'PASS', counts: { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0 } })),
      ...REQUIRED_TECH.map((name) => ({ type: 'technical', name, status: 'PASS' })),
      { type: 'staging', name: 'staging-anonimo', status: 'PASS' },
    ],
  };
  const technical = { generatedAt: date, sourceDigest: digest, technicalGate: 'PASS',
    frontendDepsPresent: true, backendDepsPresent: true,
    results: Array.from({ length: 8 }, (_, i) => ({ name: `step-${i}`, status: 'PASS' })) };
  const context = { integration, technical, sourceDigest: digest, now };
  assert.ok(evaluate(context).reasons.includes('STAGING_ANONIMO_NO_VALIDADO'));
  context.stagingEvidence = fresh();
  assert.equal(evaluate(context).status, 'PENDING_HUMAN_REVIEW');
  context.stagingEvidence.checks[2].httpStatus = 200;
  assert.ok(evaluate(context).reasons.includes('STAGING_ANONIMO_NO_VALIDADO'));
});
