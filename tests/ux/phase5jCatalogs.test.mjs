import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {translate} from '../../src/i18n/translations.js';
const read = p => readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const eq=read('src/components/equivalencias/EquivalenciasTable.jsx');
const cat=read('src/pages/CatalogosPage.jsx');
test('equivalence list and search share one cancellable effect',()=>{
 assert.match(eq,/const path = searchState/);
 assert.match(eq,/request\(path, signal\)/);
 assert.match(eq,/if \(!signal.aborted\) setRows\(data\)/);
 assert.match(eq,/return \(\) => controller.abort\(\)/);
 assert.match(eq,/\[token, currentPage, request, searchState, reload\]/);
});
test('suggestions clean up independent timers and requests',()=>{
 assert.match(eq,/return \(\) => \{ window.clearTimeout\(timer\); controller.abort\(\); \}/);
 assert.match(eq,/if \(!controller.signal.aborted\) setter\(data.slice\(0, 12\)\)/);
 assert.doesNotMatch(eq,/suggestionsAbortRef/);
});
test('invalid equivalence response is not empty success and retry preserves search',()=>{
 assert.match(eq,/if \(!Array.isArray\(data\)\) throw/);
 assert.match(eq,/\{error \? \(\s*<QueryError message=\{error\} onRetry=\{\(\) => setReload/);
 assert.match(eq,/\) : loading \? \(\s*<QueryLoading/);
});
test('catalogue downloads validate signature and cancel on cleanup',()=>{
 assert.match(cat,/if \(exportRequest.current \|\| !token\) return/);
 assert.match(cat,/await assertReportFile\(blob, 'xlsx'\)/);
 assert.match(cat,/if \(controller.signal.aborted\) return/);
 assert.match(cat,/exportRequest.current\?\.abort\(\)/);
 assert.match(cat,/if \(exportRequest.current === controller\)/);
});
test('catalogue malformed payload rejected and original filters preserved',()=>{
 assert.match(cat,/!Array.isArray\(payload.articulos\)/);
 assert.match(cat,/tipo: exportTipo,\s*marca,\s*estado,\s*buscar: buscar.trim\(\),\s*incluirObsoletos/);
 assert.match(cat,/stock_registrado \? item.stockactual : null/);
});
test('equivalence state messages translated',()=>{
 for(const msg of ['No se pudieron cargar las equivalencias.','Cargando equivalencias…']) assert.notEqual(translate('en',msg),msg);
});
