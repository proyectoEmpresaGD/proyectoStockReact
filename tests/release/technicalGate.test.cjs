'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gateDecision } = require('../../scripts/phase7Validate.cjs');

test('no aprueba una suite si falta una dependencia del backend', () => {
  assert.equal(gateDecision([{ name: 'test', status: 'PASS' }], false).technicalGate, 'NOT_VALIDATED');
});
test('una auditoría de riesgos abierta debe bloquear la validación', () => {
  const status = gateDecision([{ name: 'runtime', status: 'PASS' }, { name: 'dependency-risk-gate', status: 'FAIL' }], true);
  assert.equal(status.technicalGate, 'NOT_VALIDATED');
  assert.equal(status.releaseStatus, 'BLOCKED_TECHNICAL_GATE');
});
test('superar checks técnicos todavía deja E2E y aprobación pendientes', () => {
  const result = gateDecision([{ name: 'runtime', status: 'PASS' }, { name: 'build', status: 'PASS' }], true);
  assert.equal(result.technicalGate, 'PASS');
  assert.equal(result.releaseStatus, 'PENDING_STAGING_E2E_AND_APPROVAL');
});
test('la puerta ejecuta el inventario de dependencias en modo bloqueante', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../scripts/phase7Validate.cjs'), 'utf8');
  assert.match(source, /launch\('dependency-risk-gate',[\s\S]*?checkDependencyRisks\.cjs', '--fail-on-open'/);
});
