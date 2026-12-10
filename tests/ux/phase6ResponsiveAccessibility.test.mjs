import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getVisibleFocusable, keepFocusInside } from '../../src/utils/keyboardFocus.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const fakeControl = ({ hidden = false, disabled = false, visible = true } = {}) => ({
    hasAttribute: (name) => name === 'disabled' && disabled,
    closest: () => hidden ? {} : null,
    getClientRects: () => visible ? [{}] : [],
    focused: false,
    focus() { this.focused = true; },
});
const fixture = (controls) => ({
    controls,
    querySelectorAll: () => controls,
    contains: (node) => controls.includes(node),
    focused: false,
    focus() { this.focused = true; },
});
const press = (key = 'Tab', shiftKey = false) => ({
    key,
    shiftKey,
    prevented: false,
    preventDefault() { this.prevented = true; },
});

test('El foco excluye enlaces de submenús ocultos y controles desactivados', () => {
    const visible = fakeControl();
    assert.deepEqual(getVisibleFocusable(fixture([
        fakeControl({ hidden: true }),
        fakeControl({ disabled: true }),
        fakeControl({ visible: false }), visible,
    ])), [visible]);
});

test('Tab desde el último control vuelve al primero y Shift+Tab hace el recorrido inverso', () => {
    const first = fakeControl(), middle = fakeControl(), last = fakeControl();
    const dialog = fixture([first, middle, last]);
    let event = press('Tab');
    keepFocusInside(event, dialog, last);
    assert.equal(event.prevented, true);
    assert.equal(first.focused, true);
    first.focused = false;
    event = press('Tab', true);
    keepFocusInside(event, dialog, first);
    assert.equal(event.prevented, true);
    assert.equal(last.focused, true);
    last.focused = false;
    event = press('Tab');
    keepFocusInside(event, dialog, middle);
    assert.equal(event.prevented, false);
    assert.equal(first.focused, false);
});

test('Foco exterior y panel sin controles gestionados sin bucles', () => {
    const first = fakeControl(), last = fakeControl();
    const dialog = fixture([first, last]);
    const event = press('Tab', true);
    keepFocusInside(event, dialog, fakeControl());
    assert.equal(last.focused, true);
    assert.equal(event.prevented, true);
    const empty = fixture([]);
    const emptyEvent = press('Tab');
    keepFocusInside(emptyEvent, empty, fakeControl());
    assert.equal(emptyEvent.prevented, true);
    assert.equal(empty.focused, true);
    const unrelated = press('ArrowDown');
    keepFocusInside(unrelated, dialog, first);
    assert.equal(unrelated.prevented, false);
});

test('El acceso al contenido es un botón para no alterar rutas HashRouter', () => {
    const app = read('src/App.jsx');
    const translations = read('src/i18n/translations.js');
    assert.match(app, /<button\s+type="button"\s+className="cjm-skip-link"/);
    assert.match(app, /document\.getElementById\('main-content'\)\?\.focus\(\)/);
    assert.match(app, /<main id="main-content" tabIndex="-1">/);
    assert.doesNotMatch(app, /href="#main-content"/); // HashRouter no admite esa ancla.
    assert.match(translations, /'Ir al contenido principal': 'Skip to main content'/);
});

test('Navegación móvil permite Escape, atrapa Tab y restaura foco sin cambiar permisos', () => {
    const nav = read('src/components/navbar.jsx');
    const header = read('src/components/header.jsx');
    assert.match(nav, /keepFocusInside\(event, nav\)/);
    assert.match(nav, /latestCloseSidebar\.current\(\)/);
    assert.match(nav, /opener\?\.isConnected/);
    assert.match(nav, /hidden=\{!subPanelOpen\}/);
    assert.match(nav, /aria-expanded=\{subDropdownOpen === key/);
    assert.match(nav, /userCanAccessRoute\(role, link\.to, user\?\.route_access\)/);
    assert.match(nav, /canAccessSgaPreview\(user\)/);
    assert.match(header, /sidebarOpen \? 'Cerrar menú lateral' : 'Abrir menú lateral'/);
});

test('Confirmaciones conservan acciones y gestionan foco, Escape y estados de carga', () => {
    const dialog = read('src/components/common/ConfirmDialog.jsx');
    for (const token of [
        'onClick={onConfirm}', 'onClick={onCancel}', 'disabled={loading}',
        'destructive', 'role="alertdialog"', 'aria-modal="true"',
        'useId()', 'ref={cancelButtonRef}', 'keepFocusInside(event, dialogRef.current)',
        'if (!loadingRef.current)', 'previouslyFocused?.isConnected',
    ]) assert.ok(dialog.includes(token), token);
    assert.doesNotMatch(dialog, /id="confirm-dialog-title"/);
});

test('Los estilos transversales se acotan a la aplicación autenticada y respetan tablas e impresión', () => {
    const css = read('src/styles/phase6-accessibility.css');
    const main = read('src/main.jsx');
    assert.match(main, /import '\.\/styles\/phase6-accessibility\.css'/);
    assert.match(css, /100dvh/);
    assert.match(css, /prefers-reduced-motion/);
    assert.match(css, /\.cjm-design-2026 \.cjm-skip-link:focus-visible/);
    assert.match(css, /min-height: 44px/);
    assert.doesNotMatch(css, /(?:^|\n)\s*(?:body|html|table|\.cjm-table|\.cjm-modal|\.print|\.etiqueta)\s*\{/);
});
