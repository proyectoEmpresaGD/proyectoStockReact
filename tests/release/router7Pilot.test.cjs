'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const work = read('.github/workflows/piloto-react-router-7.yml');
const app = read('src/App.jsx');
const risk = read('scripts/checkDependencyRisks.cjs');
const integrity = read('scripts/verifyDependencyLocks.cjs');
const lock = JSON.parse(read('package-lock.json'));
const pkg = JSON.parse(read('package.json'));
test('La revisión declara un lock coherente tanto antes como después del piloto', () => {
  const dom = lock.packages['node_modules/react-router-dom'].version;
  const core = lock.packages['node_modules/react-router'].version;
  assert.equal(dom, core);
  assert.ok(dom === '6.30.6' || /^7\.18\.(?:[5-9]|[1-9]\d+)$/.test(dom), `Versión inesperada ${dom}`);
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies);
  assert.equal(pkg.dependencies['react-router-dom'], dom === '6.30.6' ? '^6.30.6' : dom);
});
test('La puerta de riesgos reconoce tanto v6 como 7 anteriores al parche', () => {
  assert.match(risk, /atLeast\(routerCoreVersion, '7\.18\.0'\)/);
  assert.match(risk, /atLeast\(routerDomVersion, '7\.18\.0'\)/);
  assert.match(risk, /routerCoreVersion !== routerDomVersion/);
  assert.match(integrity, /'7\.18\.5'/);
});
test('Migración solo manual y sin permisos de escritura o despliegue', () => {
  assert.match(work, /workflow_dispatch:/);
  assert.match(work, /contents: read/);
  assert.doesNotMatch(work, /push:|pull_request:|deploy:|secrets\./);
  assert.match(work, /react-router@7\.18\.5 react-router-dom@7\.18\.5/);
});
test('El lock se genera en el runner y se valida con npm ci; nunca se inventa', () => {
  assert.match(work, /npm install --save-exact/);
  assert.match(work, /npm ci --no-audit/);
  assert.match(work, /git diff --binary -- package\.json package-lock\.json/);
  assert.match(work, /upload-artifact@v4/);
});
test('HashRouter, rutas protegidas e informes admin permanecen inalterados', () => {
  assert.match(app, /HashRouter as Router/);
  assert.match(app, /path="\/informes-comerciales" element=\{<ProtectedRoute allowedRoles=\{\['admin', 'comercial'\]\}>/);
  assert.match(app, /path="\/centro-informes" element=\{<ProtectedRoute allowedRoles=\{\['admin'\]\}>/);
  assert.match(work, /router7:smoke/);
});
test('Línea base de rutas: la verificación estática independiente pasa', () => {
  const result = spawnSync(process.execPath, ['scripts/router7RouteBaseline.cjs'], {cwd: root, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /50 rutas/);
});
test('El smoke de compatibilidad reproduce la forma de las Routes anidadas y sus queries', () => {
  const smoke = read('scripts/router7RouteSmoke.mjs');
  assert.match(smoke, /path: '\/\*'/);
  assert.match(smoke, /initialEntries: \[initialEntry\]/);
  assert.match(smoke, /HashRouter, MemoryRouter, Route, Routes, useLocation/);
  assert.match(smoke, /\/stock\?buscar=/);
});
