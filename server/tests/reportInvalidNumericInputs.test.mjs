import test from 'node:test';
import assert from 'node:assert/strict';
import { addVisualChartSheet, addMonthlyComparisonChartSheet, buildReportPdf } from '../services/reportVisuals.js';

// Dobles de SheetJS/PDF para comprobar valores y tipos sin depender de datos comerciales.
function mockXlsx() {
  const col = i => { let n = i + 1, out = ''; while (n > 0) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }),
    encode_col: col,
    encode_cell: ({ r, c }) => `${col(c)}${r + 1}`,
    aoa_to_sheet: matrix => { const sh = {}; matrix.forEach((row, r) => row.forEach((v, c) => {
      sh[`${col(c)}${r + 1}`] = { t: typeof v === 'number' ? 'n' : 's', v };
    })); return sh; },
    book_append_sheet: (wb, sh, name) => { wb.SheetNames.push(name); wb.Sheets[name] = sh; },
  } };
}
function excelRanking(items) {
  const x = mockXlsx(), wb = x.utils.book_new();
  addVisualChartSheet(x, wb, { items });
  return wb.Sheets['Gráfico'];
}
function excelMonthly(months) {
  const x = mockXlsx(), wb = x.utils.book_new();
  addMonthlyComparisonChartSheet(x, wb, { months, includeVariation: true });
  return wb.Sheets['Gráfico mensual'];
}
const missing = (sh, address) => assert.ok(sh[address] == null || sh[address].v === '', `La celda ${address} debe estar sin importe`);
class FakePdf {
  constructor() { this.texts = []; this.pages = 1; }
  addPage() { this.pages++; } setPage() {} getNumberOfPages() { return this.pages; }
  setFillColor() {} rect() {} setFont() {} setFontSize() {} setTextColor() {} setDrawColor() {} line() {}
  text(v) { this.texts.push(String(v)); } splitTextToSize(v) { return [v]; }
  output() { return new Uint8Array([37, 80, 68, 70]).buffer; }
}
async function pdf(payload) {
  let doc;
  class TrackingPdf extends FakePdf { constructor() { super(); doc = this; } }
  await buildReportPdf({ title: 'Informe de prueba', period: '2026', showChart: false, ...payload }, { PdfClass: TrackingPdf });
  return doc.texts;
}

test('ranking: false no equivale a importe cero', () => {
  const sh = excelRanking([{label:'Sin dato', value:false}, {label:'Venta', value:42}]);
  missing(sh, 'B5');
  assert.equal(sh.B6.v, 42);
});

test('ranking: array y objeto numéricos no equivalen a importes del ERP', () => {
  const sh = excelRanking([{label:'Lista', value:[42]}, {label:'Objeto', value:{ valueOf: () => 17 }}, {label:'Venta', value:18}]);
  missing(sh, 'B5');
  missing(sh, 'B6');
  assert.equal(sh.B7.v, 18);
});

test('ranking: prefijos hexadecimales no son importes monetarios válidos', () => {
  const sh = excelRanking([{label:'No decimal', value:'0x20'}, {label:'Venta', value:20}]);
  missing(sh, 'B5');
  assert.equal(sh.B6.v, 20);
});

test('comparativa: true no inventa facturación ni diferencias frente al año anterior', () => {
  const sh = excelMonthly([{mes:'Enero', actual:true, anterior:20, variacion:17}]);
  missing(sh, 'B5');
  assert.equal(sh.C5.v, 20);
  missing(sh, 'D5');
  missing(sh, 'E5');
});

test('comparativa: false en año anterior no activa una comparación inexistente', () => {
  const sh = excelMonthly([{mes:'Febrero', actual:80, anterior:false}]);
  assert.equal(sh.B5.v, 80);
  assert.equal(sh.C4.v, 'Visual del mes');
});

test('números y cadenas numéricas (incluido cero real y abonos) siguen siendo datos', () => {
  const sh = excelRanking([{label:'Cero real', value:' 0 '}, {label:'Abono',value:' -14.5 '}, {label:'Venta',value:25.5}]);
  assert.deepEqual(['B5','B6','B7'].map(k => sh[k].v), [0, -14.5, 25.5]);
  assert.ok(['B5','B6','B7'].every(k => sh[k].t === 'n'));
});

test('PDF: un booleano no aparece como cero en el ranking', async () => {
  const texts = await pdf({ chart:[{label:'No informado',value:false},{label:'Venta',value:10}],showChart:true });
  assert.ok(texts.includes('Sin dato'));
  assert.ok(texts.some(s => s.includes('10')));
});

test('PDF mensual: dato no numérico no activa la serie del año actual', async () => {
  const texts = await pdf({ monthly:[{mes:'Enero',actual:false,anterior:null}] });
  assert.ok(texts.some(s => s.includes('No hay cifras mensuales disponibles')));
  assert.ok(!texts.includes('Actual'));
});
