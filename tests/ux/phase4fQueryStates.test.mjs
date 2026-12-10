import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translate } from '../../src/i18n/translations.js';
const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const state = read('src/common/QueryState.jsx');
const clients = read('src/pages/paginaclients.jsx');
const table = read('src/components/clientes/clientstable.jsx');
const catalogs = read('src/pages/CatalogosPage.jsx');
const css = read('src/styles/phase4-design.css');
test('loading and error use distinct announcement semantics and decorative skeletons', () => {
    assert.match(state, /role="status"/);
    assert.match(state, /cjm-query-skeleton" aria-hidden="true"/);
    assert.match(state, /role="alert"/);
    assert.match(state, /onClick=\{onRetry\} disabled=\{busy\}/);
});
test('customer list failure does not display previous rows or pagination', () => {
    assert.match(clients, /\) : listError \? \([\s\S]*?<QueryError message=\{listError\}[\s\S]*?\) : \([\s\S]*?<ClientTable/);
    assert.match(clients, /!loading && !listError && totalPages > 1/);
    assert.match(clients, /loading \|\| listError \? '—' : totalClients/);
});
test('retry repeats list fetch through effect without resetting filters', () => {
    assert.match(clients, /onRetry=\{\(\) => setReloadList\(value => value \+ 1\)\}/);
    assert.match(clients, /portfolioView,\s*reloadList,\s*\]\)/);
    assert.match(clients, /return \(\) => controller.abort\(\)/);
    assert.match(clients, /<QueryError message=\{errorMessage\} \/>/);
});
test('empty customer state offers existing clear-filter action only when applicable', () => {
    assert.match(clients, /onClearFilters=\{hasActiveFilters \? handleClearFilters : undefined\}/);
    assert.match(table, /action=\{onClearFilters && <button[^>]*onClick=\{onClearFilters\}/);
});
test('catalogue errors hide results and unavailable counts, empty only on success', () => {
    assert.match(catalogs, /!error && !loading && articulos.length === 0 && <EmptyState/);
    assert.match(catalogs, /\(!error && \(articulos.length > 0 \|\| loading\)\)/);
    assert.match(catalogs, /error \|\| loading \? null : stats.total/);
    assert.match(catalogs, /<QueryError message=\{error\} onRetry=\{refresh\}/);
});
test('new messages are bilingual', () => {
    for (const msg of ['Cargando clientes…','Consultando los catálogos…','No se han podido cargar los clientes.','No se ha podido cargar la ficha del cliente.','No hay artículos con estos filtros','Reintentar','Limpiar filtros']) {
        assert.notEqual(translate('en', msg), msg);
        assert.equal(translate('es', msg), msg);
    }
});
test('new styles are scoped, use semantic colors and do not require animation', () => {
    const block = css.split('/* Fase 4F:')[1];
    assert.ok(block);
    assert.match(block, /\.cjm-design-2026 \.cjm-query-error \{ color: var\(--cjm-danger-text\)/);
    assert.match(block, /overflow-wrap: anywhere/);
    assert.doesNotMatch(block, /animation:/);
});
