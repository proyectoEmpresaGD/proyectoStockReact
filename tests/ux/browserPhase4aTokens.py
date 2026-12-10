from pathlib import Path
from playwright.sync_api import sync_playwright
import os
fixture = Path(__file__).parent / 'fixtures' / 'phase4a-tokens.html'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'), args=['--no-sandbox'])
    for width in (360, 768, 1440):
        page = browser.new_page(viewport={'width': width, 'height': 850})
        html = fixture.read_text(encoding='utf-8')
        for name in ('index.css', 'styles/phase4-design.css'):
            css = (fixture.parent.parent.parent.parent / 'src' / name).read_text(encoding='utf-8')
            html = html.replace(f'<link rel="stylesheet" href="../../../src/{name}">', f'<style>{css}</style>')
        page.set_content(html)
        for theme, action, text in [('light','rgb(49, 93, 133)','rgb(255, 255, 255)'),('dark','rgb(157, 187, 217)','rgb(21, 36, 53)')]:
            page.evaluate('(theme) => document.documentElement.dataset.theme = theme',theme)
            page.mouse.move(0,0)
            page.wait_for_timeout(250)
            button=page.locator('.cjm-primary-button')
            assert button.evaluate('(e) => getComputedStyle(e).backgroundColor') == action
            assert button.evaluate('(e) => getComputedStyle(e).color') == text
            assert page.locator('#outside').evaluate("e => getComputedStyle(e).getPropertyValue('--cjm-action').trim()") == ''
            page.locator('#query').focus()
            page.keyboard.press('Tab')
            assert button.evaluate("e => e.matches(':focus-visible') && getComputedStyle(e).outlineStyle === 'solid'")
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            print(f'PASS {width}px {theme}: color, scope, keyboard focus, overflow')
        page.close()
    browser.close()
