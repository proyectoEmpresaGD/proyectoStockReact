// Pure Intrastat helpers; controller methods retain the original public interface.

export function normalize(value) {
    if (!value) return '';
    return String(value).trim();
}

export function getColumnKey(rows, target) {
    return Object.keys(rows[0]).find(k =>
        k.trim().toUpperCase() === target.toUpperCase()
    );
}

export function getVentasOutputHeaders() {
    return [
        'ESTADO MIEMBRO DE PROCEDENCIA/DESTINO (A2)',
        'CONDICIONES DE ENTREGA',
        'DESCRIPCION_MERCANCIA',
        'CODIGO DE LAS MERCANCÍAS ',
        'UNIDADES SUPLEMENTARIAS',
        'MODALIDAD DE TRANSPORTE (N1)',
        'PAIS DE ORIGEN (A2)',
        'MASA NETA EN KG',
        'IMPORTE FACTURADO',
        'NIF VIES',
        'FACTURA',
        'IMPORTE FACTURA',
        'PORTES',
        'KM_ESPANA',
        'KM_FRONTERA',
        'FACTURA ABONO',
        'AJUSTE_REDONDEO',
        'AGREGADA_POR_FACTURA_MES',
        'ERROR_FACTURA',
    ];
}

export function parseExcelNumber(value) {
    if (
        value === null ||
        value === undefined ||
        value === ''
    ) {
        return '';
    }

    if (
        typeof value === 'number'
    ) {
        return Number.isFinite(value)
            ? value
            : '';
    }

    let normalizedValue =
        String(value)
            .trim()
            .replace(/\s+/g, '');

    if (!normalizedValue) {
        return '';
    }

    const hasComma =
        normalizedValue.includes(',');

    const hasPoint =
        normalizedValue.includes('.');

    if (
        hasComma &&
        hasPoint
    ) {
        const lastCommaIndex =
            normalizedValue.lastIndexOf(',');

        const lastPointIndex =
            normalizedValue.lastIndexOf('.');

        if (
            lastCommaIndex >
            lastPointIndex
        ) {
            normalizedValue =
                normalizedValue
                    .replace(/\./g, '')
                    .replace(',', '.');
        } else {
            normalizedValue =
                normalizedValue
                    .replace(/,/g, '');
        }
    } else if (hasComma) {
        normalizedValue =
            normalizedValue
                .replace(',', '.');
    }

    const numberValue =
        parseFloat(
            normalizedValue
        );

    return Number.isFinite(
        numberValue
    )
        ? numberValue
        : '';
}

export function getVentasZebraFillColor() {
    return 'D6D6D6';
}

