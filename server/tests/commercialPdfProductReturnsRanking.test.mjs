import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommercialPdf } from '../services/commercialReportPdf.js';

// Documentos ficticios y un lienzo que registra textos: no se consulta el ERP.
class RecordingPdf {
  static current;
  constructor() { this.pages = 1; this.labels = []; RecordingPdf.current = this; }
  addPage() { this.pages++; }
  setPage() {}
  getNumberOfPages() { return this.pages; }
  setFillColor() {}
  setTextColor() {}
  setFont() {}
  setFontSize() {}
  setDrawColor() {}
  rect() {}
  line() {}
  text(value) { this.labels.push(String(value)); }
  splitTextToSize(value) { return [String(value)]; }
  output() { return new Uint8Array([37,80,68,70]).buffer; }
}

const item = (articulo, unidades) => ({
  articulo, descripcion: articulo, unidades, unidadesAnterior: 0,
  unidadesVariacion: null, importe: unidades * 10, marca:'ARE', marcaNombre:'Arena',
  pais:'FR', lineas: 0,
});
const filters = {
  type:'articulos_pais', orden:'cantidad', from:'2026-01-01', to:'2026-11-30',
};

async function render(rows, type = 'articulos_pais') {
  const original = JSON.stringify(rows);
  await createCommercialPdf({ filters:{ ...filters, type }, rows, summary:{marcas:1,articulos:rows.length} }, { PdfClass:RecordingPdf });
  assert.equal(JSON.stringify(rows),original,'la exportación no debe mutar las filas originales');
  const labels = RecordingPdf.current.labels;
  const offset = labels.indexOf('Detalle principal');
  assert.ok(offset > 0,'la tabla debe generarse');
  return labels.slice(offset + 1);
}

test('una devolución importante no desaparece de las diez filas ejecutivas del PDF', async () => {
  const rows = [...Array.from({length:10}, (_,i) => item(`V${String(i+1).padStart(2,'0')}`,10-i)), item('R99',-250)];
  const cells = await render(rows);
  assert.ok(cells.includes('R99 · R99'), 'el abono de mayor magnitud debe aparecer en el detalle');
  assert.ok(!cells.includes('V10 · V10'), 'el PDF sigue mostrando solamente las diez filas principales');
});

test('el detalle PDF de artículos sin devoluciones conserva la ordenación habitual', async () => {
  const cells = await render([item('V-A',3),item('V-B',10),item('V-C',5)]);
  const names = cells.filter(s => /V-[ABC] · V-[ABC]/.test(s));
  assert.deepEqual(names,['V-B · V-B','V-C · V-C','V-A · V-A']);
});

test('cantidades iguales en valor absoluto priorizan la venta y mantienen un orden estable', async () => {
  const cells = await render([item('R',-10),item('V',10),item('O',2)]);
  const names = cells.filter(s => /^[RVO] · /.test(s));
  assert.deepEqual(names,['V · V','R · R','O · O']);
});

test('la misma regla incluye las devoluciones del informe por cliente', async () => {
  const rows = [...Array.from({ length: 10 }, (_,i) => item(`V${i+1}`, i+1)), item('R', -200)];
  const cells = await render(rows, 'articulos_cliente');
  assert.ok(cells.includes('R · R'), 'la devolución debe estar entre los diez artículos del cliente');
});
