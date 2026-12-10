import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommercialPdf } from '../services/commercialReportPdf.js';
import { buildReportPdf } from '../services/reportVisuals.js';

// Dobles de PDF: verifican el contenido visible sin conexiones al ERP.
class RecordingPdf {
  static current;
  constructor() { this.pages = 1; this.labels = []; RecordingPdf.current = this; }
  addPage() { this.pages += 1; }
  setPage() {}
  getNumberOfPages() { return this.pages; }
  setFillColor() {}
  rect() {}
  setFont() {}
  setFontSize() {}
  setTextColor() {}
  setDrawColor() {}
  line() {}
  text(value) { this.labels.push(String(value)); }
  splitTextToSize(value) { return [String(value)]; }
  output() { return new Uint8Array([37, 80, 68, 70]).buffer; }
}

const activityLabels = [
  'Cartera con facturas en período actual',
  'Cartera con facturas en período anterior',
  'Cartera sin factura en ambos períodos',
];

function sampleReport(partial = false) {
  return {
    filters: {
      type: 'paises', from: '2026-01-01', to: '2026-11-30',
      prevFrom: '2025-01-01', prevTo: '2025-11-30',
    },
    mode: 'paises',
    summary: {
      facturacionActual: 1200, facturacionAnterior: 1000, clientesCartera: 40,
      clientesConFacturasActual: 30, clientesConFacturasAnterior: 27,
      clientesSinFacturacionAmbos: 6,
      ...(partial ? { totalesParciales: true, facturasSinImporte: 2 } : {}),
    },
    rows: [{ etiqueta: 'Francia', actual: 1200, anterior: 1000, diferencia: 200 }],
    monthly: [],
  };
}

test('PDF por países muestra los tres contadores de cartera con variación anual', async () => {
  await createCommercialPdf(sampleReport(), { PdfClass: RecordingPdf });
  const labels = RecordingPdf.current.labels;
  for (const label of activityLabels) {
    assert.equal(labels.filter(value => value === label).length, 1, `${label} debe figurar una vez en el resumen`);
  }
  assert.ok(labels.includes('Variación de facturación (%)'));
  assert.ok(labels.includes('6'), 'los seis clientes sin facturas en ambos ejercicios siguen visibles');
});

test('PDF por países con facturas sin importe conserva la advertencia y los tres contadores', async () => {
  await createCommercialPdf(sampleReport(true), { PdfClass: RecordingPdf });
  const labels = RecordingPdf.current.labels;
  for (const label of activityLabels) {
    assert.equal(labels.filter(value => value === label).length, 1, `${label} no puede desaparecer por aviso parcial`);
  }
  assert.ok(labels.some(label => label.trim() === 'Estado del informe: cifras parciales'));
  assert.ok(labels.includes('Revisar 2 facturas sin importe'));
  assert.ok(!labels.includes('Variación de facturación (%)'), 'sin cifras completas no debe mostrarse porcentaje');
});

test('el generador PDF mantiene por defecto el límite ejecutivo en los informes restantes', async () => {
  await buildReportPdf({
    title: 'Otro informe', period: '2026', showChart: false,
    summary: Array.from({ length: 7 }, (_, index) => [`Campo de resumen ${index + 1}`, index + 1]),
  }, { PdfClass: RecordingPdf });
  assert.ok(RecordingPdf.current.labels.includes('Campo de resumen 6'));
  assert.ok(!RecordingPdf.current.labels.includes('Campo de resumen 7'));
});
