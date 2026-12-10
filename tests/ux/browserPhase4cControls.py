from pathlib import Path
from playwright.sync_api import sync_playwright
import os
root = Path(__file__).resolve().parents[2]
html = (root/'tests/ux/fixtures/phase4c-controls.html').read_text()
for name in ('index.css','styles/phase4-design.css'):
    html=html.replace(f'<link rel="stylesheet" href="../../../src/{name}">',f'<style>{(root/"src"/name).read_text()}</style>')
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
    for width in (360,768,1440):
        page=browser.new_page(viewport={'width':width,'height':800},reduced_motion='reduce')
        page.set_content(html)
        for theme in ('light','dark'):
            page.evaluate('(t)=>document.documentElement.dataset.theme=t',theme)
            assert page.locator('#query').bounding_box()['height']>=44
            assert page.locator('#brand').bounding_box()['height']>=44
            assert page.locator('.cjm-danger-button').evaluate("e=>getComputedStyle(e).color === (document.documentElement.dataset.theme==='dark'?'rgb(255, 192, 193)':'rgb(161, 46, 49)')")
            assert page.locator('.cjm-select__control').evaluate("e=>getComputedStyle(e).outlineStyle==='solid'")
            assert page.locator('[aria-invalid]').evaluate("e=>getComputedStyle(e).borderTopColor===getComputedStyle(document.querySelector('.cjm-danger-button')).color")
            page.locator('#query').focus(); page.keyboard.press('Tab')
            assert page.locator('#brand').evaluate("e=>e.matches(':focus-visible') && getComputedStyle(e).outlineStyle==='solid'")
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            print(f'PASS {width}px {theme}: controls, focus, danger, overflow')
        page.close()
    browser.close()
