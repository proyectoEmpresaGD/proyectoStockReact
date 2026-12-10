'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const root = path.resolve(__dirname, '../..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');
const checkStyleImports = require('../../scripts/checkStyleImports.cjs').checkStyleImports;
const main = read('src/main.jsx');
const css = read('src/styles/phase5d-modules.css');
const low = read('src/pages/LowStockAlertsPage.jsx');
const intra = read('src/pages/Intrastat.jsx');
const pdf = read('src/pages/VerifyBatch.jsx');
const profile = read('src/pages/PerfilUsuario.jsx');

test('Preflight: todos los CSS locales referenciados por el frontend están presentes', () => {
  assert.deepEqual(checkStyleImports(root), []);
  for (const name of ['phase4-design', 'phase5-modules', 'phase5b-modules', 'phase5c-modules', 'phase5d-modules']) {
    assert.ok(main.includes(`./styles/${name}.css`), `Importación obligatoria de ${name}`);
  }
  const manifest = JSON.parse(read('package.json'));
  assert.match(manifest.scripts.predev, /checkStyleImports\.cjs/);
  assert.match(manifest.scripts.prebuild, /checkStyleImports\.cjs/);
});

test('Preflight detecta import faltante y permite restaurarlo', () => {
  const temp = mkdtempSync(path.join(os.tmpdir(), 'stock-css-check-'));
  try {
    mkdirSync(path.join(temp, 'src'));
    writeFileSync(path.join(temp, 'src/main.jsx'), "import './faltante.css';\n");
    assert.deepEqual(checkStyleImports(temp), ['src/main.jsx -> ./faltante.css']);
    writeFileSync(path.join(temp, 'src/faltante.css'), 'body { color: black; }\n');
    assert.deepEqual(checkStyleImports(temp), []);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});

test('La capa 5D se limita a los cuatro módulos y no altera páginas globales', () => {
  for (const name of ['lowstock', 'intrastat', 'verify', 'profile']) {
    assert.match(css, new RegExp(`\\.cjm-phase5d-${name}\\b`));
  }
  assert.doesNotMatch(css, /(?:^|\n)\s*(?:html|body|\.cjm-sidebar|\.cjm-modal)\s*\{/);
  assert.match(css, /@media \(max-width: 767px\)/);
  assert.match(css, /@media \(max-width: 390px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /min-height: 44px/);
});

test('Control de stock conserva búsquedas, propuesta de compra, lotes, filtros y exportación', () => {
  for (const token of [
    'StockControlFilters', 'StockControlSummary', 'StockControlTable', 'StockProductDetailsModal',
    'StockPurchasePlan', 'openPurchasePlan', 'checkActivePlan', 'onPrepareDownload', 'addVisibleProducts',
    'onProductSelect', 'onTogglePendingServeSort', 'onQuantityChange', 'onFilterChange',
  ]) assert.ok(low.includes(token), token);
  assert.match(low, /aria-pressed=\{horizon === HORIZONS\.month\}/);
  assert.match(low, /aria-pressed=\{horizon === HORIZONS\.quarter\}/);
  assert.match(low, /aria-pressed=\{status === option\.value\}/);
});

test('Intrastat conserva ventas/compras, carga Excel, comprobaciones y descarga', () => {
  for (const token of ['cambiarArchivo', 'handleGenerar', 'setTipo', 'facturasIva', 'setErrores', 'descargaCorrecta', 'generandoRef']) {
    assert.ok(intra.includes(token), token);
  }
  assert.match(intra, /role="group" aria-label="Tipo de declaración"/);
  assert.match(intra, /aria-busy=\{loading\}/);
  assert.match(intra, /aria-pressed=\{tipo === 'ventas'\}/);
  assert.match(intra, /aria-pressed=\{tipo === 'compras'\}/);
});

test('Verificador PDF conserva subida, hashes, resultados y alertas', () => {
  for (const token of ['Dropzone', 'VerifyResultsTable', 'verifyBatch(files', 'setStats', 'handleVerify', 'reset']) {
    assert.ok(pdf.includes(token), token);
  }
  assert.match(pdf, /aria-busy=\{loading\}/);
  assert.match(pdf, /role="alert"/);
  assert.match(pdf, /aria-live="polite"/);
});

test('Perfil conserva autenticación, tema, idioma y edición con confirmación', () => {
  for (const token of ['useAuthContext', 'saveTheme', 'saveLanguage', 'saveProfile', 'fetchProfile', 'logout', 'theme === value', 'setEditing']) {
    assert.ok(profile.includes(token), token);
  }
  assert.match(profile, /aria-labelledby="edit-profile-title"/);
  assert.match(profile, /type="email"/);
  assert.match(profile, /role="alert"/);
});

test('Se preservan colores de error y estado en los módulos sensibles', () => {
  assert.doesNotMatch(css, /\.bg-(?:rose|amber|red|emerald|green)-50\s*\{/);
  assert.doesNotMatch(css, /\.text-(?:rose|amber|red|emerald|green)-\d+\s*\{/);
  for (const token of ['--cjm-surface', '--cjm-border', '--cjm-primary-deep', '--cjm-text']) {
    assert.ok(css.includes(`var(${token})`));
  }
});
