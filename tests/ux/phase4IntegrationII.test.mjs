import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (name) => readFileSync(path.join(root, name), 'utf8');
const home = read('src/pages/Home.jsx');
const homeClient = read('src/services/homeIndicatorsClient.js');
const catalogos = read('src/pages/CatalogosPage.jsx');
const sga = read('src/pages/SgaPage.jsx');
const css = read('src/styles/phase4-design.css');
const i18n = read('src/i18n/translations.js');

test('Inicio conserva los cuatro indicadores, sus endpoints y el ocultamiento por rol', () => {
  for (const endpoint of ['/api/clients', '/api/products', '/api/stock', '/api/pedventa']) {
    assert.ok(homeClient.includes(endpoint), `Endpoint no encontrado: ${endpoint}`);
  }
  assert.match(home, /rolesWithoutKpis\s*=\s*\['comercial', 'decoandyou'\]/);
  assert.match(home, /!shouldHideKpis\s*&&/);
  assert.match(homeClient, /\/api\/pedventa\/count/);
  assert.match(home, /canAccessSgaPreview\(user\)/);
  assert.match(home, /userCanAccessRoute\(user\?\.role, '\/stock', user\?\.route_access\)/);
  assert.match(home, /canAccessVacations/);
});

test('Inicio utiliza el sistema editorial y conserva los accesos originales', () => {
  for (const token of ['cjm-home-hero', 'cjm-home-shortcut', 'cjm-home-kpis', 'cjm-home-date']) {
    assert.ok(home.includes(token), `Falta clase de integración: ${token}`);
  }
  assert.match(home, /<TranslatedText>Continúa tu trabajo<\/TranslatedText>/);
  assert.match(home, /<TranslatedText>Sesión activa<\/TranslatedText>/);
  assert.match(home, /<TranslatedText>Datos actuales<\/TranslatedText>/);
  assert.match(home, /aria-busy=\{isLoading\}/);
  assert.match(home, /to: '\/clients'/);
  assert.match(home, /to: '\/stock'/);
  assert.match(home, /to: '\/sga'/);
  assert.match(home, /to: '\/rrhh\/vacaciones'/);
});

test('Catálogos conserva los cuatro tipos, las cinco marcas y filtros API', () => {
  for (const code of ['ARE', 'BAS', 'HAR', 'FLA', 'CJM']) {
    assert.match(catalogos, new RegExp(`value: '${code}'`));
  }
  for (const type of ['todos', 'libros', 'perchas', 'carre']) {
    assert.match(catalogos, new RegExp(`value: '${type}'`));
  }
  assert.match(catalogos, /URLSearchParams\(\{ tipo, estado, marca, buscar: busquedaAplicada, pagina: String\(pagina\) \}\)/);
  assert.match(catalogos, /setPagina\(1\)/);
  assert.match(catalogos, /setTimeout\(\(\) => \{/);
  assert.match(catalogos, /}, 300\)/);
  assert.match(catalogos, /}, 90000\)/);
});

test('Catálogos conserva Excel, obsoletos y enlace a stock con comprobación de permiso', () => {
  assert.match(catalogos, /\/api\/catalogos\/exportar\?/);
  assert.match(catalogos, /response\.blob\(\)/);
  assert.match(catalogos, /URL\.revokeObjectURL/);
  assert.match(catalogos, /estado === 'obsoletos' && !incluirObsoletos/);
  assert.match(catalogos, /userCanAccessRoute\(String\(user\?\.role/);
  assert.match(catalogos, /canViewStock \?/);
  assert.match(catalogos, /encodeURIComponent\(item\.codprodu\)/);
  assert.match(catalogos, /stock_registrado \? item\.stockactual : null/);
  assert.match(catalogos, /fabricacion_registrada \? item\.canpenfabri : null/);
});

test('Catálogos adopta controles accesibles, sin sustituir componentes funcionales', () => {
  for (const token of ['cjm-catalogos', 'cjm-catalog-toolbar', 'cjm-catalog-summary', 'cjm-catalog-card', 'cjm-catalog-quantity']) {
    assert.ok(catalogos.includes(token), `Falta clase: ${token}`);
  }
  assert.match(catalogos, /aria-label="Filtrar por marca"/);
  assert.match(catalogos, /aria-label="Filtrar por disponibilidad"/);
  assert.match(catalogos, /aria-labelledby="catalogos-tipo-label"/);
  assert.match(catalogos, /aria-pressed=\{tipo === value\}/);
  assert.match(catalogos, /aria-busy=\{loading && articulos\.length > 0\}/);
  assert.match(catalogos, /<QueryLoading\b/);
  assert.match(catalogos, /<nav .*aria-label="Paginación de catálogos"/);
});

test('SGA conserva controles de autorización, simulaciones y flujos CDI', () => {
  assert.match(sga, /const warehouseAccess = canAccessSgaPreview\(activeUser\)/);
  assert.match(sga, /if \(!warehouseAccess\) return/);
  assert.match(sga, /OPERATIONS\.map/);
  assert.match(sga, /beginOperation\(type\)/);
  assert.match(sga, /userCanAccessRoute\(role, '\/stock', activeUser\?\.route_access\)/);
  assert.match(sga, /validateSgaStep\(/);
  assert.match(sga, /validateSgaOperation\(/);
  assert.match(sga, /saveDemoDraft\(/);
  assert.match(sga, /sgaAuditGateway\.record\(/);
  assert.match(sga, /SgaCdiOrderPicking/);
  assert.match(sga, /SgaPurchaseReceiving/);
  assert.match(sga, /SgaCdiLogisticsTablet/);
});

test('El diseño de operaciones abarca las cuatro vistas SGA sin cambiar sus IDs', () => {
  for (const id of ['sga-order-picking', 'sga-purchase-receiving', 'sga-inventory-cdi', 'sga-wizard']) {
    assert.match(sga, new RegExp(`className="sga-w-page cjm-sga-operations" data-testid="${id}"`));
  }
  assert.match(css, /\.cjm-design-2026 \.cjm-sga-operations/);
  assert.match(css, /:root\[data-theme='dark'\] \.cjm-design-2026 \.cjm-sga-operations/);
  assert.match(css, /@media \(max-width: 699px\)/);
  assert.match(css, /prefers-reduced-motion/);
});

test('Copys revisados reutilizan la traducción inglesa existente', () => {
  for (const label of ['Sesión activa', 'Continúa tu trabajo', 'Datos actuales']) {
    assert.ok(i18n.includes(`'${label}':`), `Traducción faltante: ${label}`);
  }
});
