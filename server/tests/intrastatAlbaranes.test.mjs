import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import XLSX from 'xlsx-js-style';
import { adaptIntrastatAlbaranes, intrastatAlbaranLineKey } from '../utils/intrastatAlbaranes.js';
import { readIntrastatInput } from '../utils/intrastatInput.js';
import { parseIntrastatRowsIsolated } from '../utils/intrastatParseIsolated.mjs';
import { validateIntrastatFile } from '../../shared/intrastatFileValidation.js';
import * as domain from '../utils/intrastatDomain.js';
import { descripcionNcPorPeriodo } from '../utils/intrastatNomenclatura.js';

const controllerSource = await readFile(new URL('../controllers/intrastat.js', import.meta.url), 'utf8');
const classSource = controllerSource.slice(controllerSource.indexOf('export class ')).replace(/^export /, '');

function newExport(tipo, lines) {
    const headers = [
        'Canal', 'Albarán', 'Fecha', tipo === 'ventas' ? 'Cliente' : 'Proveedor',
        'Produto', 'Cantidad', 'Importe Facturado', 'Estado Proc./Dest.',
        'Código de Mercancía', 'Masa neta (kg)', 'Unidad Suplementaria',
        'Cuenta Contable', 'Condiciones de Entrega', 'Modalidad transporte', 'Incidencias',
    ];
    const sheet = XLSX.utils.aoa_to_sheet([headers, ...lines.map(line => [
        '00', line.reference, new Date('2026-11-03T00:00:00Z'), 'TER-1', 'PROD01', 1.234,
        line.amount, 'FR', line.code ?? '', 2.343, 0, 'FR0001000', 'DAP', 3, line.issue ?? '',
    ])]);
    sheet.F2.z = '0.00';
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'Datos');
    return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' });
}

function candidate(reference, overrides = {}) {
    return {
        id: reference.id,
        serie_factura: 'A',
        numero_factura: '000301',
        fecha_contable: '2026-11-04',
        estado_factura: '',
        serie_albaran: reference.serie,
        numero_albaran: reference.numero,
        linea: '1',
        codintrastat: '49111010',
        ...overrides,
    };
}

async function generate(file, tipo, database, name = 'albaranes.xlsx') {
    const Controller = vm.runInNewContext(`(${classSource})`, {
        ...domain, XLSX, IntrastatModel: database, validateIntrastatFile,
        readIntrastatInput, adaptIntrastatAlbaranes, intrastatAlbaranLineKey,
        getPortesProductCodes: () => ['PORTES84'],
        descripcionNcPorPeriodo,
        process: { env: {} }, console,
    });
    let status = 200;
    let payload;
    const res = {
        status(code) { status = code; return this; },
        json(data) { payload = data; return this; },
    };
    await new Controller().generarVentas({
        file: { originalname: name, buffer: file, size: file.length },
        body: { tipo, mesIntrastat: '2026-11' },
    }, res);
    assert.equal(status, 200, JSON.stringify(payload));
    const book = XLSX.read(Buffer.from(payload.fileBase64, 'base64'), { type: 'buffer' });
    return { book, payload, rows: XLSX.utils.sheet_to_json(book.Sheets.Intrastat) };
}

