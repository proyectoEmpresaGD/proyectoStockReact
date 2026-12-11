"""Cruza un inventario CSV con una edición de la Nomenclatura Combinada."""
import argparse
import csv
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


def texto(value):
    return str(value if value is not None else '').strip()


def codigo(value):
    return re.sub(r'\s+', '', texto(value))


def cargar_cn(fichero):
    libro = load_workbook(fichero, read_only=True, data_only=True)
    filas = iter(libro.worksheets[0].values)
    columnas = [texto(value) for value in next(filas)]
    pos = {nombre: columnas.index(nombre) for nombre in ('CN', 'NBDASH', 'DM', 'SU', 'UPD')}
    catalogo, ruta = {}, {}
    for fila in filas:
        clave = codigo(fila[pos['CN']])
        nombre = ' '.join(texto(fila[pos['DM']]).split())
        nivel = fila[pos['NBDASH']]
        if not nombre:
            continue
        if nivel in ('', None):
            ruta.clear()
            continue
        nivel = int(nivel)
        ruta = {i: valor for i, valor in ruta.items() if i < nivel}
        ruta[nivel] = nombre
        if re.fullmatch(r'[0-9]{8}', clave):
            if clave in catalogo:
                raise ValueError(f'Código duplicado en el fichero NC: {clave}')
            catalogo[clave] = {
                'texto': nombre,
                'descripcion': ' · '.join(ruta.values()),
                'unidad': texto(fila[pos['SU']]),
                'nombre_unidad': texto(fila[pos['UPD']]),
            }
    libro.close()
    if not catalogo:
        raise ValueError('El fichero NC no contiene códigos de ocho dígitos')
    return catalogo


def clave_tecnica(p):
    atributos = ('codmarca', 'codfamil', 'codsubfamil', 'codtipo', 'coleccion', 'composicion', 'gramaje', 'ancho')
    valores = tuple(' '.join(texto(p.get(k)).upper().split()) for k in atributos)
    return valores if all(valores) else None


def auxiliar(p):
    sku = texto(p['codprodu']).upper()
    return not sku or sku == 'COMPRAS' or bool(re.fullmatch(r'PORTES\d+', sku))


def alerta_algodon(actual, composicion):
    if not actual.startswith(('5208', '5209')):
        return ''
    partes = [re.fullmatch(r'\s*(\d+(?:\.\d+)?)\s*%\s*([A-Z]+)\s*', valor)
              for valor in texto(composicion).upper().split(',')]
    if not partes or not all(partes):
        return ''
    fibras = [(float(m[1]), m[2]) for m in partes]
    if abs(sum(pct for pct, _ in fibras) - 100) >= 0.01:
        return ''
    algodon = [pct for pct, fibra in fibras if fibra in ('CO', 'COT', 'COTTON', 'ALGODON')]
    if algodon and sum(algodon) < 85:
        return f'La ficha indica {sum(algodon):g} % de algodón. La partida exige al menos un 85 %.'
    return ''


def revisar(productos, catalogo):
    equivalencias = defaultdict(lambda: defaultdict(list))
    for p in productos:
        actual = codigo(p['codintrastat'])
        clave = clave_tecnica(p)
        if clave and actual in catalogo and not auxiliar(p):
            equivalencias[clave][actual].append(p['codprodu'])

    revision = []
    for p in productos:
        actual = codigo(p['codintrastat'])
        candidatos = equivalencias.get(clave_tecnica(p), {})
        es_auxiliar = auxiliar(p)
        propuesto = next(iter(candidatos)) if not es_auxiliar and actual not in catalogo and len(candidatos) == 1 else ''
        alerta = alerta_algodon(actual, p.get('composicion')) if actual in catalogo else ''
        conflicto = len(candidatos) > 1
        if es_auxiliar:
            estado = 'Auxiliar / no asignar automáticamente'
        elif alerta:
            estado = 'Vigente · composición incompatible'
        elif actual in catalogo and conflicto:
            estado = 'Vigente · códigos distintos en fichas similares'
        elif actual in catalogo:
            estado = 'Existe en NC · revisar clasificación si procede'
        elif actual:
            estado = 'Código ajeno a la edición'
        elif propuesto:
            estado = 'Vacío · candidato por ficha similar'
        else:
            estado = 'Vacío · faltan pruebas de clasificación'

        datos = catalogo.get(actual, {})
        faltantes = ', '.join(
            rotulo for campo, rotulo in (
                ('composicion', 'composición'), ('gramaje', 'gramaje'), ('ancho', 'ancho')
            ) if not texto(p.get(campo))
        )
        ventas, compras = (int(p.get(k) or 0) for k in ('lineas_venta_iva_04_16', 'lineas_compra_iva_04_16'))
        revision.append({
            'producto': p, 'actual': actual, 'estado': estado, 'auxiliar': es_auxiliar,
            'propuesto': propuesto, 'referencias': candidatos.get(propuesto, [])[:8],
            'alternativas': sorted(candidatos) if (conflicto or actual not in catalogo) and not es_auxiliar else [],
            'datos': datos, 'faltantes': faltantes, 'ventas': ventas, 'compras': compras,
            'alerta': alerta, 'conflicto': conflicto and not es_auxiliar,
        })
    return revision


