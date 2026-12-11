import { parseExcelNumber } from './intrastatDomain.js';

export function normalizeAlbaranHeader(value) {
    return String(value).normalize('NFD').replace(/\p{M}/gu, '').trim().toUpperCase();
}

const text = value => String(value ?? '').trim();
const upper = value => text(value).toUpperCase();
const ALBARAN_FIELDS = ['ALBARAN', 'FECHA', 'CANAL', 'CANTIDAD', 'IMPORTE FACTURADO'];
const RAW_NUMERIC_FIELDS = new Set([
    'FECHA', 'CANTIDAD', 'IMPORTE FACTURADO', 'MASA NETA (KG)', 'UNIDAD SUPLEMENTARIA', 'IMP. FAC. ABONO',
]);

function readDate(value) {
    const input = text(value);
    const spanishDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input);
    const iso = spanishDate ? `${spanishDate[3]}-${spanishDate[2]}-${spanishDate[1]}` : input;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const date = new Date(`${iso}T00:00:00Z`);
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === iso ? iso : '';
}

function readNumber(value) {
    if (typeof value === 'number') return parseExcelNumber(value);
    const input = text(value);
    if (/^[+-]?\d+(?:[.,]\d+)?$/.test(input)) return parseExcelNumber(input);
    if (/^[+-]?\d{1,3}(?:\.\d{3}){2,}$/.test(input)) return Number(input.replaceAll('.', ''));
    if (/^[+-]?\d{1,3}(?:,\d{3}){2,}$/.test(input)) return Number(input.replaceAll(',', ''));
    const groupedDecimal = /^[+-]?(?:\d{1,3}(?:\.\d{3})+,\d+|\d{1,3}(?:,\d{3})+\.\d+)$/;
    return groupedDecimal.test(input) ? parseExcelNumber(input) : '';
}

function readCommodity(value) {
    const code = text(value).replace(/\s/g, '');
    return /^\d{8}$/.test(code) ? code : '';
}

export function readIntrastatSheet(XLSX, sheet, date1904 = false) {
    if (!sheet) return { hasSheet: false, rows: [] };

    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });
    if (!rows.length) return { hasSheet: true, rows };

    const headers = Object.keys(rows[0]).map(normalizeAlbaranHeader);
    if (!headers.includes('ALBARAN') || headers.includes('FACTURA')) {
        return { hasSheet: true, rows };
    }

    const range = XLSX.utils.decode_range(sheet['!ref']);
    const columns = [];
    for (let column = range.s.c; column <= range.e.c; column += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: range.s.r, c: column })];
        const header = String(cell?.v ?? '');
        const normalized = normalizeAlbaranHeader(header);
        if (RAW_NUMERIC_FIELDS.has(normalized)) columns.push({ column, header, normalized });
    }

    for (const row of rows) {
        const rowIndex = row.__rowNum__;
        row.__FILA_ERP__ = rowIndex + 1;
        for (const { column, header, normalized } of columns) {
            const cell = sheet[XLSX.utils.encode_cell({ r: rowIndex, c: column })];
            if (cell?.t !== 'n') continue;
            if (normalized === 'FECHA') {
                const date = XLSX.SSF.parse_date_code(cell.v, { date1904 });
                row[header] = date
                    ? [String(date.y).padStart(4, '0'), String(date.m).padStart(2, '0'), String(date.d).padStart(2, '0')].join('-')
                    : '';
            } else {
                row[header] = cell.v;
            }
        }
    }
    return { hasSheet: true, rows };
}

export function intrastatAlbaranLineKey(serie, numero, linea) {
    return JSON.stringify([upper(serie), text(numero), text(linea)]);
}

function invoiceKey(candidate) {
    return JSON.stringify([
        candidate.serie_factura, candidate.numero_factura,
        candidate.estado_factura, candidate.fecha_contable,
    ]);
}

