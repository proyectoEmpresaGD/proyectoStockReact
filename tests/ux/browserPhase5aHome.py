"""Prueba aislada de las rejillas CSS de Inicio, no monta React ni consulta APIs."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import shutil
ROOT = Path(__file__).resolve().parents[2]
HTML = '''<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>
*{box-sizing:border-box}body{margin:0}.cjm-design-2026{padding:12px;min-height:100vh}.cjm-home-kpis{padding:12px}.cjm-home-kpi,.cjm-home-shortcut{padding:16px;border-radius:14px}.cjm-home-shortcut{text-decoration:none}.tabular-nums{font-size:30px;font-weight:600}.cjm-home-shortcut h3{margin:8px 0}.cjm-home-shortcut p{margin:0}.cjm-home-kpi p{margin:0}.cjm-home-kpi-grid,.cjm-home-shortcut-grid{margin-bottom:16px}
</style></head><body><main class="cjm-design-2026"><div class="cjm-home-page"><section class="cjm-home-kpis"><h2>Indicadores</h2><div class="cjm-home-kpi-grid">''' + ''.join(f'<article class="cjm-home-kpi"><p>{name}</p><p class="tabular-nums">{value}</p></article>' for name,value in [('Clientes','0'),('Productos','—'),('Stock total','12345678,90'),('Pedidos','124')]) + '''</div></section><section><h2>Accesos principales</h2><div class="cjm-home-shortcut-grid">''' + ''.join(f'<a href="#demo" class="cjm-home-shortcut"><h3>{name}</h3><p>Consulta la información disponible según tu perfil.</p></a>' for name in ['Clientes','Stock','Ferias · Contactos y pedidos','Agenda comercial','Reservas','Centro de informes','Vacaciones','SGA · Pruebas']) + '''<div class="cjm-home-shortcut cjm-home-shortcut--informational">Operaciones</div></div></section></div></main></body></html>'''
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    for theme in ('light','dark'):
        for width,height in ((320,440),(390,844),(667,375),(768,640),(1440,800)):
            page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
            page.set_content(HTML)
            for name in ('phase4-design.css','phase6-accessibility.css'):
                page.add_style_tag(content=(ROOT/'src/styles'/name).read_text())
            page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',theme)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (theme,width,'overflow')
            for selector in ('.cjm-home-kpi','.cjm-home-shortcut'):
                for el in page.locator(selector).all():
                    box=el.bounding_box()
                    assert box['x']>=-1 and box['x']+box['width']<=width+1,(theme,width,box)
                    assert el.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1'),(theme,width,selector,'card overflow')
            page.keyboard.press('Tab')
            assert page.locator('a.cjm-home-shortcut').first.evaluate('(el)=>el===document.activeElement')
            assert page.locator('a.cjm-home-shortcut').first.evaluate('(el)=>getComputedStyle(el).outlineStyle')=='solid'
            print(f'PASS {theme} {width}x{height}: rejillas sin desbordamiento, primer enlace enfocable y foco visible')
            page.close()
    browser.close()
