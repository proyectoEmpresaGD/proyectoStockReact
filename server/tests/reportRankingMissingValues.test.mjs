import test from 'node:test';
import assert from 'node:assert/strict';
import { addVisualChartSheet, buildReportPdf } from '../services/reportVisuals.js';

function fakeXlsx() {
  const col = i => { let n = i + 1, out = ''; while (n > 0) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }),
    encode_col: col,
    encode_cell: ({ r, c }) => `${col(c)}${r + 1}`,
    aoa_to_sheet: matrix => { const sh = {}; matrix.forEach((row, r) => row.forEach((v, c) => { if (v !== undefined) sh[`${col(c)}${r + 1}`] = { t: typeof v === 'number' ? 'n' : 's', v }; })); return sh; },
    book_append_sheet: (wb, sh, name) => { wb.SheetNames.push(name); wb.Sheets[name] = sh; },
  } };
}
function excel(items) {
  const XLSX = fakeXlsx(), wb = XLSX.utils.book_new();
  addVisualChartSheet(XLSX, wb, { items });
  return wb.Sheets['Gráfico'];
}
class FakePdf {
  constructor() { this.texts = []; this.rectangles = []; this.color = []; this.pages = 1; }
  addPage() { this.pages++; } setPage() {} getNumberOfPages() { return this.pages; }
  setFillColor(...v) { this.color = v; }
  rect(...v) { this.rectangles.push({ args: v, color: [...this.color] }); }
  setFont() {} setFontSize() {} setTextColor() {} setDrawColor() {} line() {}
  text(v) { this.texts.push(String(v)); } splitTextToSize(v) { return [v]; }
  output() { return new Uint8Array([37,80,68,70]).buffer; }
}
async function pdf(items) {
  let doc;
  class TrackingPdf extends FakePdf { constructor() { super(); doc = this; } }
  await buildReportPdf({ title: 'Ranking', period: '2026', chart: items, showChart: true }, { PdfClass: TrackingPdf });
  return doc;
}

test('Excel: un importe ausente no se exporta como cero junto a una venta real', () => {
  const sh = excel([{ label: 'Sin importe', value: null }, { label: 'Venta', value: 42 }]);
  assert.equal(sh.A5.v, 'Sin importe');
  assert.equal(sh.B5?.v ?? '', '');
  assert.equal(sh.B6.v, 42);
  assert.equal(sh.B6.t, 'n');
});

test('Excel: cadenas vacías o no numéricas no son cifras reales', () => {
  const sh = excel([{ label: 'En blanco', value: '\t  ' }, { label: 'No informado', value: 'N/D' }, { label: 'Cero real', value: '0' }]);
  assert.equal(sh.B5?.v ?? '', '');
  assert.equal(sh.B6?.v ?? '', '');
  assert.equal(sh.B7.v, 0);
  assert.equal(sh.B7.t, 'n');
});

test('Excel: cuando solo hay importes ausentes no inventa una fila de importe cero', () => {
  const sh = excel([{ label: 'Cliente pendiente', value: undefined }]);
  assert.match(sh.A5.v, /Sin cifras disponibles/);
  assert.equal(sh.B5, undefined);
});

test('Excel: ventas y abonos con signo original siguen siendo numéricos', () => {
  const sh = excel([{label:'Venta',value:30},{label:'Rectificativa',value:-7}]);
  assert.deepEqual([sh.B5.v, sh.B6.v], [30, -7]);
  assert.equal(sh.B6.t, 'n');
});

test('PDF: un cliente sin importe figura como Sin dato, no como 0', async () => {
  const doc = await pdf([{label:'Cliente pendiente',value:null},{label:'Venta',value:42}]);
  assert.ok(doc.texts.includes('Sin dato'));
  assert.ok(doc.texts.some(v => v.includes('42')));
});

test('PDF: ranking sin ninguna cifra disponible no declara que los movimientos son cero', async () => {
  const doc = await pdf([{label:'Cliente pendiente',value:'   '}]);
  assert.ok(doc.texts.some(v => v.includes('No hay cifras disponibles')));
  assert.ok(!doc.texts.some(v => v.includes('No hay valores distintos de cero')));
});
