#!/usr/bin/env node
'use strict';
// Evidencia minimizada del smoke: no se almacenan cookies, tokens, cuerpos ni URL completas.
// Esta comprobación NO es una atestación remota del binario desplegado ni sustituye E2E.
const { PROTECTED } = require('./stagingReadOnlySmoke.cjs');
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const EXPECTED = Object.freeze(['frontend-html', 'api-health', ...PROTECTED.map((route) => `no-auth:${route}`)]);
const DIGEST = /^[a-f0-9]{64}$/;

function validateEvidence(evidence, sourceDigest, now = Date.now()) {
  const reasons = [];
  if (!evidence || typeof evidence !== 'object' || evidence.schemaVersion !== 1 ||
      evidence.scope !== 'anonymous-get-only') {
    return { ok: false, reasons: ['FORMATO_SMOKE_INVALIDO'] };
  }
  if (!DIGEST.test(sourceDigest || '') || evidence.sourceDigest !== sourceDigest) {
    reasons.push('HUELLA_SMOKE_NO_COINCIDE');
  }
  const at = Date.parse(evidence.generatedAt || '');
  if (!Number.isFinite(at) || at > now + 5 * 60_000 || now - at > MAX_AGE_MS) {
    reasons.push('SMOKE_CADUCADO_O_SIN_FECHA');
  }
  const checks = evidence.checks;
  if (!Array.isArray(checks) || checks.length !== EXPECTED.length ||
      new Set(checks.map((entry) => entry?.name)).size !== EXPECTED.length) {
    reasons.push('COBERTURA_SMOKE_INCOMPLETA');
  } else {
    const byName = new Map(checks.map((item) => [item.name, item]));
    for (const name of EXPECTED) {
      const check = byName.get(name);
      if (!check || check.status !== 'PASS' ||
          !(name.startsWith('no-auth:') ? [401, 403].includes(check.httpStatus) : check.httpStatus === 200)) {
        reasons.push(`CHECK_SMOKE_INVALIDO:${name}`);
      }
    }
  }
  if (evidence.outcome !== 'PASS') reasons.push('SMOKE_NO_SUPERADO');
  return { ok: reasons.length === 0, reasons };
}

function makeEvidence(results, sourceDigest, date = new Date()) {
  const document = {
    schemaVersion: 1,
    scope: 'anonymous-get-only',
    generatedAt: date.toISOString(),
    sourceDigest,
    checks: results.map(({ name, status, httpStatus }) => ({ name, status, ...(Number.isInteger(httpStatus) ? { httpStatus } : {}) })),
  };
  const verdict = validateEvidence({ ...document, outcome: 'PASS' }, sourceDigest, date.getTime());
  return { ...document, outcome: verdict.ok ? 'PASS' : 'FAIL' };
}

module.exports = { makeEvidence, validateEvidence, EXPECTED, MAX_AGE_MS };