def agregar(hoja, filas, anchuras):
    for num, fila in enumerate(filas, 1):
        for columna, valor in enumerate(fila, 1):
            celda = hoja.cell(num, columna, valor)
            if isinstance(valor, str):
                celda.data_type = 's'
    hoja.freeze_panes = 'C2'
    hoja.auto_filter.ref = hoja.dimensions
    hoja.sheet_view.showGridLines = False
    for celda in hoja[1]:
        celda.fill = PatternFill('solid', fgColor='243953')
        celda.font = Font(name='Calibri', color='FFFFFF', bold=True)
        celda.alignment = Alignment(wrap_text=True, vertical='center')
    hoja.row_dimensions[1].height = 30
    for i, anchura in enumerate(anchuras, 1):
        hoja.column_dimensions[get_column_letter(i)].width = anchura


def exportar(fichero, revision, catalogo, anio):
    libro = Workbook()
    resumen = libro.active
    resumen.title = 'Resumen'
    estados = Counter(r['estado'] for r in revision)
    pendientes = [r for r in revision if not r['auxiliar'] and r['actual'] not in catalogo]
    prioridad = [r for r in pendientes if r['ventas'] or r['compras']]
    agregar(resumen, [
        ('Control de clasificación arancelaria', f'NC {anio}'),
        ('Referencias del catálogo revisadas', len(revision)),
        ('Códigos de 8 dígitos de la edición', len(catalogo)),
        ('Con código existente en NC', sum(r['actual'] in catalogo for r in revision)),
        ('Sin código', sum(not r['actual'] for r in revision)),
        ('Código informado fuera de la edición', sum(bool(r['actual']) and r['actual'] not in catalogo for r in revision)),
        ('Pendientes con líneas de IVA 04/16, excepto auxiliares identificados', len(prioridad)),
        ('Candidatos por ficha similar', sum(bool(r['propuesto']) for r in revision)),
        ('Códigos vigentes con conflicto de fichas o alerta de composición', sum(
            r['actual'] in catalogo and (r['conflicto'] or bool(r['alerta'])) for r in revision
        )),
        ('Líneas para priorizar', 'Albaranes con importe distinto de cero. El IVA se usa para ordenar la revisión, no certifica que la línea deba declararse en Intrastat.'),
        ('Existencia del código', 'Verifica que la subpartida existe. La ficha y las notas arancelarias determinan si corresponde al producto.'),
        ('Candidatos y evidencia', 'Completar Código aprobado y Evidencia antes de generar la actualización. Ejemplos de evidencia: ficha técnica contrastada, clasificación del proveedor o IAV aplicable.'),
        ('Estados de revisión', 'Código pendiente, auxiliares y códigos vigentes se distinguen en el catálogo. Las descripciones comerciales se conservan.'),
        *sorted(estados.items()),
    ], [76, 115])
    for row in (10, 11, 12, 13):
        resumen.cell(row, 2).alignment = Alignment(wrap_text=True, vertical='center')
        resumen.row_dimensions[row].height = 31

    cabecera = (
        'SKU', 'Descripción comercial', 'Código actual', 'Estado', 'NC 8 dígitos',
        'Texto oficial', 'Descripción con jerarquía', 'Unidad suplementaria',
        'Líneas venta IVA 04/16', 'Líneas compra IVA 04/16', 'Marca', 'Familia',
        'Subfamilia', 'Tipo ERP', 'Colección', 'Composición', 'Gramaje', 'Ancho',
        'Ref. artículo', 'Tiene especificaciones en Neon', 'Baja', 'Obsoleto',
        'Datos técnicos vacíos', 'Candidato (revisar)', 'Descripción candidato',
        'SKU de referencia', 'Alternativas para comparar', 'Alerta de composición', 'Código aprobado', 'Evidencia',
    )
    def fila(r):
        p, d, propuesta = r['producto'], r['datos'], r['propuesto']
        return (
            p['codprodu'], p.get('desprodu'), p.get('codintrastat'), r['estado'], r['actual'],
            d.get('texto'), d.get('descripcion'), d.get('unidad'),
            r['ventas'], r['compras'], p.get('codmarca'), p.get('codfamil'),
            p.get('codsubfamil'), p.get('codtipo'), p.get('coleccion'), p.get('composicion'),
            p.get('gramaje'), p.get('ancho'), p.get('codarticulo'), p.get('especificaciones'),
            p.get('baja'), p.get('obsoleto'), r['faltantes'], propuesta,
            catalogo.get(propuesta, {}).get('descripcion'), ', '.join(r['referencias']),
            ', '.join(r['alternativas']), r['alerta'], '', '',
        )

    ordenados = sorted(revision, key=lambda r: (-(r['ventas'] + r['compras']), r['producto']['codprodu']))
    prioridades = [r for r in ordenados if not r['auxiliar'] and r['actual'] not in catalogo and (r['ventas'] or r['compras'])]
    anchos = [18, 53, 17, 44, 15, 54, 72, 19, 17, 17, 13, 12, 12, 13, 26, 36, 12, 13, 19, 17, 10, 12, 28, 16, 72, 35, 34, 55, 17, 50]
    conflictos = [r for r in ordenados if r['actual'] in catalogo and (r['alerta'] or r['conflicto'])]
    conflictos.sort(key=lambda r: not bool(r['alerta']))
    for nombre, datos in (('Prioridad', prioridades), ('Conflictos', conflictos), ('Productos', ordenados)):
        hoja = libro.create_sheet(nombre)
        agregar(hoja, (cabecera, *(fila(r) for r in datos)), anchos)
        hoja.freeze_panes = 'D2'
    nomenclatura = libro.create_sheet('Nomenclatura')
    agregar(nomenclatura, [
        ('Código NC', 'Texto oficial', 'Descripción con jerarquía', 'Unidad', 'Descripción unidad'),
        *((c, d['texto'], d['descripcion'], d['unidad'], d['nombre_unidad']) for c, d in sorted(catalogo.items()))
    ], [17, 70, 105, 18, 55])
    libro.save(fichero)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('nomenclatura', type=Path)
    parser.add_argument('productos', type=Path, help='CSV con cabeceras, delimitado por coma')
    parser.add_argument('salida', type=Path)
    parser.add_argument('--anio', type=int, required=True)
    parser.add_argument('--catalogo-json', type=Path)
    args = parser.parse_args()
    catalogo = cargar_cn(args.nomenclatura)
    with args.productos.open(encoding='utf-8-sig', newline='') as fichero:
        productos = list(csv.DictReader(fichero))
    if not productos or not {'codprodu', 'desprodu', 'codintrastat'} <= productos[0].keys():
        raise ValueError('Se requieren productos con codprodu, desprodu y codintrastat')
    skus = [p['codprodu'] for p in productos]
    if len(set(skus)) != len(skus):
        raise ValueError('El inventario contiene SKU duplicados')
    exportar(args.salida, revisar(productos, catalogo), catalogo, args.anio)
    if args.catalogo_json:
        descripciones = {c: d['descripcion'] for c, d in catalogo.items()}
        args.catalogo_json.write_text(
            json.dumps({'anio': args.anio, 'descripciones': descripciones}, ensure_ascii=False, separators=(',', ':')) + '\n',
            encoding='utf-8',
        )


if __name__ == '__main__':
    main()
