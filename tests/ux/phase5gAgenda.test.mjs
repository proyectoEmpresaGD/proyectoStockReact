import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../../'+p, import.meta.url), 'utf8');
const component = n => read(`src/components/agenda2/${n}.jsx`);
test('Resumen distingue error de agenda vacía y permite reintentar', () => {
 const workspace=component('AgendaWorkspace'), today=component('AgendaToday');
 assert.match(workspace,/setOverviewError\(true\)/);
 assert.match(workspace,/setOverviewError\(false\)/);
 assert.match(workspace,/error=\{overviewError\} onRetry=\{\(\) => loadOverview\(\)\}/);
 assert.ok(today.indexOf('if (error) return <QueryError') < today.indexOf('const data = overview'));
 assert.match(workspace,/60_000/);
});
for(const name of ['AgendaNotesView','AgendaFollowUps']) test(`${name}: descarta respuestas canceladas y diferencia errores`,()=>{
 const s=component(name);
 assert.match(s,/if \(controller.signal.aborted\) return;/);
 assert.match(s,/!Array.isArray\(response\?\.items\)/);
 assert.match(s,/if \(!controller.signal.aborted\) setLoading\(false\)/);
 assert.match(s,/error \? <QueryError.*onRetry=/);
 assert.match(s,/controller.abort\(\)/);
});
test('Seguimientos no presenta indicadores antiguos durante errores',()=>{
 const s=component('AgendaFollowUps');
 for (const value of ['items.length','overdueCount','thisWeekCount','filtered.length']) assert.ok(s.includes(`loading || error ? "—" : ${value}`));
});
test('Botón flotante usa nombre accesible traducido y Notas comparte estilos',()=>{
 assert.match(component('AgendaWorkspace'),/aria-label=\{t\(quickMenu \? 'Cerrar acciones' : 'Crear nuevo'\)\}/);
 assert.match(read('src/pages/paginanotas.jsx'),/agenda2-page-shell cjm-phase5c-agenda/);
 const css=read('src/components/agenda2/Agenda2.css');
 assert.match(css,/agenda2-filter-bar > label:focus-within/);
 assert.match(css,/agenda2-reminder-card button \{ min-height: 44px/);
});
