"""Prueba aislada de la geometría y colores de la ficha; no monta React ni consulta APIs."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil
ROOT=Path(__file__).resolve().parents[2]
HTML='''<!doctype html><html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;font:14px Arial}h2,h3,p{margin:0}a{font:inherit}.min-w-0{min-width:0}</style><main class="cjm-design-2026"><div class="cjm-modal-backdrop clients-workspace__backdrop"><section class="cjm-modal clients-workspace" role="dialog"><header class="clients-workspace__header"><div class="clients-workspace__identity"><div class="clients-workspace__avatar">E</div><div class="min-w-0"><p class="clients-workspace__eyebrow">Ficha de cliente</p><h2 class="clients-workspace__name">Empresa de ejemplo con un nombre comercial muy largo</h2><p class="clients-workspace__meta">000001 · Madrid</p></div></div><div class="clients-workspace__actions"><a href="#phone" class="clients-workspace__action clients-workspace__action--primary" aria-label="Llamar">☎<span>Llamar</span></a><a href="#mail" class="clients-workspace__action" aria-label="Correo">@<span>Correo</span></a><a href="#map" class="clients-workspace__action" aria-label="Mapa">⌖<span>Mapa</span></a><button class="clients-workspace__close" aria-label="Cerrar">×</button></div></header><div class="clients-workspace__layout"><nav class="clients-workspace__nav"><div class="clients-workspace__tabs">'''+''.join(f'<button class="clients-workspace__tab">{x}</button>' for x in ('Información','Pedidos pendientes','Historial de compras','Catálogo'))+'''</div></nav><div class="clients-workspace__main"><div class="clients-workspace__section-bar"><h3>Información</h3></div><div class="clients-workspace__panels"><div class="clients-workspace__pane"><div class="clients-info__layout"><section class="clients-info__section"><h4 class="clients-info__section-head">Datos comerciales</h4><dl><div class="clients-info__item"><dt>Cliente</dt><dd>Empresa de ejemplo</dd></div></dl></section><section class="clients-info__section"><h4>Contacto</h4><dl><div class="clients-info__item"><dt>Correo</dt><dd>contacto-muy-largo@example.com</dd></div></dl></section></div></div></div></div></div></section></div></main></html>'''
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'),args=['--no-sandbox'])
    for theme in ('light','dark'):
        for w,h in ((320,440),(390,844),(667,375),(768,640),(1440,800)):
            page=browser.new_page(viewport={'width':w,'height':h})
            page.set_content(HTML)
            for path in ('src/index.css','src/styles/phase4-design.css','src/styles/phase6-accessibility.css','src/components/clientes/clientesResponsive.css'):
                page.add_style_tag(content=(ROOT/path).read_text())
            page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',theme)
            for el in page.locator('.clients-workspace__actions > *').all():
                b=el.bounding_box(); assert b and b['x']>=-1 and b['x']+b['width']<=w+1 and b['y']+b['height']<=h+1 and b['height']>=44,(theme,w,h,b)
            assert page.locator('.clients-workspace__panels').evaluate('(el)=>el.clientHeight>0'),(theme,w,h)
            assert page.locator('.clients-workspace__action--primary').evaluate("el=>getComputedStyle(el).color=== (document.documentElement.dataset.theme==='dark'?'rgb(21, 36, 53)':'rgb(255, 255, 255)')"),(theme,w,h)
            page.keyboard.press('Tab'); assert page.locator('.clients-workspace__action--primary').evaluate('el=>el===document.activeElement')
            print(f'PASS {theme} {w}x{h}: acciones visibles, 44 px, color de acción y foco')
            page.close()
    browser.close()
