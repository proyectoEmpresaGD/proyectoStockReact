'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DOMAINS, REQUIRED_TECH, manifest, domainFor, summarizeTap, evaluate } = require('../../scripts/phase28IntegrationGate.cjs');
const { PROTECTED, smoke } = require('../../scripts/stagingReadOnlySmoke.cjs');

test('inventario de pruebas cubre los ocho dominios y no duplica archivos', () => {
  const groups = manifest();
  assert.deepEqual(Object.keys(groups), DOMAINS);
  assert.ok(Object.values(groups).every((files) => files.length > 0));
  const all = Object.values(groups).flat();
  assert.equal(new Set(all).size, all.length, 'No duplicar tests en varios dominios');
  assert.ok(all.some((file) => file.endsWith('phase28Contracts.test.mjs')));
});

test('Facturación, SGA, stock y los informes tienen una categoría distinta', () => {
  assert.equal(domainFor('tests/facturacion/mejorasFacturacion.test.js'), 'facturacion');
  assert.equal(domainFor('tests/sga/sgaRules.test.js'), 'sga-reservas');
  assert.equal(domainFor('tests/stock/controlStock.test.js'), 'stock-catalogos');
  assert.equal(domainFor('server/tests/commercialReports.test.mjs'), 'informes');
  assert.equal(domainFor('server/tests/intrastatComprasFlujo.test.mjs'), 'intrastat');
});

test('lector TAP conserva cifras reales del proceso y no inventa éxitos', () => {
  assert.deepEqual(summarizeTap('# tests 3\n# pass 2\n# fail 1\n'), { tests: 3, pass: 2, fail: 1, cancelled: null, skipped: null, todo: null });
  assert.deepEqual(summarizeTap('Error: no se pudo ejecutar'), { tests: null, pass: null, fail: null, cancelled: null, skipped: null, todo: null });
});

test('una suite que falla bloquea la validación offline y técnica', () => {
  const results = DOMAINS.map((name) => ({ name, type: 'suite', status: 'PASS', counts: { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0 } }));
  results[1].status = 'FAIL';
  const decision = evaluate(results, { node24: true, frontendDeps: true, backendDeps: true }, false);
  assert.equal(decision.offlineStatus, 'FAIL');
  assert.equal(decision.technicalStatus, 'BLOCKED');
  assert.equal(decision.productionReady, false);
});

test('aun con suites y checks correctos, la producción no queda autorizada', () => {
  const results = DOMAINS.map((name) => ({ name, type: 'suite', status: 'PASS', counts: { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0 } }));
  results.push(...REQUIRED_TECH.map((name) => ({ name, type: 'technical', status: 'PASS' })));
  const decision = evaluate(results, { node24: true, frontendDeps: true, backendDeps: true }, false);
  assert.equal(decision.offlineStatus, 'PASS');
  assert.equal(decision.technicalStatus, 'PASS');
  assert.equal(decision.stagingReadOnlyStatus, 'NOT_RUN');
  assert.equal(decision.productionReady, false);
});

test('no aprueba la puerta cuando faltan comprobaciones técnicas obligatorias', () => {
  const results = DOMAINS.map((name) => ({ name, type: 'suite', status: 'PASS', counts: { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0 } }));
  assert.equal(evaluate(results, { node24: true, frontendDeps: true, backendDeps: true }, false).technicalStatus, 'BLOCKED');
});

test('el staging sin autorización explicita no se da por superado', () => {
  const results = DOMAINS.map((name) => ({ name, type: 'suite', status: 'PASS', counts: { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0, todo: 0 } }));
  results.push({ name: 'staging-anonimo', status: 'FAIL' });
  const decision = evaluate(results, { node24: true, frontendDeps: true, backendDeps: true }, true);
  assert.equal(decision.stagingReadOnlyStatus, 'FAIL');
  assert.equal(decision.productionReady, false);
});

test('smoke cubre informes, Facturación y demás rutas con solo GET anónimo', async () => {
  for (const endpoint of ['/api/stock', '/api/clients', '/api/commercial-reports/preview',
    '/api/analytics/dashboard', '/api/analytics/reports/download', '/api/sga/cdi/status',
    '/api/jornada/meta', '/api/agenda/overview']) {
    assert.ok(PROTECTED.includes(endpoint), endpoint);
  }
  const called = [];
  const results = await smoke({ frontend: new URL('http://127.0.0.1:5173/'), api: new URL('http://127.0.0.1:1234/') }, async (url) => {
    called.push(url.pathname);
    if (url.pathname === '/') return { status: 200, body: '<div id="root"></div>' };
    if (url.pathname === '/api/health') return { status: 200, body: '{"ok":true}' };
    return { status: 403, body: '{}' };
  });
  assert.ok(results.every((item) => item.status === 'PASS'));
  assert.equal(called.length, PROTECTED.length + 2);
});

test('cualquier 200 anónimo en un módulo protege mal y produce FAIL', async () => {
  const result = await smoke({ frontend: new URL('http://127.0.0.1:5173/'), api: new URL('http://127.0.0.1:1234/') }, async (url) => {
    if (url.pathname === '/') return { status: 200, body: '<div id="root"></div>' };
    if (url.pathname === '/api/health') return { status: 200, body: '{"ok":true}' };
    return { status: url.pathname === '/api/commercial-reports/preview' ? 200 : 401, body: '{}' };
  });
  assert.equal(result.find((r) => r.name === 'no-auth:/api/commercial-reports/preview').status, 'FAIL');
});
