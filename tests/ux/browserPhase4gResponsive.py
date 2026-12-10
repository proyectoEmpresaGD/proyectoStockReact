"""Prueba CSS aislada: no monta React ni consulta servicios."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil
ROOT = Path(__file__).resolve().parents[2]
HTML = '''<html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>
*{box-sizing:border-box} body{margin:0} .cjm-app-scroll{height:100vh;overflow-y:auto;padding-top:80px}
.cjm-header{position:fixed;inset:0 0 auto;height:80px;display:flex;align-items:center;justify-content:flex-end;padding:12px;backdrop-filter:blur(4px)}
.bell{position:relative;margin-right:100px}.cjm-stock-activity-panel{position:absolute;right:0;top:56px;width:min(26rem,calc(100vw - 1.25rem));overflow-y:auto;background:var(--cjm-surface);border:1px solid var(--cjm-border)}
.cjm-stock-activity-panel p{height:64px;margin:0;padding:8px}.cjm-page-loader-spinner{animation:spin 1s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}
</style></head><body><div class="cjm-design-2026"><div class="cjm-app-scroll"><header class="cjm-header"><div class="bell"><button>Actividad</button><section class="cjm-stock-activity-panel" tabindex="-1">''' + '<p>Notificación de entrada</p>'*20 + '''<button id="last">Consultar movimientos</button></section></div></header><main><div style="height:1200px"><button class="cjm-page-loader-spinner">Cargando</button></div></main></div></div></body></html>'''
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for theme in ('light','dark'):
        for width,height in ((320,440),(390,844),(667,375),(768,640),(1440,800)):
            page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
            page.set_content(HTML)
            for name in ('phase4-design.css','phase6-accessibility.css'):
                page.add_style_tag(content=(ROOT/'src/styles'/name).read_text())
            page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',theme)
            panel=page.locator('.cjm-stock-activity-panel')
            box=panel.bounding_box()
            assert box['x']>=-1 and box['x']+box['width']<=width+1,(theme,width,box)
            assert box['y']+box['height']<=height+1,(theme,width,box)
            page.locator('#last').scroll_into_view_if_needed()
            assert page.locator('#last').is_visible()
            last=page.locator('#last').bounding_box()
            assert last['y']>=box['y']-1 and last['y']+last['height']<=box['y']+box['height']+1,(theme,width,last,box)
            assert page.locator('.cjm-page-loader-spinner').evaluate('(el)=>getComputedStyle(el).animationName')=='none'
            assert page.locator('.cjm-app-scroll').evaluate('(el)=>getComputedStyle(el).scrollPaddingBlockStart')=='88px'
            print(f'PASS {theme} {width}x{height}: panel dentro de viewport, último control alcanzable, movimiento reducido, margen de foco')
            page.close()
    browser.close()
