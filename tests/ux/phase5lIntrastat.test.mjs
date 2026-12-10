import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertReportFile } from '../../src/utils/reportDownload.js';
import { translate } from '../../src/i18n/translations.js';
const read = p => readFileSync(new URL('../../'+p, import.meta.url), 'utf8');
const page = read('src/pages/Intrastat.jsx');
const client = read('src/services/intrastatClient.js');
test('generation locks file, period and declaration controls', () => {
  assert.equal((page.match(/disabled=\{loading\}/g)||[]).length,4);
  assert.match(page,/if \(generandoRef.current\) return/);
  assert.match(page,/generandoRef.current = controller/);
  assert.match(page,/generandoRef.current === controller/);
});
test('cancelled session or unmount cannot download after asynchronous validation', () => {
  assert.match(page,/generandoRef.current\?\.abort\(\)/);
  assert.match(page,/\}, \[token\]\)/);
  assert.match(page,/await assertReportFile\(blob, 'xlsx'\);\s*if \(controller.signal.aborted\) return/);
  assert.match(client,/body: formData,\s*signal,/);
  assert.match(client,/if \(signal\?\.aborted\) throw error/);
});
test('invalid incidence envelopes are rejected before creating a download', () => {
  assert.match(page,/!Array.isArray\(result\?\.facturasIvaIncorrecto\)/);
  assert.match(page,/!Array.isArray\(result\?\.errores\)/);
  assert.ok(page.indexOf('!Array.isArray(result?.errores)') < page.indexOf('createObjectURL(blob)'));
  assert.match(page,/analisisCompletado && errores.length === 0/);
});
test('XLSX signature rejects malformed PK and HTML', async () => {
  await assert.rejects(assertReportFile(new Blob(['PKxx']), 'xlsx'));
  await assert.rejects(assertReportFile(new Blob(['<html>']), 'xlsx'));
  await assertReportFile(new Blob([Uint8Array.of(80,75,3,4,0)]), 'xlsx');
});
test('semantic feedback and translated controls', () => {
  assert.match(page,/scope="col"/);
  assert.match(read('src/styles/phase5-modules.css'),/\.cjm-intrastat-danger \{ color: var\(--cjm-danger-text\)/);
  assert.equal(translate('en','Generar Intrastat compras'),'Generate purchases Intrastat');
  assert.equal(translate('en','No se han detectado descuadres en las facturas analizadas.'),'No discrepancies were detected in the invoices analysed.');
});
