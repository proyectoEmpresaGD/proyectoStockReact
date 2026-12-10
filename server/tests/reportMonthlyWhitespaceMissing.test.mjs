import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthlyComparisonChartSheet, buildReportPdf } from '../services/reportVisuals.js';

// Contrato mínimo del exportador: inspeccionar contenido y tipos sin depender de datos reales.
function fakeXlsx() {
  const col = i => { let n = i + 1, out = ''; while (n > 0) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }),
    encode_col: col,
    encode_cell: ({ r, c }) => `${col(c)}${r + 1}`,
    aoa_to_sheet: matrix => {
      const sh = {};
      matrix.forEach((row, r) => row.forEach((v, c) => { sh[`${col(c)}${r + 1}`] = { t: typeof v === 'number' ? 'n' : 's', v }; }));
      return sh;
    },
    book_append_sheet: (wb, sh, name) => { wb.SheetNames.push(name); wb.Sheets[name] = sh; },
  } };
}
function excel(months) {
  const XLSX = fakeXlsx(), wb = XLSX.utils.book_new();
  addMonthlyComparisonChartSheet(XLSX, wb, { months, includeVariation: true });
  return wb.Sheets['Gráfico mensual'];
}
function empty(sh, cell) {
  assert.ok(sh[cell] === undefined || sh[cell].v === '', `La celda ${cell} debe estar vacía`);
}

test('Excel: actual solo con espacios no se convierte en importe cero ni genera diferencia', () => {
  const sh = excel([{ mes: 'Enero', actual: '  \t ', anterior: 25, variacion: -100 }]);
  for (const cell of ['B5', 'D5', 'E5']) empty(sh, cell);
  assert.equal(sh.C5.v, 25);
});

test('Excel: anterior con espacios Unicode equivale a dato ausente, no habilita comparativa', () => {
  const sh = excel([{ mes: 'Febrero', actual: 80, anterior: '\u00a0\u00a0' }]);
  assert.equal(sh.B5.v, 80);
  assert.equal(sh.C4.v, 'Visual del mes');
  assert.ok(!Object.values(sh).some(c => c?.v === 'Diferencia'));
});

test('Excel: cero numérico y cero en texto con espacios sí son datos informados', () => {
  const sh = excel([{ mes: 'Marzo', actual: ' 0 ', anterior: -15, variacion: 100 }, { mes: 'Abril', actual: 0, anterior: 0, variacion: 0 }]);
  assert.deepEqual([sh.B5.v, sh.C5.v, sh.D5.v], [0, -15, 15]);
  assert.deepEqual([sh.B6.v, sh.C6.v, sh.D6.v], [0, 0, 0]);
  assert.equal(sh.B5.t, 'n');
  assert.equal(sh.B6.t, 'n');
});

class FakePdf {
  constructor() { this.texts = []; this.pageCount = 1; }
  addPage() { this.pageCount++; } setPage() {} getNumberOfPages() { return this.pageCount; }
  setFillColor() {} rect() {} setFont() {} setFontSize() {} setTextColor() {} setDrawColor() {} line() {}
  text(s) { this.texts.push(String(s)); } splitTextToSize(s) { return [s]; }
  output() { return new Uint8Array([37,80,68,70]).buffer; }
}
async function pdf(monthly) {
  let doc;
  class TrackingPdf extends FakePdf { constructor() { super(); doc = this; } }
  await buildReportPdf({ title: 'Evolución mensual', period: '2026', monthly, showChart: false }, { PdfClass: TrackingPdf });
  return doc.texts;
}

test('PDF: un texto vacío en año actual no anuncia serie de actividad', async () => {
  const texts = await pdf([{ mes: 'Enero', actual: '\t \n', anterior: 10 }]);
  assert.ok(texts.includes('Anterior'));
  assert.ok(!texts.includes('Actual'));
});

test('PDF: dos ejercicios vacíos solo con espacios muestran ausencia de cifras', async () => {
  const texts = await pdf([{ mes: 'Enero', actual: ' \u00a0 ', anterior: '\t ' }]);
  assert.ok(texts.some(s => s.includes('No hay cifras mensuales disponibles')));
  assert.ok(!texts.includes('Actual'));
  assert.ok(!texts.includes('Anterior'));
});