test('Ventas XLSX conserva duplicados reales, evita recuperar la misma línea dos veces y calcula los portes', async () => {
    const file = newExport('ventas', [
        { reference: 'E-00042', amount: 10 },
        { reference: 'E-00042', amount: 10 },
    ]);
    const direct = readIntrastatInput(file, false);
    assert.deepEqual(await parseIntrastatRowsIsolated(file, false), structuredClone(direct));
    const { rows, book, payload } = await generate(file, 'ventas', {
        async getLineasPorAlbaranesIntrastat(tipo, input) {
            assert.equal(tipo, 'ventas');
            assert.equal(input.length, 1);
            assert.equal(input[0].numero, '00042');
            assert.equal(input[0].canal, '00');
            assert.equal(input[0].fecha, '2026-11-03');
            assert.equal(input[0].cantidad, 1.234);
            return [candidate(input[0]), candidate(input[0], { linea: '2' })];
        },
        async getFacturasVentaFueraDeMes() { return []; },
        async getFacturasVentaConIvaNoPermitidoByList() { return []; },
        async getLineasVentasIntrastatFaltantesPorMes({ facturasExistentes }) {
            assert.equal(facturasExistentes.join(), 'A-000301');
            return [];
        },
        async getLineasVentasIntrastatFaltantesPorFacturaList() {
            return [{
                codserfacventa: 'A', nfacventa: '000301', codseralbventa: 'E',
                nalbventa: '00042', linea: '2', codprodu: 'PROD01', importe_facturado: 10,
            }];
        },
        async getIncotermsByFacturaList() {
            return { 'A-000301': { codintrastat: 'CPT', modoTransporte: 'TERRESTRE' } };
        },
        async getKilometrosVentaByFacturaList() { return {}; },
        async getCodigosProductoPorFactura() { assert.fail('El Excel identificado aporta el SKU de cada línea'); },
        async getDescripcionByCodproduList(codes) {
            assert.equal(codes.join(), 'PROD01,PROD01');
            return { PROD01: 'Artículos' };
        },
        async getPortesByFactura() { return 1; },
        async getTotalFactura() { return 21; },
        async getFacturasConIvaIncorrectoByList() { return []; },
    });
    assert.deepEqual(book.SheetNames, ['Intrastat']);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].FACTURA, 'A-000301');
    assert.equal(rows[0]['CODIGO DE LAS MERCANCÍAS '], '49111010');
    assert.match(rows[0].DESCRIPCION_MERCANCIA, /Catálogos comerciales/);
    assert.equal(rows[0]['IMPORTE FACTURA'], 10.5);
    assert.equal(rows[0]['MASA NETA EN KG'], 2.343);
    assert.equal(rows[0]['UNIDADES SUPLEMENTARIAS'], 1.234);
    assert.equal(rows[0]['CONDICIONES DE ENTREGA'], 'CPT');
    assert.equal(rows[0]['MODALIDAD DE TRANSPORTE (N1)'], 'TERRESTRE');
    assert.equal(payload.errores.length, 0);
});

test('Ventas genera el mismo libro al recuperar facturas, otros albaranes y abonos con el flujo histórico', async () => {
    const file = newExport('ventas', [
        { reference: 'E-00042', amount: 10 },
        { reference: 'E-00043', amount: 30 },
    ]);
    const database = {
        async getLineasPorAlbaranesIntrastat(_, input) {
            return [candidate(input[0]), candidate(input[1], { numero_factura: '000304' })];
        },
        async getFacturasVentaFueraDeMes() { return []; },
        async getFacturasVentaConIvaNoPermitidoByList({ facturasList }) {
            return facturasList.filter(factura => ['000304', '000305'].includes(factura.nfacventa))
                .map(factura => ({ ...factura, codigos_iva: '21' }));
        },
        async getLineasVentasIntrastatFaltantesPorMes({ facturasExistentes }) {
            assert.equal(facturasExistentes.join(), 'A-000301');
            return [{
                codserfacventa: 'CC', nfacventa: '000077', codprodu: 'PROD03',
                importe_facturado: -8, unidades_suplementarias: -2, masa_neta: -1,
                codpais_cliente: 'FR', codintrastat: '49111010',
            }, {
                codserfacventa: 'A', nfacventa: '000304', importe_facturado: 30,
            }, {
                codserfacventa: 'A', nfacventa: '000305', importe_facturado: 15,
            }, {
                codserfacventa: 'CC', nfacventa: '000077', codprodu: 'PORTES84', importe_facturado: -1,
            }];
        },
        async getLineasVentasIntrastatFaltantesPorFacturaList({ facturasExistentes }) {
            assert.equal(facturasExistentes.join(), 'A-000301');
            return [{
                codserfacventa: 'A', nfacventa: '000301', codseralbventa: 'E',
                nalbventa: '00041', linea: '1', codprodu: 'PROD02',
                importe_facturado: 5, unidades_suplementarias: 2, masa_neta: 1,
                codpais_cliente: 'FR', codintrastat: '49111010',
            }, {
                codserfacventa: 'A', nfacventa: '000301', codseralbventa: 'E',
                nalbventa: '00041', linea: '2', codprodu: 'PORTES84', importe_facturado: 1,
            }];
        },
        async getIncotermsByFacturaList() {
            return { 'A-000301': { codintrastat: 'CPT', modoTransporte: 'TERRESTRE' } };
        },
        async getKilometrosVentaByFacturaList() {
            return { 'A-000301': { kmsedehastacliente: 830, kmfronteraalcliente: 150 } };
        },
        async getCodigosProductoPorFactura() { return { 'A-000301': ['PROD01', 'PROD02'] }; },
        async getDescripcionByCodproduList() { return { PROD01: 'Artículo 1', PROD02: 'Artículo 2' }; },
        async getPortesByFactura({ codserfacventa }) { return codserfacventa === 'A' ? 1 : -1; },
        async getTotalFactura({ codserfacventa }) { return codserfacventa === 'A' ? 16 : -9; },
        async getFacturasConIvaIncorrectoByList() { return []; },
    };
    const csv = Buffer.from(
        'FACTURA;IMPORTE FACTURADO;ESTADO MIEMBRO DE PROCEDENCIA/DESTINO (A2);CODIGO DE LAS MERCANCÍAS ;MASA NETA EN KG;UNIDADES SUPLEMENTARIAS;NIF VIES;PAIS DE ORIGEN (A2)\n' +
        'A-000301;10,00;FR;49111010;2,343;1,234;FR0001000;\n' +
        'A-000304;30,00;FR;49111010;2,343;1,234;FR0001000;\n',
    );

    const { rows, book, payload } = await generate(file, 'ventas', database);
    const historical = await generate(csv, 'ventas', database, 'historico.csv');

    assert.deepEqual(book.SheetNames, ['Intrastat']);
    assert.equal(payload.fileBase64, historical.payload.fileBase64);
    assert.equal(payload.errores.length, 0);
    assert.equal(rows.length, 3);
    assert.deepEqual(Array.from(payload.facturasIvaIncorrecto, factura => factura.nfacventa), ['000304', '000305']);
    assert.ok(payload.facturasIvaIncorrecto.every(factura => factura.codigos_iva === '21'));
    const restoredLine = rows.find(row => row.AGREGADA_POR_FACTURA_MES?.includes('ALBARAN FUERA DEL MES'));
    assert.equal(restoredLine['IMPORTE FACTURA'], 5.5);
    assert.equal(restoredLine.KM_FRONTERA, 150);
    const refund = rows.find(row => row.FACTURA === 'CC-000077');
    assert.match(refund.AGREGADA_POR_FACTURA_MES, /FACTURA DEL MES/);
    assert.equal(refund['FACTURA ABONO'], -9);
    assert.equal(refund['IMPORTE FACTURADO'], -8);
    assert.equal(refund.PORTES, -1);
});

