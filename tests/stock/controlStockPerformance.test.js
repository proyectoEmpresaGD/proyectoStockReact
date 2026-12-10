import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const here = new URL('../../', import.meta.url);
const source = (path) => readFileSync(new URL(path, here), 'utf8');
const model = source('server/models/Postgres/stock.js');
const baseline = readFileSync(new URL('./fixtures/controlStockLegacySelect.sql.txt', import.meta.url), 'utf8');
const controller = source('server/controllers/stock.js');
const routes = source('server/routes/stock.js');
const hook = source('src/hooks/useStockControl.js');
const autocomplete = source('src/components/stock/StockControlProductSearch.jsx');
const page = source('src/pages/LowStockAlertsPage.jsx');

// Estas pruebas no abren conexiones ni necesitan datos privados de producción.
test('La ruta de sugerencias mantiene el control de permisos de compras', () => {
    assert.match(routes, /get\('\/control-stock\/suggestions', requirePurchasingRole/);
    assert.match(controller, /StockModel\.searchControlStockProducts\(search\)/);
    assert.match(model, /UPPER\(TRIM\(COALESCE\(\$\{alias\}\.obsoleto::text, ''\)\)\) <> 'S'/);
    assert.match(model, /static async searchControlStockProducts\(search = ''\)/);
});

test('Autocompletado limitado y ligero, sólo usa productos vigentes y excluye trabajo', () => {
    const start = model.indexOf('static async searchControlStockProducts');
    const end = model.indexOf('static async getControlStockFilters', start);
    const block = model.slice(start, end);
    assert.ok(start > 0 && end > start);
    assert.match(block, /FROM productos/);
    assert.doesNotMatch(block, /FROM facventa|FROM albcompra_linea|FROM stocklotes/);
    assert.match(block, /AND \$\{controlStockActiveProductCondition\(\)\}/);
    assert.match(block, /NOT ILIKE '%TRABAJO%'/);
    assert.match(block, /LIMIT 10/);
    assert.match(block, /tokens\.join\(''\)\.length < 2/);
});

test('Los filtros de referencia exacta y familia se aplican antes de agregar consumo', () => {
    const q = model.slice(model.indexOf('static async getControlStock({'));
    assert.match(q, /TRIM\(productos\.codprodu::text\) = \$\$\{paramIndex\+\+\}/);
    assert.match(q, /AND \$\{controlStockActiveProductCondition\(\)\}\s*\$\{baseFilters\}/);
    assert.ok(q.indexOf('productos_base AS (') < q.indexOf('consumo_mensual AS ('));
    assert.match(q, /scopeSales = scopedProducts \? `AND EXISTS/);
    assert.match(q, /scopeProviders = scopedProducts \? `AND EXISTS/);
    assert.match(q, /COALESCE\(ultimo_proveedor\.codprove, ''\) = \$\$\{paramIndex\+\+\}/);
});

test('Las fórmulas de planificación y el orden de resultados permanecen idénticos', () => {
    // Se compara el bloque de fórmulas, no su posición dentro del SELECT.
    // La optimización movió el cálculo a un CTE materializado con columnas
    // internas y el histórico se construye después de LIMIT.
    const legacySql = baseline.replace(/\r\n/g, '\n');
    const currentSql = model.replace(/\r\n/g, '\n');
    const calculationStart = '                CASE\n                    WHEN productos_base.tipo';
    const first = legacySql.indexOf(calculationStart);
    const currentStart = currentSql.indexOf(calculationStart, currentSql.indexOf('resultados_priorizados AS MATERIALIZED'));
    assert.ok(first >= 0 && currentStart >= 0);
    const original = legacySql.slice(first, legacySql.indexOf('                COALESCE(resumen_consumo.monthly_history', first)).trim();
    const currentCalculations = currentSql.slice(currentStart, currentSql.indexOf('                -- Historial detallado se genera', currentStart)).trim();
    assert.equal(currentCalculations, original, 'Las fórmulas de cantidades y cobertura no deben cambiar');
    const current = currentSql.slice(currentSql.indexOf('resultados_priorizados AS MATERIALIZED'), currentSql.indexOf('            LIMIT $2', currentStart) + '            LIMIT $2'.length);
    assert.match(current, /AND \(\$\{includeCatalogMatch\} OR COALESCE\(resumen_consumo\.consumo_total_periodo, 0\) > 0\)/);
    assert.match(current, /AND \(\$\{includeCatalogMatch\} OR \(/);
    assert.match(current, /recommended_net_next_month DESC/);
});

test('Seleccionar una sugerencia consulta por código exacto sin filtros previos que la oculten', () => {
    assert.match(hook, /const next = \{ \.\.\.filters, provider: '', collection: '', productName: String\(code \|\| ''\)\.trim\(\), productCode: String/);
    assert.match(hook, /setAppliedFilters\(next\)/);
    assert.match(hook, /key === 'productName' \? \{ productCode: '' \}/);
    assert.match(page, /setStatus\(STOCK_STATUS\.all\)/);
    assert.match(page, /onProductSelect=\{selectCatalogProduct\}/);
    assert.match(autocomplete, /fetchStockControlSuggestions/);
    assert.match(autocomplete, /setTimeout\(\(\) =>/);
    assert.match(autocomplete, /controller\.abort\(\)/);
    assert.match(autocomplete, /ArrowDown/);
    assert.match(autocomplete, /aria-autocomplete="list"/);
});

test('Paginación no altera resumen ni añade únicamente productos de una página', () => {
    assert.match(page, /const pageSize = 40/);
    assert.match(page, /rows\.forEach\(\(product\) =>/);
    assert.match(page, /visibleRows\.filter\(\(product\) => getSuggestedOrder/);
    assert.match(page, /visibleRows\.slice\(/);
    assert.match(page, /rows=\{pageRows\}/);
    assert.match(page, /onClick=\{openPurchasePlan\}/);
});


test('Enter ejecuta el texto actual, sin reutilizar una búsqueda antigua', () => {
    assert.match(autocomplete, /onApply\(search\)/);
    assert.match(hook, /typeof searchOverride === 'string'/);
    assert.match(hook, /productCode: ''/);
});
