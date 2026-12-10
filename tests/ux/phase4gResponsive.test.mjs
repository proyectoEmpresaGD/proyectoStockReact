import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../../'+p, import.meta.url),'utf8');
const css = read('src/styles/phase6-accessibility.css');
const bell = read('src/features/entradas/StockActivityBell.jsx');
test('activity panel is bounded by viewport and scrollable',()=>{
  assert.match(css,/\.cjm-stock-activity-panel\s*\{[^}]*max-height: calc\(100dvh - 6rem\)/);
  assert.match(css,/position: fixed;\s*inset-inline: \.5rem;\s*top: 5rem/);
  assert.match(bell,/cjm-stock-activity-panel[^"\n]*overflow-y-auto/);
});
test('activity trigger and dialog expose unique relationship and Escape restores focus',()=>{
  for(const token of ['const panelId = useId()', 'aria-controls={open ? panelId : undefined}', 'id={panelId}', 'tabIndex={-1}', 'panelRef.current?.focus()', 'triggerRef.current?.focus()', "event.key === 'Escape'"]) assert.ok(bell.includes(token),token);
});
test('activity filters expose selected state and localized labels',()=>{
  assert.match(bell,/aria-pressed=\{filter === 'all'\}/);
  assert.match(bell,/aria-pressed=\{filter === 'unread'\}/);
  const copy = read('src/features/entradas/entryCopy.js');
  assert.match(copy,/'Filtrar avisos de entradas': 'Filter incoming stock notices'/);
  assert.match(copy,/'No leído': 'Unread'/);
});
test('fixed header offset and reduced motion are scoped',()=>{
  assert.match(css,/\.cjm-design-2026 \.cjm-app-scroll \{ scroll-padding-block-start: 5.5rem; \}/);
  assert.match(css,/\.cjm-design-2026 \.cjm-page-loader-spinner \{ animation: none; \}/);
  assert.match(read('src/App.jsx'),/cjm-page-loader-spinner animate-spin/);
});
