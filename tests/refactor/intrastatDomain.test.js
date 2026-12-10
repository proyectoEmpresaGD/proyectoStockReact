import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseExcelNumber, sortRowsByFactura, splitFacturaForSort,
  repartirImporteEntreLineas, isFacturaAbonoVentas, normalizeFacturaKey,
  getVentasOutputHeaders, getComprasOutputHeaders,
} from '../../server/utils/intrastatDomain.js';

test('Intrastat: normalización de importes españoles e internacionales se conserva', () => {
  assert.equal(parseExcelNumber('1.234,56'), 1234.56);
  assert.equal(parseExcelNumber('1,234.56'), 1234.56);
  assert.equal(parseExcelNumber('45,2'), 45.2);
  assert.equal(parseExcelNumber(''), '');
  assert.equal(parseExcelNumber(null), '');
});

test('Intrastat: ordenación por serie y número natural, sin mutar las filas de entrada', () => {
  const rows = [{ FACTURA: 'C-10' }, { FACTURA: 'C-2' }, { FACTURA: 'AA-1' }];
  const original = structuredClone(rows);
  assert.deepEqual(sortRowsByFactura(rows).map((r) => r.FACTURA), ['AA-1', 'C-2','C-10']);
  assert.deepEqual(rows, original);
  assert.equal(splitFacturaForSort(' C-009 ').numero, 9);
});

test('Intrastat: reparto en céntimos conserva signo y suma total', () => {
  assert.deepEqual(repartirImporteEntreLineas(1, 3), [0.34,0.33,0.33]);
  assert.deepEqual(repartirImporteEntreLineas(-1, 3), [-0.34,-0.33,-0.33]);
  assert.deepEqual(repartirImporteEntreLineas(5,0), []);
});

test('Intrastat: claves y abonos se distinguen de forma idéntica', () => {
  assert.equal(normalizeFacturaKey({serie:' a ',numero:' 3 '}),'A-3');
  assert.equal(normalizeFacturaKey({serie:null,numero:3}),'');
  assert.equal(isFacturaAbonoVentas('AA-10'),true);
  assert.equal(isFacturaAbonoVentas('C-10'),false);
});

test('Intrastat: cabeceras de Excel conservan las columnas originales', () => {
  assert.equal(getVentasOutputHeaders()[0],'ESTADO MIEMBRO DE PROCEDENCIA/DESTINO (A2)');
  assert.ok(getVentasOutputHeaders().includes('FACTURA ABONO'));
  assert.ok(getComprasOutputHeaders().includes('MASA NETA EN KG'));
});
