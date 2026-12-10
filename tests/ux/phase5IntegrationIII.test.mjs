import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (name) => readFileSync(path.join(root, name), 'utf8');
const main = read('src/main.jsx');
const jornadaPage = read('src/pages/Jornada.jsx');
const jornada = read('src/components/jornada/JornadaModule.jsx');
const agendaPage = read('src/pages/paginaagenda.jsx');
const agenda = read('src/components/agenda2/AgendaWorkspace.jsx');
const feria = read('src/pages/FeriasPage.jsx');
const css = read('src/styles/phase5c-modules.css');

test('Fase 5 III se integra como última capa visual y se limita a tres áreas', () => {
  assert.match(main, /phase5-modules\.css'[\s\S]*phase5b-modules\.css'[\s\S]*phase5c-modules\.css'/);
  assert.match(jornadaPage, /className="cjm-phase5c-jornada"/);
  assert.match(agendaPage, /className="agenda2-page-shell cjm-phase5c-agenda"/);
  assert.match(feria, /className="cjm-phase5c-ferias mx-auto/);
  for (const name of ['jornada', 'agenda', 'ferias']) {
    assert.ok(css.includes(`.cjm-phase5c-${name}`));
  }
  assert.doesNotMatch(css, /(?:^|\n)\s*(?:html|body|\.cjm-modal|\.cjm-sidebar)\s*\{/);
});

test('Jornada conserva fichajes, modo presencial, teletrabajo, movilidad y eventos offline', () => {
  for (const fragment of [
    /registerJornadaEvent/, /syncPendingJornadaEvents/, /getPendingJornadaEvents/,
    /loadJornadaHistory/, /loadTeamJornada/, /createJornadaIncident/,
    /downloadJornadaCsv/, /'presencial'/, /'teletrabajo'/, /'movilidad'/,
    /register\('entrada'\)/, /register\('inicio_pausa'\)/,
    /register\('fin_pausa'\)/, /register\('salida'\)/,
    /JornadaCorreccionesPanel/, /JornadaAsignacionesPanel/, /JornadaConfiguracionPanel/,
    /JornadaInspeccionPanel/
  ]) assert.match(jornada, fragment);
  assert.match(jornada, /aria-pressed=\{active\}/);
});

test('Agenda conserva vistas, recordatorios, visibilidad de administración y formularios', () => {
  for (const fragment of [
    /useSearchParams/, /agendaClient\.overview\(token, controller\.signal\)/,
    /agendaClient\.team\(/, /agendaClient\.listVisits\(/,
    /agendaClient\.reminderAction/, /isAdmin/, /visibleTabs/,
    /if \(tab === 'administracion' && !isAdmin\) return/,
    /AgendaToday/, /AgendaCalendarView/, /AgendaFollowUps/,
    /AgendaNotesView/, /AgendaAdminPanel/, /VisitFormDrawer/,
    /NoteFormDrawer/, /VisitDetailDrawer/, /NoteDetailDrawer/
  ]) assert.match(agenda, fragment);
  assert.match(agenda, /aria-current=\{activeTab === id \? 'page' : undefined\}/);
  assert.match(agenda, /aria-expanded=\{quickMenu\}/);
});

test('Ferias conserva permisos, consentimiento OCR y envío idempotente de solicitudes', () => {
  for (const fragment of [
    /canDownloadReports/, /hasAssignedRepresentative/, /newFairRequestId\(/,
    /requestFerias/, /downloadFeriasReport/, /allowExternalOcr/,
    /resizeImage\(file\)/, /\/tarjeta\/leer/, /\/disponibilidad/,
    /\/solicitudes/, /\/informes\/representantes/, /\/registrar-erp/,
    /privacyConfirmed:privacy/, /requestKey:requestKey\.current/,
    /window\.confirm/, /verifiedStock/, /receipt/
  ]) assert.match(feria, fragment);
  assert.match(feria, /aria-pressed=\{type==='CONTACTO'\}/);
  assert.match(feria, /aria-pressed=\{type==='PEDIDO'\}/);
  assert.match(feria, /aria-pressed=\{kind==='EXISTENTE'\}/);
  assert.match(feria, /aria-pressed=\{kind==='NUEVO'\}/);
});

test('La carga de tarjeta en Ferias se mantiene disponible por teclado', () => {
  assert.match(feria, /accept="image\/\*" capture="environment" className="sr-only"/);
  assert.match(css, /label:focus-within:has\(input\[type='file'\]\)/);
});

test('La capa visual reutiliza tokens de tema y conserva los estados de error', () => {
  for (const variable of ['--cjm-surface','--cjm-surface-muted','--cjm-primary-soft','--cjm-primary-deep','--cjm-text','--cjm-muted','--cjm-border']) {
    assert.ok(css.includes(`var(${variable})`));
  }
  for (const forbidden of [
    /\.bg-amber-50\s*\{/, /\.bg-emerald-50\s*\{/, /\.bg-red-50\s*\{/,
    /\.text-amber-900\s*\{/, /\.text-emerald-900\s*\{/
  ]) assert.doesNotMatch(css, forbidden);
  assert.match(feria, /role="alert"/);
  assert.match(feria, /role="status"/);
});

test('Las modalidades Sky se adaptan a modo oscuro, sin invalidar sus estados', () => {
  assert.match(css, /:is\(\.bg-sky-50, \.bg-sky-100\)/);
  assert.match(css, /:is\(\.text-sky-900, \.text-sky-700\)/);
  assert.match(css, /:root\[data-theme='dark'\]/);
});

test('Responsive y foco visible sin cambios globales ajenos a los tres módulos', () => {
  assert.match(css, /@media \(max-width: 767px\)/);
  assert.match(css, /@media \(max-width: 390px\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /min-height: 44px/);
  assert.match(css, /max-width: 100%/);
});
