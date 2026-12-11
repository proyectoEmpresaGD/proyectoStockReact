import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
const page=read('src/pages/FeriasPage.jsx');
const css=read('src/styles/phase5c-modules.css');
test('stock opcional visible antes de buscar y no condiciona el envío',()=>{
 assert.ok(page.indexOf('fair-stock-panel')<page.indexOf('Buscar y añadir artículo'));
 assert.match(page,/Consultar stock/);assert.match(page,/Actualizar stock/);
 const submit=page.split('const submit=async()=>{')[1].split('return <div')[0];
 assert.doesNotMatch(submit,/availability\?\.|checking\|\||\/disponibilidad/);
 assert.match(page,/Stock insuficiente o sin confirmar. Puedes enviar igualmente/);
});
test('consulta cancelable, sin superposición y errores locales',()=>{
 assert.match(page,/if\(stockRequest.current\|\|!quantitiesReady\|\|working\)return/);
 assert.match(page,/stockRequest.current\?\.abort\(\)/);
 assert.match(page,/signal:controller.signal,body:JSON.stringify/);
 assert.match(page,/stockRequest.current===controller/);
 assert.match(page,/setStockError\('No se pudo consultar el stock/);
});
test('selección mueve foco a cantidad; duplicados editan la línea y Enter no selecciona resultados ambiguos',()=>{
 assert.match(page,/setFocusQuantity\(p.code\)/);
 assert.match(page,/quantityInputs.current.get\(focusQuantity\)/);
 assert.match(page,/old.some\(line=>line.code===p.code\)\?old/);
 assert.match(page,/exact\|\|productOptions.length===1/);
 assert.match(page,/productInput.current\?\.focus\(\)/);
 assert.match(page,/lines.length>=25/);
});
test('móvil: resultados acotados, cantidades adaptables y estado textual de stock',()=>{
 assert.match(css,/\.fair-product-results \{ max-height: min\(45vh, 23rem\)/);
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
 assert.match(css,/@media \(max-width: 340px\)/);
 assert.match(page,/Stock suficiente.*Sin stock.*Stock insuficiente.*Stock sin confirmar/);
 assert.match(page,/inputMode=\{line.unit==='ud'\?'numeric':'decimal'\}/);
});
