import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const baseline = JSON.parse(read('tests/ux/phase4RouteBaseline.json'));
const app = read('src/App.jsx');
const menu = read('src/components/navbar.jsx');
const stock = read('src/pages/paginaStock.jsx');
const stockCards = read('src/components/productos/ProductTable.jsx');
const css = read('src/styles/phase4-design.css');
const literals = (source, pattern) => [...new Set([...source.matchAll(pattern)].map((match) => match[1]))].sort();

test('no se pierden rutas React ni destinos de navegación', () => {
  assert.deepEqual(literals(app, /\bpath=["']([^"']+)/g), baseline.appRoutePaths);
  assert.deepEqual(literals(menu, /\bto:\s*["']([^"']+)/g), baseline.sidebarTargets);
});

test('se conserva el filtrado de permisos y el acceso de prueba al SGA', () => {
  assert.match(menu, /userCanAccessRoute\(role, link\.to, user\?\.route_access\)/);
  assert.match(menu, /canAccessSgaPreview\(user\)/);
  assert.match(menu, /requiresVacationAccess/);
  assert.match(menu, /filterLinksByRole\(Array\.isArray\(group\.sublinks\)/);
  assert.match(app, /<ProtectedRoute allowedRoles=\{\['admin'\]\}>/);
});

test('navegación accesible y grupos plegables por teclado', () => {
  assert.match(menu, /<nav\s+id="cjm-primary-navigation"/);
  assert.match(menu, /aria-expanded=\{expanded\}/);
  assert.match(menu, /aria-controls=\{`cjm-nav-panel-/);
  assert.match(menu, /aria-expanded=\{subDropdownOpen === key/);
  assert.match(menu, /event\.key === 'Escape'/);
  assert.match(menu, /useLocation\(\)/);
  assert.doesNotMatch(menu, /<div\s+onClick=\{\(\) => toggleDropdown/);
  assert.match(menu, /aria-label=\{t\('Cerrar menú lateral'\)\}/);
});

test('cabecera mantiene perfil, actividad y cierre de sesión', () => {
  const header = read('src/components/header.jsx');
  assert.match(header, /StockActivityBell/);
  assert.match(header, /to="\/perfilusuario"/);
  assert.match(header, /onClick=\{logout\}/);
  assert.match(header, /aria-controls="cjm-primary-navigation"/);
  assert.match(header, /aria-expanded=\{sidebarOpen\}/);
});

test('pantalla de stock conserva búsqueda, lotes, valores y paginación', () => {
  for (const expected of [/SearchBar/, /ProductTable/, /fetchProductLots/, /PaginationControls/, /combinedResults/, /loadingFechas/, /showHelpModal/]) {
    assert.match(stock, expected);
  }
  for (const expected of [/stockactual/, /stockreservado/, /stocktotal/, /canpenfabri/, /canpenrecib/, /canpenservir/, /fechaestimada/, /cantminima/, /plaentre/, /codprodu/, /codlote/]) {
    assert.match(stockCards, expected);
  }
  assert.match(stockCards, /rollos/);
  assert.match(stockCards, /metros/);
  assert.match(stockCards, /cjm-stock-card-sections/);
});

test('diseño está acotado a la zona autenticada y conserva claro/oscuro', () => {
  assert.match(app, /cjm-design-2026/);
  assert.match(css, /\.cjm-design-2026\s*\{/);
  assert.match(css, /:root\[data-theme='dark'\] \.cjm-design-2026/);
  assert.match(css, /@media \(max-width: 639px\)/);
  assert.match(css, /@media \(min-width: 1024px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(read('src/main.jsx'), /import '\.\/styles\/phase4-design\.css'/);
});

test('etiquetas nuevas tienen traducción inglesa en la lógica existente', () => {
  const translations = read('src/i18n/translations.js');
  for (const label of ['Cerrar menú lateral', 'Navegación principal', 'No hay módulos que coincidan con la búsqueda.']) {
    assert.ok(translations.includes(`'${label}':`), `Falta traducción para ${label}`);
  }
});
