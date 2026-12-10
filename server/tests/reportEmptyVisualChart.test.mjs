import test from 'node:test';
import assert from 'node:assert/strict';
import { addVisualChartSheet } from '../services/reportVisuals.js';

// Contrato mínimo de SheetJS para verificar los tipos que se exportan.
function mockXlsx() {
  const encodeCol = index => { let n = index + 1, out = ''; while (n > 0) { n--; out = String.fromCharCode(65 + n % 26) + out; n = Math.floor(n / 26); } return out; };
  return { utils: {
    book_new: () => ({ SheetNames: [], Sheets: {} }),
    encode_col: encodeCol,
    encode_cell: ({ r, c }) => `${encodeCol(c)}${r + 1}`,
    aoa_to_sheet: matrix => {
      const sheet = {};
      matrix.forEach((row, r) => row.forEach((value, c) => {
        if (value !== undefined) sheet[`${encodeCol(c)}${r + 1}`] = { t: typeof value === 'number' ? 'n' : 's', v: value };
      }));
      return sheet;
    },
    book_append_sheet: (workbook, sheet, name) => { workbook.Sheets[name] = sheet; workbook.SheetNames.push(name); },
  } };
}
function render(items, metric = 'importe') {
  const XLSX = mockXlsx(), wb = XLSX.utils.book_new();
  addVisualChartSheet(XLSX, wb, { items, metric });
  return wb.Sheets['Gráfico'];
}

test('ranking Excel sin filas identifica ausencia de resultados sin inventar una celda numérica 0', () => {
  const sheet = render([]);
  assert.match(sheet.A5.v, /Sin resultados para los filtros seleccionados/);
  assert.equal(sheet.B5, undefined);
  assert.equal(sheet['!ref'], 'A1:AL5');
});

test('ranking de cantidades sin filas también distingue sin resultados de cantidad cero', () => {
  const sheet = render([], 'cantidad');
  assert.match(sheet.A5.v, /Sin resultados para los filtros seleccionados/);
  assert.equal(sheet.B5, undefined);
});

test('ranking con movimientos reales de resultado cero mantiene el cero numérico', () => {
  const sheet = render([{ label: 'Cliente con total cero', value: 0 }]);
  assert.match(sheet.A5.v, /Sin importes diferentes de cero/);
  assert.equal(sheet.B5.t, 'n');
  assert.equal(sheet.B5.v, 0);
});

test('ranking con abonos y ventas mantiene las filas y los signos', () => {
  const sheet = render([{ label: 'Venta', value: 45 }, { label: 'Abono', value: -45 }]);
  assert.equal(sheet.A5.v, 'Venta');
  assert.equal(sheet.B5.v, 45);
  assert.equal(sheet.B6.v, -45);
  assert.equal(sheet.B5.t, 'n');
  assert.equal(sheet.B6.t, 'n');
});
