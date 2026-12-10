import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportPdf } from '../services/reportVisuals.js';

// El PDF se prueba con importes ficticios y un lienzo que registra los colores
// empleados en las barras, sin conexiones al ERP ni al módulo Facturación.
class RecordingPdf {
  static last;
  constructor() {
    this.pages = 1;
    this.color = [];
    this.rectangles = [];
    this.labels = [];
    RecordingPdf.last = this;
  }
  addPage() { this.pages++; }
  setPage() {}
  getNumberOfPages() { return this.pages; }
  setFillColor(...color) { this.color = color; }
  rect(x, y, width, height, mode) {
    if (mode === 'F') this.rectangles.push({ x, y, width, height, color: this.color.join(',') });
  }
  setFont() {}
  setFontSize() {}
  setTextColor() {}
  setDrawColor() {}
  line() {}
  text(value) { this.labels.push(String(value)); }
  splitTextToSize(value) { return [String(value)]; }
  output() { return new Uint8Array([37, 80, 68, 70]).buffer; }
}
const count = color => RecordingPdf.last.rectangles.filter(r => r.color === color).length;
const RED = '187,90,82';
const BLUE = '104,134,159';
const TEAL = '20,125,130';

async function pdf(monthly) {
  await buildReportPdf({ title: 'Evolución mensual', period: '2026', showChart: false, monthly }, { PdfClass: RecordingPdf });
  return RecordingPdf.last;
}

test('una devolución del año anterior es roja como en Excel, no azul', async () => {
  const doc = await pdf([{ mes: 'Enero', actual: 40, anterior: -25 }]);
  assert.equal(count(TEAL), 1, 'venta actual positiva');
  assert.equal(count(RED), 1, 'abono del ejercicio anterior');
  assert.equal(count(BLUE), 0, 'un valor negativo anterior no debe parecer positivo');
  assert.ok(doc.labels.includes('Anterior'));
  assert.ok(doc.labels.includes('Rojo: valor negativo'));
});

test('en una comparativa mixta se conservan ambos ejercicios y los signos', async () => {
  const doc = await pdf([
    { mes: 'Enero', actual: -7, anterior: 25 },
    { mes: 'Febrero', actual: 12, anterior: -4 },
    { mes: 'Marzo', actual: 0, anterior: 0 },
  ]);
  assert.equal(count(RED), 2, 'negativo actual y negativo anterior');
  assert.equal(count(BLUE), 1, 'anterior positivo');
  assert.equal(count(TEAL), 1, 'actual positivo');
  assert.ok(doc.labels.includes('Rojo: valor negativo'));
});

test('una comparativa sin negativos no muestra una advertencia innecesaria', async () => {
  const doc = await pdf([{ mes: 'Enero', actual: 0, anterior: 10 }, { mes: 'Febrero', actual: 18, anterior: 0 }]);
  assert.equal(count(RED), 0);
  assert.equal(count(BLUE), 1);
  assert.equal(count(TEAL), 1);
  assert.ok(!doc.labels.includes('Rojo: valor negativo'));
});