test('el total de un abono de Ventas admite la serie en minúsculas', async () => {
    const source = await readFile(new URL('../models/Postgres/intrastat.js', import.meta.url), 'utf8');
    const model = source.slice(source.indexOf('export class ')).replace(/^export /, '');
    const pool = {
        async query(sql, params) {
            assert.match(sql, /UPPER\(TRIM\(codserfacventa\)\) = \$1/);
            assert.deepEqual(Array.from(params), ['EE', '000077']);
            return { rows: [{ impbase: '-9' }] };
        },
    };
    const Model = vm.runInNewContext(`(${model})`, { pool });
    assert.equal(await Model.getTotalFactura({ codserfacventa: 'ee', nfacventa: '000077' }), -9);
});

test('Compras genera el mismo Excel con la entrada nueva y la histórica del mismo mes', async () => {
    const file = newExport('compras', [
        { reference: '0012', amount: 20, code: '5309 19 00', issue: '029-Unidad suplementaria' },
        { reference: '0014', amount: 10 },
        { reference: '0015', amount: -5 },
    ]);
    const database = {
        async getLineasPorAlbaranesIntrastat(tipo, input) {
            assert.equal(tipo, 'compras');
            return [
                candidate(input[0]),
                candidate(input[1], { numero_factura: '000302', fecha_contable: '2026-10-30' }),
                candidate(input[2], {
                    serie_factura: null, numero_factura: null, fecha_contable: null,
                    estado_factura: 'Albarán sin factura vinculada en la línea',
                }),
            ];
        },
        async getFacturasCompraFueraDeMes() { return [{ codserfaccompra: 'A', nfaccompra: '000302' }]; },
        async getFacturasCompraConIvaNoPermitidoByList() { return []; },
        async getLineasComprasIntrastatFaltantesPorMes({ facturasExistentes }) {
            assert.equal(facturasExistentes.join(), 'A-000301');
            return [];
        },
        async getFacturasCompraByList() { return { 'A-000301': { codpais: 'DE' } }; },
        async getProveedoresByFacturas() { return {}; },
        async getKmByProveedores() { return {}; },
        async getLineasAlbaranCompraPorFactura() {
            return { 'A-000301': [{
                codseralbcompra: '  ', nalbcompra: '0012', linea: '1', codprodu: 'PROD01',
                importeFacturado: 20, pesoMedio: 0.6, masaNeta: 3, unidadesSuplementarias: 1.23,
                codintrastat: '49111010',
            }] };
        },
        async getImportesExtraByFacturaCompra() { return {}; },
        async getIncotermsCompraByFacturaList() { return {}; },
        async getFacturasCompraConIvaIncorrectoByList() { return []; },
        async getDescripcionByCodproduList() { return {}; },
        async getPortesByFacturaCompra() { return 2; },
        async getPortes75ByFacturaCompra() { return 0; },
        async getComprasByFacturaCompra() { return 0; },
        async getTotalFacturaCompra() { return 22; },
        getModoTransporte() { return 'TERRESTRE'; },
    };
    const { rows, book, payload } = await generate(file, 'compras', database);
    const csv = Buffer.from('FACTURA;IMPORTE FACTURADO;CODPRODU\nA-000301;20;PROD01\nA-000302;10;PROD01\n');
    const historical = await generate(csv, 'compras', database, 'historico.csv');

    assert.deepEqual(book.SheetNames, ['Intrastat']);
    assert.equal(payload.fileBase64, historical.payload.fileBase64);
    assert.deepEqual(structuredClone(payload.errores), structuredClone(historical.payload.errores));
    assert.deepEqual(structuredClone(payload.facturasIvaIncorrecto), structuredClone(historical.payload.facturasIvaIncorrecto));
    assert.equal(rows.length, 1);
    assert.equal(rows[0]['IMPORTE FACTURA'], 22);
    assert.equal(rows[0]['MASA NETA EN KG'], 3);
    assert.equal(rows[0]['UNIDADES SUPLEMENTARIAS'], 1.23);
    assert.match(rows[0].DESCRIPCION_MERCANCIA, /Catálogos comerciales/);
    const issues = payload.incidenciasAlbaranes;
    assert.equal(issues.length, 3);
    assert.match(issues[1]['Revisión de la importación'], /fuera del mes/);
    assert.equal(issues[2]['Importe facturado'], -5);
    assert.match(issues[2]['Revisión de la importación'], /sin factura/);
});

