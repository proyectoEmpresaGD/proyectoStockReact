"""Smoke visual aislado Fase 6; NO sustituye E2E de la app React.

Requiere Python con Playwright y Chromium. Todo se ejecuta en memoria
sin HTTP, sin servicios ni conexiones a bases de datos.
"""
from pathlib import Path
import json
import re
import shutil

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
HTML = ROOT / "tests/ux/fixtures/phase6-smoke.html"


def run():
    html = HTML.read_text(encoding="utf-8")
    html = re.sub(r"<link[^>]*>", "", html)
    html = re.sub(r'<script type="module">.*?</script>', '', html, flags=re.S)
    helper = (ROOT / "src/utils/keyboardFocus.js").read_text(encoding="utf-8").replace(
        "export function", "function"
    )
    results = []
    with sync_playwright() as playwright:
        binary = shutil.which("chromium") or shutil.which("google-chrome")
        launch = {"headless": True, "args": ["--no-sandbox", "--disable-dev-shm-usage"]}
        if binary:
            launch["executable_path"] = binary
        browser = playwright.chromium.launch(**launch)
        for theme in ("light", "dark"):
            for width in (320, 375, 768, 1024, 1440):
                page = browser.new_page(viewport={"width": width, "height": 720})
                page_errors = []
                page.on("pageerror", lambda error: page_errors.append(str(error)))
                page.set_content(html)
                for style_file in ("phase4-design.css", "phase6-accessibility.css"):
                    page.add_style_tag(content=(ROOT / "src/styles" / style_file).read_text(encoding="utf-8"))
                page.add_script_tag(content=(
                    helper + "\nwindow.keepFocusInside=keepFocusInside;window.getVisibleFocusable=getVisibleFocusable;"
                ))
                page.evaluate("""() => {
                    const byId = id => document.getElementById(id);
                    byId('skip').onclick = () => byId('main-content').focus();
                    byId('open').onclick = () => { byId('backdrop').classList.add('open'); byId('cancel').focus(); };
                    byId('cancel').onclick = () => { byId('backdrop').classList.remove('open'); byId('open').focus(); };
                    document.addEventListener('keydown', e => {
                        if (!byId('backdrop').classList.contains('open')) return;
                        if (e.key === 'Escape') byId('cancel').click();
                        else if (e.key === 'Tab') window.keepFocusInside(e,byId('dialog'));
                    });
                    window.phase6Smoke=()=>({
                        hiddenLinks:window.getVisibleFocusable(byId('test-nav')).map(e=>e.id).filter(Boolean)
                    });
                }""")
                page.evaluate("theme => document.documentElement.dataset.theme=theme", theme)
                metrics = page.evaluate("""() => ({
                    horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
                    scrollHeight: Math.round(document.querySelector('.cjm-app-scroll').getBoundingClientRect().height),
                    expectedHeight: window.innerHeight,
                    hiddenLinks: window.phase6Smoke().hiddenLinks,
                })""")
                assert not metrics["horizontalOverflow"], (theme, width, metrics)
                assert abs(metrics["scrollHeight"] - metrics["expectedHeight"]) < 2, (theme, width, metrics)
                assert "hidden-link" not in metrics["hiddenLinks"], (theme, width, metrics)
                page.keyboard.press("Tab")
                assert page.evaluate("document.activeElement.id") == "skip", (theme, width, "skip")
                page.keyboard.press("Enter")
                assert page.evaluate("document.activeElement.id") == "main-content", (theme, width, "main")
                page.locator("#open").click()
                assert page.evaluate("document.activeElement.id") == "cancel", (theme, width, "cancel")
                page.locator("#confirm").focus()
                page.keyboard.press("Tab")
                assert page.evaluate("document.activeElement.id") == "cancel", (theme, width, "tab")
                page.keyboard.press("Shift+Tab")
                assert page.evaluate("document.activeElement.id") == "confirm", (theme, width, "shift-tab")
                page.keyboard.press("Escape")
                assert page.evaluate("document.activeElement.id") == "open", (theme, width, "escape")
                assert not page_errors, (theme, width, page_errors)
                results.append({"theme": theme, "viewport": width, "result": "PASS"})
                page.close()
        browser.close()
    print(json.dumps(results, ensure_ascii=False, indent=2))
    return results


if __name__ == "__main__":
    run()
