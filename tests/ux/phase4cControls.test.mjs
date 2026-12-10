import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = p => readFileSync(new URL('../../'+p, import.meta.url),'utf8');
const css = read('src/styles/phase4-design.css');
const search = read('src/components/clientes/SearchBarClients.jsx');
const billing = read('src/pages/FacturacionAnalyticsPage.jsx');
test('combobox is attached to input and links only visible options',()=>{
 assert.match(search, /<input[\s\S]*?role="combobox"[\s\S]*?aria-controls=\{optionsVisible \? listId : undefined\}/);
 assert.match(search,/aria-activedescendant=\{activeOptionId\}/);
 assert.match(search,/\{optionsVisible && \(\s*<ul[\s\S]*?id=\{listId\}/);
 assert.match(search,/id=\{`\$\{listId\}-\$\{index\}`\}/);
 assert.match(search,/useId\(\)/);
});
test('search status is outside listbox and native clear is not duplicated',()=>{
 assert.ok(search.indexOf('role="status"') < search.indexOf('role="listbox"'));
 assert.match(css,/\.cjm-search-custom-clear::-webkit-search-cancel-button \{ display: none; \}/);
});
test('all nine billing react-select controls have accessible names',()=>{
 assert.equal([...billing.matchAll(/classNamePrefix="cjm-select"\s+aria-label="[^"]+"/g)].length,9);
});
test('shared styles preserve scoped semantic colors and focus',()=>{
 assert.match(css,/\.cjm-design-2026 \.cjm-danger-button \{\s*color: var\(--cjm-danger-text\)/);
 assert.match(css,/\.cjm-design-2026 \.cjm-select__control--is-focused \{\s*outline: 2px solid var\(--cjm-focus\)/);
});
