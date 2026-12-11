-- Solo lectura. Cambiar las dos fechas al preparar otra edición.
WITH movimientos AS (
    SELECT codprodu, COUNT(*) FILTER (WHERE flujo = 'V') AS lineas_venta_iva_04_16,
           COUNT(*) FILTER (WHERE flujo = 'C') AS lineas_compra_iva_04_16
    FROM (
        SELECT codprodu, 'V' AS flujo FROM public.albventa_linea
        WHERE fecha >= DATE '2026-01-01' AND fecha < DATE '2027-01-01'
          AND LPAD(TRIM(codiva), 2, '0') IN ('04', '16') AND COALESCE(impbruto, 0) <> 0
        UNION ALL
        SELECT codprodu, 'C' AS flujo FROM public.albcompra_linea
        WHERE fecha >= DATE '2026-01-01' AND fecha < DATE '2027-01-01'
          AND LPAD(TRIM(codiva), 2, '0') IN ('04', '16') AND COALESCE(impbruto, 0) <> 0
    ) u
    GROUP BY codprodu
)
SELECT p.codprodu, p.desprodu, p.codintrastat, p.codfamil, p.codsubfamil, p.codmarca,
       p.codtipo, p.composicion, p.gramaje, p.ancho, p.coleccion, p.codarticulo,
       p.fecbaja IS NOT NULL AS baja, p.obsoleto, p.especificaciones IS NOT NULL AS especificaciones,
       COALESCE(m.lineas_venta_iva_04_16, 0) AS lineas_venta_iva_04_16,
       COALESCE(m.lineas_compra_iva_04_16, 0) AS lineas_compra_iva_04_16
FROM public.productos p LEFT JOIN movimientos m USING (codprodu)
ORDER BY p.codprodu;
