import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requireAnalyticsReportsAccess } from '../../server/middlewares/requireAnalyticsReportsAccess.js';
import { requireStockWriteAccess } from '../../server/middlewares/requireStockWriteAccess.js';
import { requireRouteAccess } from '../../server/middlewares/requireRouteAccess.js';
import { userCanAccessRoute } from '../../src/utils/roleAccessConfig.js';

const read = (file) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
function execute(middleware, user) {
  const response = {
    statusCode: 200, payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
  let nextCalled = 0;
  middleware({ user }, response, () => { nextCalled += 1; });
  return { status: response.statusCode, passed: nextCalled === 1 };
}

test('la API de informes contables es exclusivamente admin, incluso con allow individual', () => {
  const users = [
    [undefined, 401],
    [{ role: 'comercial', route_access: { '/informes-comerciales': 'allow' } }, 403],
    [{ role: 'administracion', route_access: { '/centro-informes': 'allow' } }, 403],
    [{ role: 'almacen' }, 403],
    [{ role: 'admin' }, 200],
  ];
  for (const [user, expected] of users) {
    const result = execute(requireAnalyticsReportsAccess, user);
    assert.equal(result.status, expected);
    assert.equal(result.passed, expected === 200);
  }
});

test('el frontend no concede informes comerciales a otro rol, aunque tenga allow', () => {
  for (const route of ['/informes', '/informes-comerciales', '/centro-informes']) {
    for (const role of ['comercial', 'administracion', 'almacen', 'contabilidad', 'ventas']) {
      assert.equal(userCanAccessRoute(role, route, { [route]: 'allow' }), role === 'comercial' && route !== '/centro-informes', `${role}: ${route}`);
    }
    assert.equal(userCanAccessRoute('admin', route), true);
  }
});

test('Facturación mantiene sus permisos independientes de la restricción de Informes', () => {
  const billing = requireRouteAccess('/analitica-facturacion', 'administracion', 'administrativo', 'contabilidad');
  assert.deepEqual(execute(billing, undefined), { status: 401, passed: false });
  assert.deepEqual(execute(billing, { role: 'administracion' }), { status: 200, passed: true });
  assert.deepEqual(execute(billing, { role: 'administracion', route_access: { '/analitica-facturacion': 'deny' } }), { status: 403, passed: false });
  assert.equal(execute(requireAnalyticsReportsAccess, { role: 'administracion' }).passed, false);
});

test('escribir stock exige rol y acceso no denegado; visualizar no equivale a editar', () => {
  for (const [user, expected] of [
    [undefined, 401], [{ role: 'comercial' }, 403], [{ role: 'ventas' }, 403],
    [{ role: 'almacen', route_access: { '/stock': 'deny' } }, 403],
    [{ role: 'almacen' }, 200], [{ role: 'compras' }, 200], [{ role: 'admin' }, 200],
  ]) {
    const result = execute(requireStockWriteAccess, user);
    assert.equal(result.status, expected, JSON.stringify(user));
    assert.equal(result.passed, expected === 200);
  }
});

test('servidor protege módulos críticos antes de montar sus routers', () => {
  const index = read('server/index.js');
  for (const base of [
    '/api/stock', '/api/clients', '/api/reservas', '/api/sga/cdi', '/api/commercial-reports',
    '/api/analytics', '/api/intrastat', '/api/jornada', '/api/stocklotes',
  ]) {
    const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(index, new RegExp(`app\\.use\\(["']${escaped}["'],\\s*authMiddleware,`), base);
  }
  assert.match(read('server/routes/commercialReports.js'), /router\.use\([\s\S]*?requireCommercialReportsAccess\(req, res, next\)/);
  assert.match(read('server/routes/analytics.js'), /router\.get\('\/reports\/download', requireAnalyticsReportsAccess/);
});

test('las rutas protegidas sin middleware global mantienen guardas internas', () => {
  for (const file of ['server/routes/agenda.js', 'server/routes/visitaRoutes.js', 'server/routes/notas.js']) {
    assert.match(read(file), /router\.use\(authMiddleware/);
  }
  assert.match(read('server/routes/verify.js'), /router\.post\('\/batch', authMiddleware,/);
});