test('Compras repone el abono confirmado sin descontar dos veces ni alterar los campos del CSV', async () => {
    const file = newExport('compras', [
        { reference: '0012', amount: -12 }, { reference: '0013', amount: -8 },
        { reference: '0014', amount: -3 }, { reference: '0015', amount: -5 },
    ]);
    const database = {
        async getLineasPorAlbaranesIntrastat(_, input) {
            return [
                candidate(input[0], { serie_factura: 'cc', numero_factura: '000301' }),
                candidate(input[1], { serie_factura: 'cc', numero_factura: '000301' }),
                candidate(input[2], { numero_factura: '000302' }),
                candidate(input[3], {
                    serie_factura: null, numero_factura: null,
                    fecha_contable: null, estado_factura: 'Albarán sin factura vinculada en la línea',
                }),
            ];
        },
        async getFacturasCompraFueraDeMes() { return []; },
        async getFacturasCompraConIvaNoPermitidoByList() { return []; },
        async getLineasComprasIntrastatFaltantesPorMes() { return []; },
        async getFacturasCompraByList() {
            return {
                'CC-000301': { impbase: '-22', abonacodserfaccompra: 'A', abonanfaccompra: '000100' },
                'A-000302': { impbase: '-3' },
            };
        },
        async getProveedoresByFacturas() { return {}; },
        async getKmByProveedores() { return {}; },
        async getLineasAlbaranCompraPorFactura() {
            const line = importeFacturado => ({ codprodu: 'PROD01', importeFacturado, codintrastat: '49111010' });
            return { 'CC-000301': [line(-12), line(-8)], 'A-000302': [line(-3)] };
        },
        async getImportesExtraByFacturaCompra() { return {}; },
        async getIncotermsCompraByFacturaList() { return {}; },
        async getFacturasCompraConIvaIncorrectoByList() { return []; },
        async getDescripcionByCodproduList() { return {}; },
        async getPortesByFacturaCompra({ codserfaccompra }) { return codserfaccompra === 'CC' ? -2 : 0; },
        async getPortes75ByFacturaCompra() { return 0; },
        async getComprasByFacturaCompra() { return 0; },
        async getTotalFacturaCompra({ codserfaccompra }) { return codserfaccompra === 'CC' ? -22 : -3; },
    };
    const { rows, payload } = await generate(file, 'compras', database);
    const refund = rows.filter(row => row.FACTURA === 'cc-000301');
    assert.equal(refund.length, 2);
    for (const row of refund) assert.equal(row['FACTURA ABONO'], 'cc-000301');
    assert.deepEqual(refund.map(row => row['IMP. FAC. ABONO']).sort((a, b) => a - b), [-13, -9]);
    assert.equal(refund.reduce((sum, row) => sum + row['IMPORTE FACTURA'], 0), -22);
    assert.equal(rows.find(row => row.FACTURA === 'A-000302')['FACTURA ABONO'] ?? '', '');
    assert.equal(payload.errores.length, 0);
    assert.ok(payload.incidenciasAlbaranes.some(issue => issue.Albarán === '0015' && issue['Importe facturado'] === -5));

    const csv = Buffer.from(
        'FACTURA;IMPORTE FACTURADO;CODPRODU;FACTURA ABONO;IMP. FAC. ABONO\n' +
        'cc-000301;-12;PROD01;cc-000301;-13\n' +
        'cc-000301;-8;PROD01;cc-000301;-9\n' +
        'A-000302;-3;PROD01;;\n',
    );
    const legacy = await generate(csv, 'compras', database, 'historico.csv');
    assert.equal(payload.fileBase64, legacy.payload.fileBase64);

    const recovered = await generate(file, 'compras', {
        ...database,
        async getLineasComprasIntrastatFaltantesPorMes() {
            return [{
                codserfaccompra: 'gg', nfaccompra: '000700', codprodu: 'PROD01',
                importe_facturado: -3, codintrastat: '49111010', codiva: '04',
            }];
        },
        async getFacturasCompraByList() {
            return {
                ...await database.getFacturasCompraByList(),
                'GG-000700': { impbase: -3, serierectifica: 'G', nfacrectifica: '000600' },
            };
        },
        async getLineasAlbaranCompraPorFactura() {
            return {
                ...await database.getLineasAlbaranCompraPorFactura(),
                'GG-000700': [{ codprodu: 'PROD01', importeFacturado: -3, codintrastat: '49111010' }],
            };
        },
    });
    const recoveredRefund = recovered.rows.find(row => row.FACTURA === 'gg-000700');
    assert.equal(recoveredRefund['FACTURA ABONO'], 'gg-000700');
    assert.equal(recoveredRefund['IMP. FAC. ABONO'], -3);
    assert.match(recoveredRefund.AGREGADA_POR_FACTURA_MES, /FACTURA DEL MES/);
});

