import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../../src/pages/InformesComercialesPage.jsx', import.meta.url), 'utf8');
const start = page.indexOf('function CommercialBarChart(');
const end = page.indexOf('// Las dos líneas comparan', start);
const chart = page.slice(start, end);

test('fase 9: el gráfico de barras no usa una variable type ajena al componente', () => {
  assert.ok(start >= 0 && end > start, 'No se encontró el componente gráfico');
  assert.doesNotMatch(chart, /COMMERCIAL_GUIDES\s*\[\s*type\s*\]/);
  assert.doesNotMatch(chart, /\btype\s*\=/);
  assert.match(chart, /function CommercialBarChart\(\{[^}]*description\s*=\s*''/);
  assert.match(chart, /\{description\}/);
});

test('fase 9: conservamos los tres contadores solicitados y el selector mensual', () => {
  assert.match(page, /Con facturas \{from\.slice\(0,4\)\}/);
  assert.match(page, /Sin facturas ambos/);
  assert.match(page, /visibleActivityClients/);
  assert.match(page, /function CommercialRepresentativeEvolution/);
  assert.match(page, /report\.representativeMonthly/);
  assert.match(page, /aria-label="Evolución mensual por representante"/);
});
