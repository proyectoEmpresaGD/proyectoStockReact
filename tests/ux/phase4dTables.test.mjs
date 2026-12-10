import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translate } from '../../src/i18n/translations.js';
const read = p => readFileSync(new URL('../../'+p, import.meta.url), 'utf8');
const pagination = read('src/components/PaginationControls.jsx');
const css = read('src/styles/phase4-design.css');
test('pagination uses instance-specific labels and localized options', () => {
  assert.match(pagination, /const selectId = useId\(\)/);
  assert.match(pagination, /htmlFor=\{selectId\}/);
  assert.match(pagination, /id=\{selectId\}/);
  assert.equal(translate('en','Página {page} de {total}',{page:2,total:8}), 'Page 2 of 8');
  assert.equal(translate('es','Página {page} de {total}',{page:2,total:8}), 'Página 2 de 8');
});
test('pagination retains current page and boundary controls', () => {
  assert.match(pagination, /aria-current=\{active \? 'page' : undefined\}/);
  assert.match(pagination, /disabled=\{safeCurrentPage === 1\}/);
  assert.match(pagination, /disabled=\{safeCurrentPage === safeTotalPages\}/);
  assert.match(pagination, /handlePageChange\(Math.min\(Math.max\(1, page\), safeTotalPages\)\)/);
});
test('active page uses semantic theme tokens', () => {
  assert.match(css, /\.cjm-pagination-active \{\s*background: var\(--cjm-action\);\s*color: var\(--cjm-on-action\)/);
  assert.match(css, /\.cjm-keyboard-scroll:focus-visible/);
});
for (const [file,label] of [['clientes/clientstable.jsx','Listado de clientes'],['stock/StockControlTable.jsx','Control de stock'],['equivalencias/EquivalenciasTable.jsx','Listado de equivalencias']]) {
  test(`${label}: named keyboard-scroll region and column semantics`, () => {
    const source = read('src/components/'+file);
    assert.ok(source.includes(`tabIndex={0} role="region" aria-label="${label}"`));
    const headers = [...source.matchAll(/<th(?=[\s>])[^>]*>/g)];
    assert.ok(headers.length > 0);
    assert.ok(headers.every(h=>h[0].includes('scope="col"')));
    assert.notEqual(translate('en',label),label);
  });
}