test('distingue Ventas y Compras, evita imputar duplicados sin respaldo y deja pasar el formato con FACTURA', async () => {
    const file = newExport('ventas', [
        { reference: 'E-00042', amount: 10 },
        { reference: 'E-00042', amount: 10 },
    ]);
    const { rows } = readIntrastatInput(file, false);
    const wrongType = await adaptIntrastatAlbaranes(rows, 'compras', '', () => assert.fail('Consulta inesperada'));
    assert.match(wrongType.error, /corresponde a Ventas/);
    const ambiguous = await adaptIntrastatAlbaranes(rows, 'ventas', '', async (_, input) => [candidate(input[0])]);
    assert.deepEqual(ambiguous.rows, []);
    assert.equal(ambiguous.issues.length, 2);
    assert.match(ambiguous.issues[0]['Revisión de la importación'], /ambigua/);
    const csv = readIntrastatInput(Buffer.from('FACTURA;IMPORTE FACTURADO\nA-000301;10,20'), true);
    assert.equal(await adaptIntrastatAlbaranes(csv.rows, 'ventas', '', () => assert.fail('Consulta inesperada')), null);
    assert.equal(csv.rows[0]['IMPORTE FACTURADO'], '10,20');
});

test('la nomenclatura respeta la edición y conserva los ceros iniciales', () => {
    assert.match(descripcionNcPorPeriodo('0101 21 00', '2026-11'), /Reproductores de raza pura/);
    assert.match(descripcionNcPorPeriodo('54077300', '2026-01'), /filamentos sintéticos/);
    assert.equal(descripcionNcPorPeriodo('0101210000', '2026-11'), '');
    assert.equal(descripcionNcPorPeriodo('54077300', '2027-01'), '');
    assert.equal(descripcionNcPorPeriodo('54077300', '2026-13'), '');
    assert.equal(descripcionNcPorPeriodo('54077300', ''), '');
});
