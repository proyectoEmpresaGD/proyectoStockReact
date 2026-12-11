import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

// Pruebas aisladas del flujo original vigente de Compras. Sin BD ni Excel real.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const controllerText = await readFile(path.join(root, 'server/controllers/intrastat.js'), 'utf8');
const modelText = await readFile(path.join(root, 'server/models/Postgres/intrastat.js'), 'utf8');
const domainText = await readFile(path.join(root, 'server/utils/intrastatDomain.js'), 'utf8');
const domain = await import('data:text/javascript;base64,' + Buffer.from(domainText).toString('base64'));
const modelRangoStart = modelText.indexOf('    static getRangoMesIntrastat(');
const modelRangoEnd = modelText.indexOf('    static async getFacturasVentaFueraDeMes(', modelRangoStart);
const range = vm.runInNewContext(`(class Rango { ${modelText.slice(modelRangoStart, modelRangoEnd)} })`);

function execute({
    faltantes = [], input = [{ FACTURA: 'A-999', 'IMPORTE FACTURADO': '8' }],
    fuera = [], ivaNoPermitido = [], mesIntrastat = '2026-10',
} = {}) {
    const calls = [];
    const IntrastatModel = {
        getRangoMesIntrastat: range.getRangoMesIntrastat.bind(range),
        async getFacturasCompraFueraDeMes() { return fuera; },
        async getLineasComprasIntrastatFaltantesPorMes(args) { calls.push(args); return faltantes; },
        async getFacturasCompraConIvaNoPermitidoByList({ facturasList }) {
            return ivaNoPermitido.filter(rechazada => facturasList.some(factura =>
                factura.nfaccompra === rechazada.nfaccompra &&
                factura.codserfaccompra === rechazada.codserfaccompra
            ));
        },
        async getFacturasCompraByList() { return {}; },
        async getProveedoresByFacturas() { return {}; },
        async getKmByProveedores() { return {}; },
        async getLineasAlbaranCompraPorFactura() { return {}; },
        async getImportesExtraByFacturaCompra() { return {}; },
        async getIncotermsCompraByFacturaList() { return {}; },
        async getFacturasCompraConIvaIncorrectoByList() { return []; },
        async getDescripcionByCodproduList() { return {}; },
        async getPortesByFacturaCompra() { return 0; },
        async getPortes75ByFacturaCompra() { return 0; },
        async getComprasByFacturaCompra() { return 0; },
        async getTotalFacturaCompra() { return 0; },
    };
    const XLSX = {
        utils: { json_to_sheet(rows) { calls.push({ rows }); return { '!ref': 'A1:B2' }; }, book_new() { return {}; }, book_append_sheet() {} },
        write() { return Buffer.from('PK_FAKE_EXCEL'); },
    };
    const classDefinition = controllerText.slice(controllerText.indexOf('export class IntrastatController'))
        .replace(/^export class /, 'class ');
    const Controller = vm.runInNewContext(`(function () { ${classDefinition}; return IntrastatController; })()`, {
        XLSX, IntrastatModel, ...domain,
        console: { error() {}, warn() {}, log() {} }, Buffer, Date,
    });
    const instance = new Controller();
    instance.applyComprasSheetStyle = () => {};
    instance.formatComprasOutputRows = rows => rows;
    instance.sanitizeRowsForExcel = rows => rows;
    instance.sortRowsByFactura = rows => rows;
    instance.getComprasOutputHeaders = () => ['FACTURA', 'IMPORTE FACTURADO'];
    let result;
    let statusCode = 200;
    const res = { json(value) { result = value; return this; }, status(status) { statusCode = status; return this; } };
    return instance.generarCompras({ body: { mesIntrastat } }, res, input)
        .then(() => ({ result, statusCode, calls }));
}

test('recupera las líneas de compra ausentes respetando el filtrado de facturas fuera de mes', async () => {
    const { result, statusCode, calls } = await execute({
        fuera: [{ codserfaccompra: 'A', nfaccompra: '999', fecha_factura: '2026-09-20' }],
        faltantes: [{ codserfaccompra: 'A', nfaccompra: '321', importe_facturado: '150', codprodu: 'P001', codpais_proveedor: 'FR', codiva: '04' }],
    });
    assert.equal(statusCode, 200, JSON.stringify(result));
    assert.ok(result.fileBase64);
    assert.deepEqual(Array.from(calls.find(c => c.facturasExistentes)?.facturasExistentes || []), []);
    const rows = calls.find(c => c.rows)?.rows;
    assert.ok(rows.some(row => row.FACTURA === 'A-321'));
    assert.ok(rows.every(row => row.FACTURA !== 'A-999'));
});

test('excluye las facturas con IVA no permitido sin incluirlas en el Excel', async () => {
    const { result, statusCode, calls } = await execute({
        input: [{ FACTURA: 'A-555', 'IMPORTE FACTURADO': 100 }],
        faltantes: [
            { codserfaccompra: 'A', nfaccompra: '555', importe_facturado: 100, codiva: '04' },
            { codserfaccompra: 'A', nfaccompra: '556', importe_facturado: 50, codiva: '04' },
        ],
        ivaNoPermitido: [
            { codserfaccompra: 'A', nfaccompra: '555', codigos_iva: '21' },
            { codserfaccompra: 'A', nfaccompra: '556', codigos_iva: 'Sin IVA' },
        ],
    });
    assert.equal(statusCode, 200, JSON.stringify(result));
    assert.equal(calls.find(c => c.rows)?.rows?.length, 0);
    assert.deepEqual(Array.from(result.facturasIvaIncorrecto, factura => factura.nfaccompra), ['555', '556']);
    assert.deepEqual(Array.from(result.facturasIvaIncorrecto, factura => factura.codigos_iva), ['21', 'Sin IVA']);
});

test('con factura permitida y sin mes conserva las filas originales', async () => {
    const { result, statusCode, calls } = await execute({
        mesIntrastat: '', input: [{ FACTURA: 'A-123', 'IMPORTE FACTURADO': 20 }],
    });
    assert.equal(statusCode, 200, JSON.stringify(result));
    assert.deepEqual(calls.filter(c => c.facturasExistentes), []);
    assert.ok(calls.find(c => c.rows)?.rows?.some(row => row.FACTURA === 'A-123'));
});
