import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (name) => readFileSync(path.join(root, name), 'utf8');
const main = read('src/main.jsx');
const crm = read('src/pages/paginaclients.jsx');
const users = read('src/pages/gestionusuarios.jsx');
const vacations = read('src/pages/RecursosHumanos.jsx');
const css = read('src/styles/phase5b-modules.css');

test('La capa visual se importa después de fases anteriores y solo afecta a las tres pantallas', () => {
  assert.match(main, /phase4-design\.css'[\s\S]*phase5-modules\.css'[\s\S]*phase5b-modules\.css'/);
  for (const [page, className] of [
    [crm, 'cjm-phase5b-clientes'], [users, 'cjm-phase5b-usuarios'],
    [vacations, 'cjm-phase5b-rrhh']
  ]) {
    assert.match(page, new RegExp(`className=["'][^"']*${className}`));
    assert.ok(css.includes(`.cjm-design-2026 .${className}`));
  }
  assert.doesNotMatch(css, /\b(?:body|html)\s*\{|\.cjm-modal\s*\{/);
});

test('Clientes conserva catálogo, cartera, facturación, visitas y paginación', () => {
  for (const part of [/\/api\/clients\?page=/, /\/api\/clients\/billing/, /Number\(client\.total_billing\)/,
    /portfolioView/, /ClientTable/, /ClientModal/, /ClientOwnershipCheck/,
    /PaginationControls/, /sortByBilling/, /hasTeamRepresentatives/]) assert.match(crm, part);
  assert.doesNotMatch(crm, /\/api\/pedventa\/client\//, 'La tabla no debe lanzar una consulta por cliente');
  assert.match(crm, /aria-controls="cjm-clientes-filtros-avanzados"/);
  assert.match(crm, /id="cjm-clientes-filtros-avanzados"/);
  assert.match(crm, /inputId="cjm-clientes-pais"/);
  assert.match(crm, /inputId="cjm-clientes-provincia"/);
});

test('Gestión de usuarios conserva operaciones y permisos por ruta', () => {
  for (const part of [/\/api\/auth\/users/, /create-with-image/, /route_access/,
    /updateRouteAccessMode/, /ConfirmDialog/, /UserModal/, /handleOpenCreateModal/,
    /handleOpenEditModal/, /executeDeleteUser/, /roleFilter/, /filteredUsers/]) assert.match(users, part);
  assert.match(users, /role="status" aria-live="polite"/);
  assert.match(users, /aria-label=\{`Editar \$\{user\.username\}`\}/);
  assert.match(users, /aria-label=\{`Eliminar \$\{user\.username\}`\}/);
});

test('Vacaciones mantiene las dos vistas, las secciones de RRHH y los controles de negocio', () => {
  for (const part of [/\['admin', 'rrhh'\]/, /setActiveTab\('usuario'\)/,
    /setActiveTab\('rrhh'\)/, /setManagerSection\('solicitudes'\)/,
    /VacationManagerDashboard/, /VacationYearSettings/, /VacationChangeRequests/,
    /VacationBalanceAdjustments/, /VacationExports/, /cancelOwnRequest/,
    /submitChangeRequest/, /selectedYear/, /isSelectedYearClosed/]) assert.match(vacations, part);
  assert.match(vacations, /aria-pressed=\{activeTab === 'usuario'\}/);
  assert.match(vacations, /aria-pressed=\{activeTab === 'rrhh'\}/);
  assert.match(vacations, /aria-pressed=\{active\}/);
  assert.match(vacations, /role="alert">\{error\}/);
});

test('Los cambios mantienen estados y contrastes diferenciados en ambos temas', () => {
  for (const part of ['--cjm-surface','--cjm-text','--cjm-muted','--cjm-border',
    ":root[data-theme='dark']", '.bg-slate-900', '.text-slate-900',
    ':focus-visible', 'min-height: 44px', 'max-width: 767px', 'max-width: 390px']) {
    assert.ok(css.includes(part), `Falta ${part}`);
  }
  // Los estados de RRHH (pendiente/aprobado/rechazado) no se recolorean como neutros.
  assert.doesNotMatch(css, /\.bg-(?:emerald|amber|rose)-/);
});
