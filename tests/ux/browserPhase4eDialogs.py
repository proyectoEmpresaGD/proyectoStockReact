"""Prueba aislada: CSS y utilidad de foco reales, ciclo del diálogo simulado.
No ejecuta React, Tailwind compilado, Toastify ni peticiones de red.
"""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[2]
html = (root / 'tests/ux/fixtures/phase4e-dialogs.html').read_text(encoding='utf-8')
helper = (root / 'src/utils/keyboardFocus.js').read_text(encoding='utf-8').replace('export function', 'function')
with sync_playwright() as p:
    binary = shutil.which('chromium') or shutil.which('google-chrome')
    launch = {'args': ['--no-sandbox', '--disable-dev-shm-usage']}
    if binary:
        launch['executable_path'] = binary
    browser = p.chromium.launch(**launch)
    for width, height in ((320, 440), (768, 640), (1440, 800)):
        for theme in ('light', 'dark'):
            page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.set_content(html)
            for name in ('index.css', 'styles/phase4-design.css', 'styles/phase6-accessibility.css'):
                page.add_style_tag(content=(root / 'src' / name).read_text(encoding='utf-8'))
            page.add_script_tag(content=helper + '''
                const byId = id => document.getElementById(id);
                const dialog = byId('dialog'), backdrop = byId('backdrop');
                const cancel = byId('cancel'), confirm = byId('confirm');
                let loading = false;
                window.setBusy = (busy) => {
                    loading = busy;
                    cancel.disabled = confirm.disabled = busy;
                    byId('footer').setAttribute('aria-busy', String(busy));
                    byId('status').textContent = busy ? 'Procesando…' : '';
                    (busy ? dialog : cancel).focus();
                };
                byId('open').onclick = () => { backdrop.hidden = false; cancel.focus(); };
                cancel.onclick = () => { if (!loading) { backdrop.hidden = true; byId('open').focus(); } };
                confirm.onclick = () => window.setBusy(true);
                document.addEventListener('keydown', e => {
                    if (backdrop.hidden) return;
                    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!loading) cancel.click(); }
                    else if (e.key === 'Tab') keepFocusInside(e, dialog);
                }, true);
                window.focusableIds = () => getVisibleFocusable(dialog).map(e => e.id);
            ''')
            page.evaluate('(theme) => document.documentElement.dataset.theme = theme', theme)
            page.locator('#open').click()
            assert page.evaluate('document.activeElement.id') == 'cancel'
            assert page.evaluate('focusableIds()') == ['cancel', 'confirm']
            page.keyboard.press('Shift+Tab')
            assert page.evaluate('document.activeElement.id') == 'confirm'
            page.keyboard.press('Tab')
            assert page.evaluate('document.activeElement.id') == 'cancel'
            page.locator('#confirm').click()
            assert page.evaluate('document.activeElement.id') == 'dialog'
            assert page.locator('#cancel').is_disabled() and page.locator('#confirm').is_disabled()
            page.keyboard.press('Tab')
            page.keyboard.press('Escape')
            assert page.locator('#dialog').is_visible() and page.evaluate('document.activeElement.id') == 'dialog'
            page.evaluate('setBusy(false)')
            assert page.evaluate('document.activeElement.id') == 'cancel'
            page.locator('#error').evaluate("e => { e.hidden = false; e.textContent = 'Mensaje de error de prueba. '.repeat(30); }")
            expected = 'rgb(161, 46, 49)' if theme == 'light' else 'rgb(255, 192, 193)'
            assert page.locator('#error').evaluate('e=>getComputedStyle(e).color') == expected
            assert page.locator('.cjm-confirm-icon-danger').evaluate('e=>getComputedStyle(e).color') == expected
            assert page.locator('#description').evaluate('e=>getComputedStyle(e).whiteSpace') == 'pre-line'
            assert page.locator('#confirm').bounding_box()['height'] >= 44
            footer = page.locator('#footer').bounding_box()
            assert footer['y'] >= 0 and footer['y'] + footer['height'] <= height + 1, (width, height, footer)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.keyboard.press('Escape')
            assert not page.locator('#dialog').is_visible() and page.evaluate('document.activeElement.id') == 'open'
            toast_color = '#a12e31' if theme == 'light' else '#ffc0c1'
            assert page.locator('#toast').evaluate("e=>getComputedStyle(e).getPropertyValue('--toastify-icon-color-error').trim()") == toast_color
            assert page.locator('#close-toast').bounding_box()['height'] >= 24
            assert not errors, errors
            print(f'PASS {width}x{height} {theme}: focus, busy state, scroll, alert and toast styles')
            page.close()
    browser.close()
