import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page = readFileSync(new URL('../../src/pages/SgaPage.jsx', import.meta.url),'utf8');
const css = readFileSync(new URL('../../src/pages/SgaReceivingAdjustmentsTablet.css', import.meta.url),'utf8');
test('registro de simulación usa bloqueo síncrono y lo libera incluso ante error',()=>{
 assert.match(page,/if \(auditInFlight.current\) return;\s*auditInFlight.current = true;\s*setAuditBusy\(true\)/);
 assert.match(page,/finally \{\s*auditInFlight.current = false;\s*setAuditBusy\(false\)/);
});
test('no permite cambiar de paso ni volver a tareas durante el registro',()=>{
 assert.match(page,/const goBack = \(\) => \{ if \(auditInFlight.current\) return;/);
 assert.match(page,/const goHome = \(\) => \{\s*if \(auditInFlight.current\) return;/);
 assert.match(page,/onClick=\{goBack\} disabled=\{auditBusy\}/);
 assert.match(page,/onClick=\{goHome\} disabled=\{auditBusy\}/);
});
test('confirmaciones no editables durante el registro y estado anunciado',()=>{
 assert.match(page,/checked=\{countDoubleChecked\} disabled=\{auditBusy\}/);
 assert.match(page,/checked=\{reviewConfirmed\} disabled=\{auditBusy\}/);
 assert.match(page,/aria-busy=\{auditBusy\}/);
});
test('ajustes responsive acotados al centro y asistente',()=>{
 const added=css.split('/* Fase 5E:')[1];
 assert.ok(added);
 assert.match(added,/max-width: 540px/);
 assert.match(added,/grid-template-columns: minmax\(0, 1fr\)/);
 assert.match(added,/:focus-visible/);
 assert.match(added,/min-height: 44px/);
 assert.ok(added.split('\n').filter(l=>l.includes('{')&&!l.includes('@media')).every(l=>l.includes('[data-testid="sga-wizard"]')));
});
