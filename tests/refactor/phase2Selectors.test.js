import test from 'node:test';
import assert from 'node:assert/strict';
import { indexValueByISO, axisTicksX, buildChartDomain, valueToChartY, makePath, sumPoints, lastNonZeroPoint, countDaysWithSales, normalizeApiResult } from '../../src/features/facturacion/chartDomain.js';
import { filterReservas, buildReservasRapidas, buildTejidosReservados, summarizeReservas } from '../../src/features/reservas/reservasSelectors.js';
import { sanitizeRowsForExcel } from '../../server/utils/intrastatDomain.js';
const pad = {t:10,b:10,l:5,r:5};
test('facturación: índices conservan fecha, última fila y valores no finitos',()=>{
 assert.deepEqual([...indexValueByISO([{period:'2026-01-01T00:00:00',total:3},{label:'2026-01-01',total:-2},{period:'incorrecto',total:9},{period:'2026-01-02',total:Infinity}])],[['2026-01-01',-2],['2026-01-02',0]]);
});
test('facturación: dominio incluye abonos negativos y cero',()=>{
 const domain=buildChartDomain([[{y:-10},{y:20}]]); assert.deepEqual(domain,{minValue:-12.4,maxValue:22.4}); assert.ok(valueToChartY(-10,100,pad,domain)>valueToChartY(20,100,pad,domain));
});
test('facturación: gráficos vacíos y puntos únicos',()=>{
 assert.equal(makePath([],100,100,pad),''); assert.equal(makePath([{y:0}],100,100,pad),'M5,90'); assert.deepEqual(axisTicksX(['a','b'],9),[{idx:0,date:'a'},{idx:1,date:'b'}]);
});
test('facturación: totales netos y días positivos conservan semántica',()=>{
 const points=[{y:10},{y:-3},{y:0}]; assert.equal(sumPoints(points),7); assert.equal(countDaysWithSales(points),1); assert.equal(lastNonZeroPoint(points),points[1]);
});
test('facturación: normalización conserva prioridad payload y valores falsy',()=>{
 assert.equal(normalizeApiResult({payload:0,data:5},9),0); assert.equal(normalizeApiResult({data:null},9),null); assert.equal(normalizeApiResult(undefined,9),9);
});
const reservas=[{idreserva:1,activa:true,razclien:'Cliente A',productos:[{codprodu:'AR10',lotereservado:'L2',stockreservado:'2.5'},{codprodu:'AR2',lotereservado:'L1',stockreservado:3}]},{idreserva:2,activa:false,razclien:'Cliente B',productos:[{codprodu:'AR2',stockreservado:8}]},{idreserva:3,activa:true}];
test('reservas: filtro de cliente y estado',()=>{
 assert.deepEqual(filterReservas(reservas,'cliente b',true),[]); assert.deepEqual(filterReservas(reservas,'CLIENTE B',false).map(r=>r.idreserva),[2]); assert.equal(filterReservas(reservas,'',true).length,2);
});
test('reservas: las vistas conservan ámbitos de búsqueda distintos',()=>{
 assert.equal(buildReservasRapidas(reservas,'cliente a',true).length,2); assert.equal(buildTejidosReservados(reservas,'cliente a',true).length,0); assert.deepEqual(buildTejidosReservados(reservas,'',true).map(r=>r.codprodu),['AR2','AR10']);
});
test('reservas: resumen y selectores no mutan los datos',()=>{
 const original=structuredClone(reservas); assert.deepEqual(summarizeReservas(reservas),{total:3,activas:2,vencidas:1,metrosActivos:5.5}); buildReservasRapidas(reservas,'',false); buildTejidosReservados(reservas,'',false); assert.deepEqual(reservas,original);
});
test('intrastat: limpieza conserva importes, ceros, cadenas y no muta filas',()=>{
 const row={a:NaN,b:Infinity,c:-Infinity,d:' nan ',e:0,f:-12.5,g:'texto',h:null,i:'001'}; const original=structuredClone(row); assert.deepEqual(sanitizeRowsForExcel([row]),[{a:'',b:'',c:'',d:'',e:0,f:-12.5,g:'texto',h:null,i:'001'}]); assert.deepEqual(row,original);
});
