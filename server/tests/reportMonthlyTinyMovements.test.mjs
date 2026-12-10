import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonthlyComparisonChartSheet } from '../services/reportVisuals.js';

// Contrato mínimo para inspeccionar el color de las celdas que escribe el gráfico Excel.
function mockXlsx() {
  const col = i => { let n = i + 1, out = ''; while (n > 0) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }),
    encode_col: col,
    encode_cell: ({ r, c }) => `${col(c)}${r + 1}`,
    aoa_to_sheet: matrix => {
      const sheet = {};
      matrix.forEach((row, r) => row.forEach((v, c) => {
        sheet[`${col(c)}${r + 1}`] = { v, t: typeof v === 'number' ? 'n' : 's' };
      }));
      return sheet;
    },
    book_append_sheet: (workbook, sheet, name) => { workbook.Sheets[name] = sheet; workbook.SheetNames.push(name); },
  } };
}
function monthly(months) {
  const XLSX = mockXlsx(), wb = XLSX.utils.book_new();
  addMonthlyComparisonChartSheet(XLSX, wb, { months });
  return wb.Sheets['Gráfico mensual'];
}
const tint = (sheet, address) => sheet[address]?.s?.fill?.fgColor?.rgb;

test('una venta pequeña mantiene al menos una celda visible frente a un período anterior mucho mayor', () => {
  const sheet = monthly([{ mes: 'Enero', actual: 0.01, anterior: 100000 }]);
  assert.equal(sheet.B5.v, 0.01);
  assert.equal(sheet.C5.v, 100000);
  assert.equal(tint(sheet, 'E5'), '147D82');
  assert.equal(tint(sheet, 'V5'), '68869F');
});

test('una devolución pequeña mantiene barra roja aunque una venta grande domine la escala', () => {
  const sheet = monthly([
    { mes: 'Enero', actual: 100000, anterior: null },
    { mes: 'Febrero', actual: -0.01, anterior: null },
  ]);
  assert.equal(sheet.B6.v, -0.01);
  assert.equal(tint(sheet, 'C6'), 'BB5A52');
});

test('una devolución pequeña del período anterior se representa en rojo y conserva el signo', () => {
  const sheet = monthly([{ mes: 'Marzo', actual: 100000, anterior: -0.01 }]);
  assert.equal(sheet.C5.v, -0.01);
  assert.equal(tint(sheet, 'V5'), 'BB5A52');
});

test('el cero auténtico no dibuja barras, aunque existan movimientos pequeños en otros meses', () => {
  const sheet = monthly([
    { mes: 'Enero', actual: 100000, anterior: 0 },
    { mes: 'Febrero', actual: 0, anterior: -0.01 },
  ]);
  assert.equal(sheet.B6.v, 0);
  assert.equal(sheet.C5.v, 0);
  assert.equal(tint(sheet, 'E6'), 'EFF3F5');
  assert.equal(tint(sheet, 'V5'), 'EFF3F5');
  assert.equal(tint(sheet, 'V6'), 'BB5A52');
});