export async function adaptIntrastatAlbaranes(rows, tipo, mes, lookup) {
    const headers = new Map(Object.keys(rows[0]).map(key => [normalizeAlbaranHeader(key), key]));
    if (headers.has('FACTURA') || !headers.has('ALBARAN')) return null;

    const counterpart = tipo === 'ventas' ? 'CLIENTE' : 'PROVEEDOR';
    if (!headers.has(counterpart) && (headers.has('CLIENTE') || headers.has('PROVEEDOR'))) {
        return { error: `El archivo corresponde a ${tipo === 'ventas' ? 'Compras' : 'Ventas'}. Selecciona el tipo que figura en el Excel.` };
    }
    const productHeader = headers.has('PRODUTO') ? 'PRODUTO' : 'PRODUCTO';
    const missing = [...ALBARAN_FIELDS, counterpart, productHeader].filter(key => !headers.has(key));
    if (missing.length) {
        return { error: `Faltan columnas en el Excel de albaranes: ${missing.join(', ')}.` };
    }

    const groups = new Map();
    const lines = rows.map((row, index) => {
        const get = name => row[headers.get(name)];
        const label = text(get('ALBARAN'));
        const parts = /^([^\s-]+)-([^\s-]+)$/.exec(label);
        const key = {
            canal: text(get('CANAL')),
            serie: upper(parts?.[1]),
            numero: parts?.[2] ?? label,
            fecha: readDate(get('FECHA')),
            tercero: text(get(counterpart)),
            producto: upper(get(productHeader)),
            cantidad: readNumber(get('CANTIDAD')),
            importe: readNumber(get('IMPORTE FACTURADO')),
        };
        const line = { key, get, label, fila: row.__FILA_ERP__ ?? index + 2 };
        if (
            !key.canal || !key.numero || !key.fecha || !key.tercero || !key.producto ||
            key.cantidad === '' || key.importe === '' || (tipo === 'ventas' && !parts) ||
            (!parts && /[\s-]/.test(label))
        ) return line;

        const groupKey = JSON.stringify(key);
        if (!groups.has(groupKey)) groups.set(groupKey, { id: groups.size, key, count: 0, cursor: 0, candidates: [] });
        line.group = groups.get(groupKey);
        line.group.count += 1;
        return line;
    });

    const input = [...groups.values()];
    for (const result of await lookup(tipo, input.map(({ id, key }) => ({ id, ...key })))) {
        input[result.id]?.candidates.push(result);
    }

    const adapted = [];
    const issues = [];
    for (const { key, get, label, fila, group } of lines) {
        const candidates = group?.candidates ?? [];
        let reason = '';
        let matched;
        if (!group) {
            reason = 'Datos de albarán incompletos o inválidos';
        } else if (!candidates.length) {
            reason = 'Sin coincidencia de albarán y línea en Neon';
        } else if (
            candidates.length !== group.count ||
            candidates.some(candidate => invoiceKey(candidate) !== invoiceKey(candidates[0]))
        ) {
            reason = 'Coincidencia ambigua o número de líneas distinto en Neon';
        } else {
            matched = candidates[group.cursor];
            group.cursor += 1;
            reason = matched.estado_factura;
        }

        const invoice = matched?.serie_factura && matched?.numero_factura
            ? `${matched.serie_factura}-${matched.numero_factura}`
            : '';
        const code = readCommodity(get('CODIGO DE MERCANCIA')) || readCommodity(matched?.codintrastat);
        const erpIssue = text(get('INCIDENCIAS'));
        const notes = [];
        if (reason) notes.push(reason);
        if (!reason && mes && !matched.fecha_contable?.startsWith(`${mes}-`)) {
            notes.push('Factura fuera del mes contable seleccionado o sin fecha contable');
        }
        if (!code && key.importe !== '' && key.importe !== 0) notes.push('Código de mercancía pendiente');
        if (notes.length || erpIssue) {
            issues.push({
                Fila: fila,
                Albarán: label,
                'Fecha albarán': key.fecha,
                Producto: key.producto,
                Factura: invoice,
                'Fecha contable': matched?.fecha_contable ?? '',
                'Importe facturado': key.importe,
                'Revisión de la importación': notes.join(' / '),
                'Incidencias del ERP': erpIssue,
            });
        }
        if (reason) continue;

        const country = upper(get('ESTADO PROC./DEST.') || get('PAIS'));
        const units = readNumber(get('UNIDAD SUPLEMENTARIA'));
        const venta = tipo === 'ventas';
        adapted.push({
            FACTURA: invoice,
            CODPRODU: key.producto,
            'IMPORTE FACTURADO': venta ? key.importe.toFixed(2).replace('.', ',') : key.importe,
            ...(!venta && {
                'FACTURA ABONO': text(get('FACTURA ABONO')),
                'IMP. FAC. ABONO': readNumber(get('IMP. FAC. ABONO')),
            }),
            'PAIS DESTINO': country,
            'ESTADO MIEMBRO DE PROCEDENCIA/DESTINO (A2)': country,
            'PAIS DE ORIGEN (A2)': upper(get('PAIS DE ORIGEN')),
            'CODIGO DE LAS MERCANCÍAS ': code,
            'MASA NETA EN KG': readNumber(get('MASA NETA (KG)')),
            // El histórico de ventas recupera las unidades de la cantidad de la línea del albarán.
            'UNIDADES SUPLEMENTARIAS': venta ? units || key.cantidad : units,
            'NIF VIES': upper(get('CUENTA CONTABLE')),
            'DESCRIPCION_MERCANCIA': text(get('DESCRIPCION')),
            CODINCOTERMS: upper(get('INCOTERMS DEL ALBARAN')),
            INCOTERMS: upper(get('CONDICIONES DE ENTREGA')),
            __LINEA_ALBARAN_ERP__: intrastatAlbaranLineKey(matched.serie_albaran, matched.numero_albaran, matched.linea),
        });
    }

    return { rows: adapted, issues };
}
