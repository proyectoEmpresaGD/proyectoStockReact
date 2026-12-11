"""Genera un SQL para los SKU aprobados en la auditoría. No conecta a la base."""
import argparse
from pathlib import Path

from openpyxl import load_workbook

from auditar_cn import cargar_cn, codigo, texto


def literal(s):
    return "'" + s.replace("'", "''") + "'"


def leer_aprobaciones(libro, catalogo, anio):
    resumen = libro['Resumen']
    if resumen['B1'].value != f'NC {anio}':
        raise ValueError(f'El libro de revisión no está etiquetado como NC {anio}')
    aprobaciones = {}
    for nombre in ('Productos', 'Prioridad', 'Conflictos'):
        hoja = libro[nombre]
        filas = iter(hoja.values)
        posiciones = {v: i for i, v in enumerate(next(filas))}
        for num, fila in enumerate(filas, 2):
            def campo(nombre):
                return fila[posiciones[nombre]]
            nuevo = codigo(campo('Código aprobado'))
            if not nuevo:
                continue
            sku = texto(campo('SKU'))
            antes = str(campo('Código actual') or '')
            evidencia = texto(campo('Evidencia'))
            error = f'{hoja.title}, fila {num}'
            if nuevo not in catalogo or not sku or not evidencia:
                raise ValueError(f'{error}: se requiere un SKU, un código de la edición y evidencia')
            if texto(campo('Estado')).startswith('Auxiliar'):
                raise ValueError(f'{error}: el SKU {sku} está identificado como auxiliar')
            if codigo(antes) == nuevo:
                continue
            formato_erp = f'{nuevo[:4]} {nuevo[4:6]} {nuevo[6:]}'
            cambio = (sku, antes, formato_erp, evidencia)
            if sku in aprobaciones and aprobaciones[sku] != cambio:
                raise ValueError(f'{error}: aprobación incompatible para {sku}')
            aprobaciones[sku] = cambio
    return list(aprobaciones.values())


def generar_sql(cambios):
    if not cambios:
        raise ValueError('El libro no contiene cambios aprobados')
    valores = ',\n    '.join('(' + ', '.join(map(literal, cambio)) + ')' for cambio in cambios)
    return f"""BEGIN;
SET LOCAL standard_conforming_strings = on;
CREATE TEMP TABLE cn_cambios (
    sku text PRIMARY KEY, codigo_anterior text NOT NULL,
    codigo_nuevo text NOT NULL, evidencia text NOT NULL
) ON COMMIT DROP;
INSERT INTO cn_cambios (sku, codigo_anterior, codigo_nuevo, evidencia) VALUES
    {valores};

DO $cn$
DECLARE afectados integer;
BEGIN
    UPDATE public.productos p
    SET codintrastat = c.codigo_nuevo
    FROM cn_cambios c
    WHERE p.codprodu = c.sku AND COALESCE(p.codintrastat, '') = c.codigo_anterior;
    GET DIAGNOSTICS afectados = ROW_COUNT;
    IF afectados <> (SELECT count(*) FROM cn_cambios) THEN
        RAISE EXCEPTION 'No se aplicó el lote. Hay SKU ausentes o códigos que cambiaron desde la auditoría.';
    END IF;
END
$cn$;

SELECT sku, codigo_anterior, codigo_nuevo, evidencia FROM cn_cambios ORDER BY sku;
COMMIT;
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('nomenclatura', type=Path)
    parser.add_argument('revision', type=Path)
    parser.add_argument('sql', type=Path)
    parser.add_argument('--anio', type=int, required=True)
    args = parser.parse_args()
    libro = load_workbook(args.revision, read_only=True, data_only=True)
    try:
        aprobados = leer_aprobaciones(libro, cargar_cn(args.nomenclatura), args.anio)
    finally:
        libro.close()
    args.sql.write_text(generar_sql(aprobados), encoding='utf-8')


if __name__ == '__main__':
    main()
