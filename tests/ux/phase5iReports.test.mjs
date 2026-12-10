import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertReportFile } from '../../src/utils/reportDownload.js';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('accepts PDF and XLSX header signatures', async () => {
  await assertReportFile(new Blob(['%PDF-1.7']), 'pdf');
  for (const format of ['excel', 'xlsx']) await assertReportFile(new Blob([Uint8Array.of(80,75,3,4,0)]), format);
});
test('rejects HTML, JSON and empty bodies for every export format', async () => {
  for (const format of ['excel','xlsx','pdf']) for (const body of ['', '<html>error</html>', '{"error":"test"}']) await assert.rejects(assertReportFile(new Blob([body]),format));
});
test('rejects swapped PDF/XLSX formats and unsupported format', async () => {
  await assert.rejects(assertReportFile(new Blob(['%PDF-1.7']), 'xlsx'));
  await assert.rejects(assertReportFile(new Blob([Uint8Array.of(80,75,3,4)]), 'pdf'));
  await assert.rejects(assertReportFile(new Blob(['%PDF-1.7']), 'csv'));
});
test('both generators guard downloads and cancel on cleanup', () => {
  for (const name of ['CentroInformesPage','InformesComercialesPage']) {
    const source=read(`src/pages/${name}.jsx`);
    assert.match(source,/downloadRef\.current\) return|downloadRef\.current \|\|/);
    assert.match(source,/downloadRef\.current\?\.abort\(\)/);
    assert.match(source,/downloadRef\.current !== controller/);
    assert.match(source,/role === 'admin'/);
  }
  assert.match(read('src/services/analyticsClient.js'),/await assertReportFile\(blob, format\)/);
  assert.match(read('src/pages/InformesComercialesPage.jsx'),/await assertReportFile\(blob, format\)/);
});
test('hub counts groups and modes, not raw templates; uses native pressed buttons', () => {
  const source=read('src/pages/InformesPage.jsx');
  assert.match(source,/reports: COMMERCIAL_SECTIONS/);
  assert.match(source,/reports: ACCOUNTING_SECTIONS\.flatMap/);
  assert.match(source,/report\.modes\.length/);
  assert.match(source,/aria-pressed=\{selected\}/);
  assert.doesNotMatch(source,/role="tab"/);
});
