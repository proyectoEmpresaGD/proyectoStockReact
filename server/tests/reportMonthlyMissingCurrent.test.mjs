import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthlyComparisonChartSheet, buildReportPdf } from '../services/reportVisuals.js';

// Contrato mínimo de SheetJS; conserva tipos y posiciones de los datos exportados.
function mockXlsx() {
  const col = i => { let n = i + 1, out = ''; while (n > 0) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }), encode_col: col,
    encode_cell: ({ r, c }) => `${col(c)}${r + 1}`,
    aoa_to_sheet: matrix => {
      const sheet = {};
      matrix.forEach((row, r) => row.forEach((value, c) => {
        if (value !== undefined) sheet[`${col(c)}${r + 1}`] = { t: typeof value === 'number' ? 'n' : 's', v: value };
      }));
      return sheet;
    },
    book_append_sheet: (workbook, sheet, name) => { workbook.Sheets[name] = sheet; workbook.SheetNames.push(name); },
  } };
}
function monthlySheet(months, extra = {}) {
  const XLSX = mockXlsx(), wb = XLSX.utils.book_new();
  addMonthlyComparisonChartSheet(XLSX, wb, { months, includeVariation: true, ...extra });
  return wb.Sheets['Gráfico mensual'];
}
const absent = (sheet, address) => assert.ok(sheet[address] === undefined || sheet[address].v === '', `La celda ${address} no debe inventar un 0`);

test('Excel: sin importe actual no inventa facturación cero, diferencia ni variación', () => {
  const sh = monthlySheet([
    { mes: 'Enero', actual: null, anterior: 240, variacion: -100 },
    { mes: 'Febrero', actual: 120, anterior: 80, variacion: 50 },
  ]);
  for (const address of ['B5', 'D5', 'E5']) absent(sh, address);
  assert.equal(sh.C5.v, 240);
  assert.deepEqual([sh.B6.v, sh.C6.v, sh.D6.v, sh.E6.v], [120, 80, 40, 50]);
});

test('Excel: un cero real del año actual sí sigue siendo numérico y admite diferencia', () => {
  const sh = monthlySheet([{ mes: 'Marzo', actual: 0, anterior: -40, variacion: 100 }]);
  assert.deepEqual([sh.B5.v, sh.C5.v, sh.D5.v], [0, -40, 40]);
  assert.equal(sh.B5.t, 'n');
  assert.equal(sh.D5.t, 'n');
  assert.equal(sh.E5.v, 100);
});

test('Excel: actual vacío o ausente no dibuja barra falsa ni produce diferencias', () => {
  const sh = monthlySheet([
    { mes: 'Abril', actual: '', anterior: -10 },
    { mes: 'Mayo', anterior: 25 },
  ]);
  for (const address of ['B5', 'D5', 'B6', 'D6']) absent(sh, address);
  assert.equal(sh.C5.v, -10);
  assert.equal(sh.C6.v, 25);
  assert.notEqual(sh['F5']?.s?.fill?.fgColor?.rgb, '147D82');
});

test('Excel: mantiene la propiedad value cuando el agregado usa ese nombre', () => {
  const sh = monthlySheet([{ mes: 'Junio', value: -12, anterior: 0 }]);
  assert.equal(sh.B5.v, -12);
  assert.equal(sh.C5.v, 0);
  assert.equal(sh.D5.v, -12);
});

class FakePdf {
  constructor() { this.texts = []; this.pageCount = 1; }
  addPage() { this.pageCount++; } setPage() {} getNumberOfPages() { return this.pageCount; }
  setFillColor() {} rect() {} setFont() {} setFontSize() {} setTextColor() {} setDrawColor() {} line() {}
  text(value) { this.texts.push(String(value)); } splitTextToSize(value) { return [value]; }
  output() { return new Uint8Array([37, 80, 68, 70]).buffer; }
}
async function pdfTexts(monthly) {
  let instance;
  class TrackingPdf extends FakePdf { constructor() { super(); instance = this; } }
  await buildReportPdf({ title: 'Evolución mensual', period: '2026', monthly, showChart: false }, { PdfClass: TrackingPdf });
  return instance.texts;
}

test('PDF: no anuncia una serie actual si todos los importes actuales son ausentes', async () => {
  const labels = await pdfTexts([{ label: 'Ene', actual: null, anterior: 10 }, { label: 'Feb', anterior: 20 }]);
  assert.ok(labels.includes('Anterior'));
  assert.ok(!labels.includes('Actual'));
});

test('PDF: mes sin cifras en ambos años explica la ausencia en vez de dibujar una evolución ficticia', async () => {
  const labels = await pdfTexts([{ label: 'Ene', actual: null, anterior: undefined }]);
  assert.ok(labels.some(label => /No hay cifras mensuales disponibles/.test(label)));
  assert.ok(!labels.includes('Actual'));
  assert.ok(!labels.includes('Anterior'));
});
