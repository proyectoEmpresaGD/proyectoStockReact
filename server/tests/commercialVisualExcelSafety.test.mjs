import test from 'node:test';
import assert from 'node:assert/strict';
import { addVisualChartSheet, addMonthlyComparisonChartSheet } from '../services/reportVisuals.js';

// El mismo contrato de celdas que usa el generador XLSX, sin dependencias externas.
function mockXlsx() {
  const col = index => { let n = index + 1, out = ''; while (n) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }),
    encode_col: col,
    encode_cell: ({ r, c }) => `${col(c)}${r + 1}`,
    aoa_to_sheet: matrix => {
      const sheet = {};
      matrix.forEach((row, r) => row.forEach((value, c) => {
        sheet[`${col(c)}${r + 1}`] = { t: typeof value === 'number' ? 'n' : 's', v: value };
      }));
      return sheet;
    },
    book_append_sheet: (wb, sheet, name) => { wb.SheetNames.push(name); wb.Sheets[name] = sheet; },
  } };
}

test('ranking Excel protege etiquetas del ERP con invisibles antes de fórmulas', () => {
  const x = mockXlsx(), wb = x.utils.book_new();
  const labels = ['\u200B=1+1', '\u2060@SUM(A1:A2)', '\u202E+42', '\u00AD-1', 'Nombre normal'];
  addVisualChartSheet(x, wb, { items: labels.map((label, index) => ({ label, value: index + 1 })) });
  const sheet = wb.Sheets['Gráfico'];
  for (let i = 0; i < labels.length - 1; i++) {
    assert.equal(sheet[`A${i + 5}`].t, 's');
    assert.equal(sheet[`A${i + 5}`].v, `'${labels[i]}`);
    assert.equal(sheet[`B${i + 5}`].t, 'n');
    assert.equal(sheet[`B${i + 5}`].v, i + 1);
  }
  assert.equal(sheet.A9.v, 'Nombre normal');
});

test('ranking Excel protege anotaciones que parezcan fórmulas sin cambiar texto ordinario', () => {
  const x = mockXlsx(), wb = x.utils.book_new();
  addVisualChartSheet(x, wb, {
    items: [{ label: 'Sin incidencias', value: -12 }],
    notes: [['\u200D=HYPERLINK("a","b")', '\uFEFF@SUM(1,1)'], ['Interpretación', 'Una devolución']],
  });
  const sheet = wb.Sheets['Gráfico'];
  assert.equal(sheet.A7.v, "'\u200D=HYPERLINK(\"a\",\"b\")");
  assert.equal(sheet.B7.v, "'\uFEFF@SUM(1,1)");
  assert.equal(sheet.A8.v, 'Interpretación');
  assert.equal(sheet.B8.v, 'Una devolución');
  assert.equal(sheet.B5.v, -12);
});

test('gráfico mensual Excel protege etiquetas y notas sin convertir importes negativos en texto', () => {
  const x = mockXlsx(), wb = x.utils.book_new();
  addMonthlyComparisonChartSheet(x, wb, {
    months: [{ mes: '\u200C=1+1', actual: -40, anterior: 25 }, { mes: 'Febrero', actual: 0, anterior: 0 }],
    notes: [['\u2066+SUM(1)', '\u200B=1+1']], includeVariation: true,
  });
  const sh = wb.Sheets['Gráfico mensual'];
  assert.equal(sh.A5.v, "'\u200C=1+1");
  assert.equal(sh.A6.v, 'Febrero');
  assert.deepEqual(['B5', 'C5', 'D5'].map(cell => [sh[cell].t, sh[cell].v]), [['n', -40], ['n', 25], ['n', -65]]);
  assert.equal(sh.A8.v, "'\u2066+SUM(1)");
  assert.equal(sh.B8.v, "'\u200B=1+1");
});
