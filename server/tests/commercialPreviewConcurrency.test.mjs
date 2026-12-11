import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createReportPreviewGate } from '../../src/utils/reportPreviewGate.js';

const page = readFileSync(new URL('../../src/pages/InformesComercialesPage.jsx', import.meta.url), 'utf8');

test('la petición más reciente invalida y cancela la respuesta anterior', () => {
  const gate = createReportPreviewGate();
  const first = new AbortController();
  const second = new AbortController();
  const oldId = gate.begin(first);
  assert.equal(gate.isCurrent(oldId), true);
  const currentId = gate.begin(second);
  assert.equal(first.signal.aborted, true);
  assert.equal(second.signal.aborted, false);
  assert.equal(gate.isCurrent(oldId), false);
  assert.equal(gate.isCurrent(currentId), true);
});

test('cambiar un filtro cancela la petición y descarta cualquier respuesta tardía', () => {
  const gate = createReportPreviewGate();
  const controller = new AbortController();
  const id = gate.begin(controller);
  gate.invalidate();
  assert.equal(controller.signal.aborted, true);
  assert.equal(gate.isCurrent(id), false);
});

test('finalizar una petición sustituida no anula el controlador vigente', () => {
  const gate = createReportPreviewGate();
  const old = gate.begin(new AbortController());
  const current = new AbortController();
  const latest = gate.begin(current);
  gate.complete(old);
  gate.invalidate();
  assert.equal(current.signal.aborted, true);
  assert.equal(gate.isCurrent(latest), false);
});

test('finalizar una petición vigente permite iniciar otra sin cancelar la completada', () => {
  const gate = createReportPreviewGate();
  const oldController = new AbortController();
  const completed = gate.begin(oldController);
  gate.complete(completed);
  const next = gate.begin(new AbortController());
  assert.equal(oldController.signal.aborted, false);
  assert.equal(gate.isCurrent(completed), false);
  assert.equal(gate.isCurrent(next), true);
});

test('la interfaz solo aplica las respuestas vigentes y no trata cancelaciones obsoletas como error', () => {
  assert.match(page, /import \{ createReportPreviewGate \} from ['"]\.\.\/utils\/reportPreviewGate\.js['"]/);
  assert.match(page, /previewGate\.current\.begin\(controller\)/);
  assert.match(page, /if \(previewGate\.current\.isCurrent\(previewId\)\) setReport\(body\)/);
  assert.match(page, /if \(file \? downloadRef\.current === controller : previewGate\.current\.isCurrent\(previewId\)\)/);
  assert.match(page, /else if \(previewGate\.current\.isCurrent\(previewId\)\)/);
});

test('fechas, actividad, orden y búsqueda invalidan la vista previa de forma explícita', () => {
  assert.match(page, /setFrom\(e\.target\.value\); invalidateReport\(\)/);
  assert.match(page, /setTo\(e\.target\.value\); invalidateReport\(\)/);
  assert.match(page, /setActividad\(e\.target\.value\);invalidateReport\(\)/);
  assert.match(page, /setOrdenClientes\(e\.target\.value\); invalidateReport\(\)/);
  assert.match(page, /setSearch\(val\);[\s\S]{0,130}invalidateReport\(\)/);
  assert.match(page, /const clear = \(\) => \{[^}]*invalidateReport\(\)/);
});

test('el desglose del representante conserva su selección al abrir otro territorio', () => {
  assert.match(page, /if \(!selectedTerritory \|\| selectedTerritory !== requiredTerritory\) invalidateReport\(\);\s*setActivityDetail\(/);
  assert.match(page, /request\('preview', type === 'provincias'\s*\? \{ provincia: requiredTerritory \} : \{ pais: requiredTerritory \}\)/);
  assert.match(page, /activityDetail && countryClientView/);
});
