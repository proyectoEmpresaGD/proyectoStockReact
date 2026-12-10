import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { commercialReportChartItems } from '../services/commercialReportPdf.js';
import { addVisualChartSheet } from '../services/reportVisuals.js';

const page = readFileSync(new URL('../../src/pages/InformesComercialesPage.jsx', import.meta.url), 'utf8');
const geo = readFileSync(new URL('../services/commercialGeoReportsService.js', import.meta.url), 'utf8');

const product = (articulo, unidades) => ({ articulo, unidades, pais:'FR', marcaNombre:'Arena', descripcion:articulo });
const report = (type, rows) => ({ filters:{type,orden:'cantidad'}, rows });

function xlsxMock() {
  const col = n => { let s=''; for(let x=n+1;x>0;x=Math.floor((x-1)/26)) s=String.fromCharCode(65+(x-1)%26)+s; return s; };
  const encode_cell = ({r,c}) => `${col(c)}${r+1}`;
  return {utils:{encode_col:col,encode_cell,
    aoa_to_sheet:rows => Object.fromEntries(rows.flatMap((row,r)=>row.map((value,c)=>[encode_cell({r,c}),{v:value,t:typeof value==='number'?'n':'s'}]))),
    book_append_sheet:(wb,sh,name)=> {wb.Sheets[name]=sh; wb.SheetNames.push(name);},
  }};
}

test('gráfico de artículos conserva signo y no omite rectificativas, para ambos informes', () => {
  for (const type of ['articulos_pais','articulos_cliente']) {
    const rows=[product('A',8),product('B',-24),product('C',0),product('D',3)];
    const values=commercialReportChartItems(report(type,rows)).map(item=>item.value);
    assert.deepEqual(values,[-24,8,3]);
    assert.deepEqual(rows.map(item=>item.unidades),[8,-24,0,3]);
  }
});

test('gráfico exclusivamente negativo no se confunde con ausencia de movimientos', () => {
  const values=commercialReportChartItems(report('articulos_pais',[product('X',-5),product('Y',-18)])).map(item=>item.value);
  assert.deepEqual(values,[-18,-5]);
  assert.equal(commercialReportChartItems(report('articulos_pais',[product('Z',0)])).length,0);
});

test('el límite de diez barras sigue vigente y desempata de forma determinista', () => {
  const rows=Array.from({length:15},(_,i)=>product(`T${i}`, i%2 ? -i-1 : i+1));
  const values=commercialReportChartItems(report('articulos_cliente',rows)).map(item=>item.value);
  assert.equal(values.length,10);
  assert.equal(Math.abs(values[0]),15);
  assert.equal(Math.abs(values.at(-1)),6);
});

test('Excel mantiene las cantidades negativas en celdas numéricas y barras rojas', () => {
  const xlsx=xlsxMock(), workbook={SheetNames:[],Sheets:{}};
  addVisualChartSheet(xlsx,workbook,{metric:'cantidad',items:[{label:'Devolución',value:-5},{label:'Venta',value:3}]});
  const sheet=workbook.Sheets['Gráfico'];
  assert.equal(sheet.B5.v,-5); assert.equal(sheet.B6.v,3);
  assert.equal(sheet.B5.t,'n'); assert.equal(sheet.B6.t,'n');
  assert.ok(Object.values(sheet).some(cell=>cell?.s?.fill?.fgColor?.rgb==='BB5A52'));
  assert.ok(Object.values(sheet).some(cell=>cell?.s?.fill?.fgColor?.rgb==='147D82'));
});

test('Excel con solo devoluciones muestra el signo, no el mensaje sin actividad', () => {
  const xlsx=xlsxMock(), workbook={SheetNames:[],Sheets:{}};
  addVisualChartSheet(xlsx,workbook,{metric:'cantidad',items:[{label:'Abono',value:-7}]});
  assert.equal(workbook.Sheets.Gráfico.B5.v,-7);
  assert.match(workbook.Sheets.Gráfico.A5.v,/Abono/);
});

test('la interfaz usa eje cero y representa a izquierda los negativos sin cambiar números', () => {
  const initial=page.indexOf('function CommercialBarChart(');
  const end=page.indexOf('// Las dos líneas comparan',initial);
  const chart=page.slice(initial,end);
  assert.match(chart,/const width = Math\.abs\(value\) \/ max \* 100/);
  assert.match(chart,/diverging \? <div aria-hidden="true"/);
  assert.match(chart,/value < 0 && <div className="h-full rounded-l-full bg-rose-700"/);
  assert.match(chart,/value > 0 && <div className="h-full rounded-r-full bg-teal-700"/);
  assert.match(chart,/quantity\(value\)/);
  assert.match(geo,/charts: result\.filter\(r=>r\[metric\]!==0\)/);
});
