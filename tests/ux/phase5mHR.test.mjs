import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../../'+p, import.meta.url), 'utf8');
const jornada = read('src/components/jornada/JornadaModule.jsx');
const calendar = read('src/components/vacaciones/VacacionesCalendar.jsx');
const manager = read('src/components/vacaciones/VacationManagerCreateRequest.jsx');
const css = read('src/styles/phase5-modules.css');
test('fichaje e incidencia tienen bloqueos síncronos y liberación en finally', () => {
  assert.match(jornada,/if \(registerLock\.current\) return;\s*registerLock\.current = true;/);
  assert.match(jornada,/finally \{\s*registerLock\.current = false;/);
  assert.match(jornada,/if \(incidentLock\.current\) return;\s*incidentLock\.current = true;/);
  assert.match(jornada,/finally \{\s*incidentLock\.current = false;/);
  assert.match(jornada,/type="submit" disabled=\{incidentSubmitting\}/);
  assert.match(jornada,/registerJornadaEvent\(\{ token, userId: user\.id, tipo, modalidad: activeMode \}\)/);
});
test('calendario cancela las cuatro consultas y descarta respuestas obsoletas', () => {
  assert.equal((calendar.match(/signal, headers:/g)||[]).length,4);
  assert.match(calendar,/return \(\) => controller\.abort\(\)/);
  assert.match(calendar,/if \(signal\.aborted\) return;[\s\S]*setAvailability\(availabilityBody\.days\)/);
  assert.match(calendar,/if \(!signal\.aborted\) setLoading\(false\)/);
});
test('calendario no seleccionable ni visible con consulta pendiente, antigua o fallida', () => {
  assert.match(calendar,/calendarReady = !loading && !loadError && loadedKey === queryKey/);
  assert.match(calendar,/if \(isManager \|\| !onSelectRange \|\| !calendarReady\) return;/);
  assert.match(calendar,/selectable=\{calendarReady && !isManager && Boolean\(yearConfig\.permitir_solicitudes\)\}/);
  assert.match(calendar,/\{calendarReady && <div className="overflow-x-auto/);
  assert.match(calendar,/setRetry\(\(value\) => value \+ 1\)/);
});
test('registro RRHH conserva validaciones y bloquea controles durante POST', () => {
  assert.match(manager,/if \(submitLock\.current \|\| yearClosed \|\| !token\) return;/);
  assert.match(manager,/validateVacationEndpoints\(form\.fecha_inicio, form\.fecha_fin\)/);
  assert.match(manager,/finally \{\s*submitLock\.current = false;/);
  assert.match(manager,/required disabled=\{yearClosed \|\| loading\} value=\{form\.motivo_excepcion\}/);
  assert.match(manager,/\/api\/vacaciones\/manager-request/);
});
test('controles RRHH tienen foco visible y tamaño táctil', () => {
  assert.match(css,/\.cjm-phase5m-calendar, \.cjm-phase5m-manager\).*:focus-visible/);
  assert.match(css,/\.cjm-phase5m-calendar select \{ min-height: 44px;/);
  assert.match(manager,/role="alert"/);
  assert.match(manager,/role="status"/);
});
test('solicitud personal bloquea reenvíos y refresca calendario al guardar', () => {
  const page = read('src/pages/RecursosHumanos.jsx');
  assert.match(page,/if \(personalRequestLock\.current \|\| !token/);
  assert.match(page,/personalRequestLock\.current = true;/);
  assert.match(page,/finally \{\s*personalRequestLock\.current = false;/);
  assert.match(page,/handleVacationDataChanged\(\{ solicitud: data\?\.solicitud \|\| data \}\)/);
  assert.match(page,/disabled=\{personalSubmitting \|\| balance\.configuracion\?\.permitir_solicitudes === false\}/);
});
