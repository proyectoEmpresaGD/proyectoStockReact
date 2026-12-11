import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canAccessSgaPreview } from '../../src/sga/sgaPreviewAccess.js';
import { userCanAccessRoute } from '../../src/utils/roleAccessConfig.js';
const read = p => readFileSync(new URL('../../'+p, import.meta.url), 'utf8');
const home = read('src/pages/Home.jsx');
const css = read('src/styles/phase4-design.css');
test('shortcuts stay outside KPI role gate, and indicators precede shortcuts', () => {
  assert.match(home, /<\/section>\s*\)\}\s*<section aria-labelledby="home-shortcuts-heading"/);
});
test('additional shortcuts use effective route permissions and reports distinguish commercial and admin', () => {
  assert.match(home, /\]\.filter\(card => userCanAccessRoute\(user\?\.role, card.to, user\?\.route_access\)\)/);
  for (const route of ['/ferias','/agenda','/reservasTejido','/informes']) {
    assert.ok(home.includes(`to: '${route}'`));
    assert.equal(userCanAccessRoute('admin',route),true);
    assert.equal(userCanAccessRoute('',route),false);
  }
  assert.equal(userCanAccessRoute('comercial','/informes'),true);
  assert.equal(userCanAccessRoute('comercial','/centro-informes'),false);
  for (const role of ['almacen','ventas','administracion','decoandyou']) assert.equal(userCanAccessRoute(role,'/informes'),false);
});
test('loading and error cannot display current data badge', () => {
  assert.match(home, /!isLoading && !hasError && <span/);
  assert.match(home, /isLoading \? '···' : \(kpi.value \?\? '—'\)/);
});
test('responsive grid and focus use shared tokens', () => {
  assert.match(css, /repeat\(auto-fit, minmax\(min\(100%, 15rem\), 1fr\)\)/);
  assert.match(css, /a\.cjm-home-shortcut:focus-visible\s*\{\s*outline: 2px solid var\(--cjm-focus\)/);
});
test('new copy has English translations', () => {
  const translations = read('src/i18n/translations.js');
  for (const label of ['Cargando indicadores…','Ferias · Contactos y pedidos','Centro de informes','Registra contactos y pedidos de feria.','Consulta visitas y seguimientos comerciales.','Consulta y gestiona reservas de tejido.','Consulta los informes disponibles.']) assert.ok(translations.includes(`'${label}':`),label);
});

test('warehouse landing does not bypass the SGA preview restriction', () => {
  const app = read('src/App.jsx');
  assert.match(app, /role === 'almacen' && canAccessSgaPreview\(user\) && userCanAccessRoute\(role, '\/sga', user\?\.route_access\)/);
  assert.equal(userCanAccessRoute('almacen','/sga'),true);
  assert.equal(canAccessSgaPreview({role:'almacen'}),false);
});
