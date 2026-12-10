#!/usr/bin/env node
// Prueba de compatibilidad de runtime para CI. Necesita React + React Router instalados.
// Replica la disposición de <Routes> anidados bajo /* para detectar cambios de splat en v7.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HashRouter, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
const require = createRequire(import.meta.url);
const baseline = JSON.parse(readFileSync(new URL('../tests/ux/phase4RouteBaseline.json', import.meta.url), 'utf8'));
const domVersion = require('react-router-dom/package.json').version;
assert.match(domVersion, /^7\.\d+\.\d+$/, 'Este smoke debe ejecutarse con React Router v7 instalado');
assert.equal(typeof HashRouter, 'function', 'HashRouter no exportado por react-router-dom');
assert.equal(typeof MemoryRouter, 'function');
const leafRoutes = baseline.appRoutePaths.filter((p) => !['/*', '*', '/login'].includes(p));
function Marker({ route }) {
  const location = useLocation();
  return h('span', { 'data-route': route, 'data-search': location.search }, route);
}
function Content() {
  return h(Routes, null,
    ...leafRoutes.map((path) => h(Route, { key: path, path, element: h(Marker, { route: path }) })),
    h(Route, { path: '*', element: h(Marker, { route: 'NO_ENCONTRADA' }) }),
  );
}
function AppFixture({ initialEntry }) {
  return h(MemoryRouter, { initialEntries: [initialEntry] },
    h(Routes, null,
      h(Route, { path: '/login', element: h(Marker, { route: '/login' }) }),
      h(Route, { path: '/*', element: h(Content) }),
    ),
  );
}
function check(entry, expected, query = '') {
  const html = renderToStaticMarkup(h(AppFixture, { initialEntry: entry }));
  assert.ok(html.includes(`data-route="${expected}"`), `No coincide ${entry} => ${expected}. HTML: ${html.slice(0, 300)}`);
  if (query) assert.ok(html.includes(`data-search="${query.replaceAll('&','&amp;')}"`), `Query perdido en ${entry}`);
}
for (const route of leafRoutes) check(route, route);
check('/login', '/login');
check('/stock?buscar=PERCHA&pagina=2', '/stock', '?buscar=PERCHA&pagina=2');
check('/clients?codpais=FR', '/clients', '?codpais=FR');
check('/rrhh/jornada', '/rrhh/jornada');
check('/ruta-que-no-existe', 'NO_ENCONTRADA');
console.log(`PASS: ${leafRoutes.length} rutas anidadas de la línea base + login, parámetros de búsqueda y 404 en React Router ${domVersion}.`);
console.log('NOTA: fixture SSR; no sustituye tests reales de HashRouter, permisos de usuarios o navegadores.');
