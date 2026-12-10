'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DOMAINS, REQUIRED_TECH, summarizeTap, evaluate: integrationGate, isCompleteSuiteCounts } = require('../../scripts/phase28IntegrationGate.cjs');
const { evaluate: releaseGate } = require('../../scripts/phase29ReleaseReadiness.cjs');
const { makeEvidence, EXPECTED } = require('../../scripts/phase31SmokeEvidence.cjs');

const now = Date.parse('2026-12-03T11:00:00Z');
const digest = 'f'.repeat(64);
const complete = (n = 2) => ({ tests: n, pass: n, fail: 0, cancelled: 0, skipped: 0, todo: 0 });
const suites = () => DOMAINS.map((name) => ({ name, type: 'suite', status: 'PASS', counts: complete() }));
function evidence() {
  const timestamp = new Date(now).toISOString();
  return {
    sourceDigest: digest,
    now,
    integration: {
      generatedAt: timestamp, sourceDigest: digest, runtime: { node: '24.1.0' },
      prerequisites: { node24: true, frontendDeps: true, backendDeps: true },
      decision: { offlineStatus: 'PASS', technicalStatus: 'PASS', stagingReadOnlyStatus: 'PASS' },
      results: [
        ...suites(),
        ...REQUIRED_TECH.map((name) => ({ name, type: 'technical', status: 'PASS' })),
        { name: 'staging-anonimo', type: 'staging', status: 'PASS' },
      ],
    },
    technical: {
      generatedAt: timestamp, sourceDigest: digest, technicalGate: 'PASS',
      frontendDepsPresent: true, backendDepsPresent: true,
      results: Array.from({ length: 8 }, (_, i) => ({ name: `step-${i}`, status: 'PASS' })),
    },
    stagingEvidence: makeEvidence(EXPECTED.map((name) => ({
      name, status: 'PASS', httpStatus: name.startsWith('no-auth:') ? 401 : 200,
    })), digest, new Date(now)),
  };
}

test('una ejecución TAP correcta identifica tests, pass, fail, cancelled, skipped y todo', () => {
  assert.deepEqual(summarizeTap('# tests 2\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n'), complete());
});
test('la verificación distingue cobertura completa de pruebas omitidas o sin resumen', () => {
  assert.equal(isCompleteSuiteCounts(complete()), true);
  for (const changes of [{ skipped: 1 }, { todo: 1 }, { cancelled: 1 }, { tests: 0, pass: 0 },
    { pass: 1 }, { fail: 1 }, { skipped: null }, { todo: undefined }, { cancelled: undefined }]) {
    assert.equal(isCompleteSuiteCounts({ ...complete(), ...changes }), false, JSON.stringify(changes));
  }
});
test('una suite omitida bloquea la matriz integral aunque devuelva PASS', () => {
  for (const changes of [{ skipped: 1 }, { todo: 1 }, { cancelled: 1 }, { tests: null }, { pass: 0 }, { fail: 1 }]) {
    const results = [...suites(), ...REQUIRED_TECH.map((name) => ({ name, type: 'technical', status: 'PASS' }))];
    results[0].counts = { ...results[0].counts, ...changes };
    const result = integrationGate(results, { node24: true, frontendDeps: true, backendDeps: true }, false);
    assert.equal(result.offlineStatus, 'FAIL', JSON.stringify(changes));
    assert.equal(result.technicalStatus, 'BLOCKED');
  }
});
test('una matriz con una suite duplicada no se considera prueba completa', () => {
  const results = [...suites(), suites()[0], ...REQUIRED_TECH.map((name) => ({ name, type: 'technical', status: 'PASS' }))];
  assert.equal(integrationGate(results, { node24: true, frontendDeps: true, backendDeps: true }, false).offlineStatus, 'FAIL');
});
test('la revisión de release rechaza suites omitidas aunque los resúmenes digan PASS', () => {
  assert.equal(releaseGate(evidence()).status, 'PENDING_HUMAN_REVIEW');
  for (const changes of [{ skipped: 1 }, { todo: 1 }, { cancelled: 1 }, { pass: null }, { tests: 0 }]) {
    const ctx = evidence(); ctx.integration.results[0].counts = { ...ctx.integration.results[0].counts, ...changes };
    ctx.integration.decision.offlineStatus = 'PASS';
    assert.ok(releaseGate(ctx).reasons.includes(`SUITE_NO_VERIFICADA:${DOMAINS[0]}`), JSON.stringify(changes));
  }
});
test('la revisión rechaza suites duplicadas o sin resumen verificable', () => {
  const ctx = evidence(); ctx.integration.results.push({ ...ctx.integration.results[0] });
  assert.ok(releaseGate(ctx).reasons.includes(`SUITE_NO_VERIFICADA:${DOMAINS[0]}`));
  ctx.integration.results.pop(); delete ctx.integration.results[0].counts;
  assert.ok(releaseGate(ctx).reasons.includes(`SUITE_NO_VERIFICADA:${DOMAINS[0]}`));
});