export function normalizeFacturaForSort(factura) {
    return String(factura || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');
}

export function splitFacturaForSort(factura, normalize = normalizeFacturaForSort) {
    const normalizedFactura =
        normalize(factura);

    const match =
        normalizedFactura.match(
            /^([A-ZÀ-ÿ-]*?)(\d+)$/
        );

    if (!match) {
        return {
            serie: normalizedFactura,
            numero: 0,
            raw: normalizedFactura,
        };
    }

    return {
        serie: match[1],
        numero: Number(match[2]),
        raw: normalizedFactura,
    };
}

export function sortRowsByFactura(rows, split = splitFacturaForSort) {
    return [...rows].sort((a, b) => {
        const facturaA =
            split(
                a.FACTURA
            );

        const facturaB =
            split(
                b.FACTURA
            );

        const serieCompare =
            facturaA.serie.localeCompare(
                facturaB.serie,
                'es',
                {
                    sensitivity: 'base',
                }
            );

        if (serieCompare !== 0) {
            return serieCompare;
        }

        if (
            facturaA.numero !==
            facturaB.numero
        ) {
            return (
                facturaA.numero -
                facturaB.numero
            );
        }

        return facturaA.raw.localeCompare(
            facturaB.raw,
            'es',
            {
                sensitivity: 'base',
                numeric: true,
            }
        );
    });
}

export function parseFactura(factura) {
    if (!factura) {
        return null;
    }

    const [
        serie,
        numero,
    ] =
        String(factura)
            .split('-');

    return {
        codserfacventa:
            serie?.trim(),

        nfacventa:
            numero?.trim(),
    };
}

export function isFacturaAbonoVentas(factura) {
    const normalized =
        String(
            factura || ''
        )
            .trim()
            .toUpperCase()
            .replace(
                /\s+/g,
                ''
            );

    return /^[A-ZÀ-Ÿ]{2}/
        .test(normalized);
}

export function repartirImporteEntreLineas(importeTotal, numeroLineas) {
    if (
        !Number.isInteger(numeroLineas) ||
        numeroLineas <= 0
    ) {
        return [];
    }

    const importeEnCentimos =
        Math.round(Number(importeTotal || 0) * 100);

    const signo =
        importeEnCentimos < 0
            ? -1
            : 1;

    const centimosAbsolutos =
        Math.abs(importeEnCentimos);

    const centimosPorLinea =
        Math.floor(
            centimosAbsolutos / numeroLineas
        );

    let centimosRestantes =
        centimosAbsolutos % numeroLineas;

    return Array.from(
        { length: numeroLineas },
        () => {
            let centimosLinea =
                centimosPorLinea;

            if (centimosRestantes > 0) {
                centimosLinea += 1;
                centimosRestantes -= 1;
            }

            return Number(
                (
                    signo *
                    centimosLinea /
                    100
                ).toFixed(2)
            );
        }
    );
}

export function getComprasOutputHeaders() {
    return [
        'ESTADO MIEMBRO DE PROCEDENCIA/DESTINO (A2)',
        'INCOTERMS',
        'DESCRIPCION_MERCANCIA',
        'CODIGO DE LAS MERCANCÍAS ',
        'MODO DE TRANSPORTE',
        'PAIS DE ORIGEN (A2)',
        'MASA NETA EN KG',
        'PESO MEDIO EN FRA (KG)',
        'UNIDADES SUPLEMENTARIAS',
        'IMPORTE FACTURADO',
        'FACTURA',
        'FACTURA ABONO',
        'PORTES',
        'IMPORTE FACTURA',
        'KM_ESPANA',
        'KM_FRONTERA',
        'IMP. FAC. ABONO',
        'AJUSTE_REDONDEO',
        'AJUSTE_EXTRA',
        'ERROR_PRODUCTO',
        'AGREGADA_POR_FACTURA_MES',
        'ERROR_FACTURA',
    ];
}

export function parseFacturaCompra(facturaRaw) {
    if (!facturaRaw) return null;

    const factura =
        String(facturaRaw)
            .trim()
            .toUpperCase();

    if (factura.includes('-')) {
        const [serie, numero] =
            factura.split('-');

        return {
            codserfaccompra:
                serie.trim(),

            nfaccompra:
                numero.trim(),
        };
    }

    return {
        codserfaccompra: null,
        nfaccompra: factura
    };
}

export function normalizeFacturaKey({ serie, numero }) {
    if (
        serie === undefined ||
        serie === null ||
        numero === undefined ||
        numero === null
    ) {
        return '';
    }

    return `${serie}-${numero}`
        .replace(/\s+/g, '')
        .toUpperCase();
}

export function sanitizeRowsForExcel(rows) {
    return rows.map(row => {
        const cleanRow = {};

        for (const [key, value] of Object.entries(row)) {
            if (
                typeof value === 'number' &&
                !Number.isFinite(value)
            ) {
                cleanRow[key] = '';
                continue;
            }

            if (
                typeof value === 'string' &&
                value.trim().toUpperCase() === 'NAN'
            ) {
                cleanRow[key] = '';
                continue;
            }

            cleanRow[key] = value;
        }

        return cleanRow;
    });
}

