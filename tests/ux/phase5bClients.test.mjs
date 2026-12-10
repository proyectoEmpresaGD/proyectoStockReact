import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translate } from '../../src/i18n/translations.js';
const read = path => readFileSync(new URL('../../'+path, import.meta.url), 'utf8');
const modal = read('src/components/clientes/modal/ClientModal.jsx');
const css = read('src/components/clientes/clientesResponsive.css');
const page = read('src/pages/paginaclients.jsx');
test('Ficha conserva las cuatro consultas y apertura directa de pedidos', () => {
  for (const id of ['info','pending','purchased','catalog']) assert.ok(modal.includes(`id: '${id}'`));
  for (const component of ['InfoTab','PendingOrdersTab','PurchasedTab','CatalogTab']) assert.ok(modal.includes(`<${component} client={selectedClientDetails}`));
  assert.match(page, /openClientDetails\(clientCode, 'pending'\)/);
});
test('Ficha contiene foco, evita interferir con otro diálogo y lo restaura', () => {
  for (const fragment of ['keepFocusInside(event, dialog)', 'closeRef.current?.focus()', 'previousFocus.focus?.()', 'otherDialog !== dialog', 'aria-labelledby={titleId}', 'event.defaultPrevented']) assert.ok(modal.includes(fragment));
});
test('Acciones móviles visibles, táctiles y con nombres accesibles', () => {
  assert.doesNotMatch(css, /action:not\(\.clients-workspace__action--primary\)\s*\{display:none/);
  assert.match(css, /width: 44px; height: 44px; min-height: 44px/);
  assert.match(modal, /aria-label=\{t\("Correo"\)\}/);
  assert.match(modal, /aria-label="Ver dirección en Google Maps"/);
  assert.match(css, /background:var\(--cjm-action\); color:var\(--cjm-on-action\)/);
});
test('Carga de ficha cancela peticiones obsoletas sin cambiar endpoints', () => {
  assert.match(page, /detailRequestRef.current\?\.abort\(\)/);
  assert.match(page, /setDetailLoading\(true\)/);
  assert.match(page, /detailRequestRef.current === controller/);
  assert.match(page, /!controller.signal.aborted\) setDetailLoading\(false\)/);
  assert.match(page, /detailLoading && <div[^>]*role="status"/);
  assert.match(page, /api\/clients\/\$\{encodeURIComponent\(clientCode\)\}/);
});
test('Traducciones de ficha y carga', () => {
  for (const label of ['Cargando ficha del cliente…','Detalle del cliente','Contacto y datos comerciales','Artículos por servir','Productos y facturas','Comprados y no comprados']) {
    assert.notEqual(translate('en',label),label);
    assert.equal(translate('es',label),label);
  }
});
