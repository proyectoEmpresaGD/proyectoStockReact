import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthlyComparisonChartSheet, buildReportPdf } from '../services/reportVisuals.js';

// Contrato SheetJS mínimo para inspeccionar el valor exportado y el tipo de la celda.
function fakeExcel() {
  const col = i => { let n = i + 1, out = ''; while (n > 0) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }),
    encode_col: col,
    encode_cell: ({ r, c }) => `${col(c)}${r + 1}`,
    aoa_to_sheet: matrix => {
      const sh = {};
      matrix.forEach((row, r) => row.forEach((value, c) => {
        sh[`${col(c)}${r + 1}`] = { t: typeof value === 'number' ? 'n' : 's', v: value };
      }));
      return sh;
    },
    book_append_sheet: (wb, sh, name) => { wb.SheetNames.push(name); wb.Sheets[name] = sh; },
  } };
}
function excel(months) {
  const XLSX = fakeExcel(), wb = XLSX.utils.book_new();
  addMonthlyComparisonChartSheet(XLSX, wb, { months, includeVariation: true });
  return wb.Sheets['Gráfico mensual'];
}
function blank(sheet, cell) {
  assert.ok(sheet[cell] === undefined || sheet[cell].v === '', `No debe inventarse una cifra en ${cell}`);
}

test('Excel: actual:null explícito prevalece sobre value histórico y no inventa diferencia', () => {
  const sh = excel([
    { mes: 'Enero', actual: null, value: 999, anterior: 25, variacion: 999 },
    { mes: 'Febrero', actual: 200, value: 999, anterior: 100, variacion: 100 },
  ]);
  for (const cell of ['B5', 'D5', 'E5']) blank(sh, cell);
  assert.deepEqual([sh.B6.v, sh.C6.v, sh.D6.v, sh.E6.v], [200, 100, 100, 100]);
});

test('Excel: actual:undefined explícito no se sustituye por value', () => {
  const sh = excel([{ mes: 'Marzo', actual: undefined, value: 500, anterior: -40 }]);
  blank(sh, 'B5');
  blank(sh, 'D5');
  assert.equal(sh.C5.v, -40);
});

test('Excel: el esquema histórico solo con value y un cero real siguen funcionando', () => {
  const sh = excel([
    { mes: 'Abril', value: -12, anterior: 0 },
    { mes: 'Mayo', actual: 0, value: 999, anterior: -7, variacion: 100 },
  ]);
  assert.deepEqual([sh.B5.v, sh.C5.v, sh.D5.v], [-12, 0, -12]);
  assert.deepEqual([sh.B6.v, sh.C6.v, sh.D6.v], [0, -7, 7]);
  assert.equal(sh.B6.t, 'n');
});

class FakePdf {
  constructor() { this.texts = []; this.pageCount = 1; this.bars = []; this.fill = []; }
  addPage() { this.pageCount++; }
  setPage() {} getNumberOfPages() { return this.pageCount; }
  setFillColor(...v) { this.fill = v; }
  rect(...v) { this.bars.push({ args: v, fill: this.fill }); }
  setFont() {} setFontSize() {} setTextColor() {} setDrawColor() {} line() {}
  text(v) { this.texts.push(String(v)); }
  splitTextToSize(v) { return [v]; }
  output() { return new Uint8Array([37, 80, 68, 70]).buffer; }
}
async function pdf(monthly) {
  let doc;
  class TrackingPdf extends FakePdf { constructor() { super(); doc = this; } }
  await buildReportPdf({ title: 'Evolución mensual', period: '2026', monthly, showChart: false }, { PdfClass: TrackingPdf });
  return doc;
}
test('PDF: actual nulo explícito no se presenta como serie Actual aunque exista value', async () => {
  const doc = await pdf([{ mes: 'Enero', actual: null, value: 999, anterior: 25 }]);
  assert.ok(!doc.texts.includes('Actual'));
  assert.ok(doc.texts.includes('Anterior'));
  assert.ok(!doc.bars.some(b => b.fill.join(',') === '20,125,130'));
});

test('PDF: la serie antigua value sin actual mantiene el importe y su leyenda', async () => {
  const doc = await pdf([{ mes: 'Enero', value: 15, anterior: null }]);
  assert.ok(doc.texts.includes('Actual'));
  assert.ok(!doc.texts.includes('Anterior'));
  assert.ok(doc.bars.some(b => b.fill.join(',') === '20,125,130'));
});
