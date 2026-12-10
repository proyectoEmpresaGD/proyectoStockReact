import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

// El paquete conserva de manera explícita la reversión de la lógica original
// de Compras. Estas pruebas verifican el contrato ACTUAL sin reinstaurar la
// lógica distinta de IVA 04/16/diagnóstico de la propuesta revertida.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const modelSource = await readFile(path.join(root, 'server/models/Postgres/intrastat.js'), 'utf8');
const controllerSource = await readFile(path.join(root, 'server/controllers/intrastat.js'), 'utf8');
const utilsSource = await readFile(path.join(root, 'server/utils/intrastatComprasDiagnostico.js'), 'utf8');
const { motivoExclusionCompra, diagnosticoCompra } = await import('data:text/javascript;base64,' + Buffer.from(utilsSource).toString('base64'));

function methodBody(source, begin, next) {
    const start = source.indexOf(begin);
    const end = source.indexOf(next, start + begin.length);
    assert.ok(start >= 0 && end > start, `Debe existir ${begin}`);
    return source.slice(start, end);
}
function createModel(queryResult = []) {
    const calls = [];
    const pool = { async query(sql, params) {
        calls.push({ sql, params });
        return { rows: queryResult };
    } };
    const source = [
        methodBody(modelSource, '    static getRangoMesIntrastat(', '    static async getFacturasVentaFueraDeMes('),
        methodBody(modelSource, '    static async getFacturasCompraFueraDeMes(', '    static async getFacturasCompraByList('),
        methodBody(modelSource, '    static async getLineasComprasIntrastatFaltantesPorMes(', '    static async getFacturasCompraConIvaIncorrectoByList('),
    ].join('\n');
    const Klass = vm.runInNewContext(`(class IntraTest { ${source} })`, { pool, Date, String, Number });
    return { Klass, calls };
}

test('la recuperación de Compras filtra por fecconta y mantiene IVA 04', async () => {
    const { Klass, calls } = createModel([{ codserfaccompra: 'C', nfaccompra: '120' }]);
    const rows = await Klass.getLineasComprasIntrastatFaltantesPorMes({
        mesIntrastat: '2026-10',
        facturasExistentes: ['C-019'],
    });
    assert.equal(rows.length, 1);
    assert.deepEqual(Array.from(calls[0].params.slice(0, 2)), ['2026-10-01', '2026-11-01']);
    assert.deepEqual(Array.from(calls[0].params[2]), ['C-019']);
    assert.match(calls[0].sql, /f\.fecconta >= \$1/);
    assert.match(calls[0].sql, /f\.fecconta < \$2/);
    assert.match(calls[0].sql, /l\.codiva[\s\S]*\) = '04'/);
    assert.doesNotMatch(calls[0].sql, /a\.fecha\s*[<>]/);
});

test('mes malformado o inexistente: no se lanza una consulta con fechas imposibles', async () => {
    const { Klass, calls } = createModel();
    for (const mesIntrastat of ['', '2026-13', '2026-00', '2026-1', 'n/a']) {
        assert.equal((await Klass.getLineasComprasIntrastatFaltantesPorMes({ mesIntrastat })).length, 0);
    }
    assert.equal(calls.length, 0);
});

test('la recuperación histórica admite facturas no presentes en Excel cuando se selecciona mes', async () => {
    const { Klass, calls } = createModel([{ codserfaccompra: 'C', nfaccompra: '120' }]);
    const result = await Klass.getLineasComprasIntrastatFaltantesPorMes({
        mesIntrastat: '2026-10', facturasExistentes: [],
    });
    assert.equal(result.length, 1);
    assert.equal(calls[0].params.length, 2);
    assert.doesNotMatch(calls[0].sql, /<> ALL\(\$3::text\[\]\)/);
});

test('el filtro de facturas de Compras conserva las fechas contables del mes', async () => {
    const { Klass, calls } = createModel([{ codserfaccompra: 'C', nfaccompra: '120' }]);
    const rows = await Klass.getFacturasCompraFueraDeMes({
        mesIntrastat: '2026-10', facturasList: [{ codserfaccompra: ' C ', nfaccompra: '120' }],
    });
    assert.equal(rows.length, 1);
    assert.match(calls[0].sql, /FROM faccompra/);
    assert.match(calls[0].sql, /fecconta IS NULL/);
    assert.match(calls[0].sql, /fecconta < \$2::date/);
    assert.match(calls[0].sql, /fecconta >= \$3::date/);
    assert.deepEqual(Array.from(calls[0].params[0]), ['C-120']);
    assert.deepEqual(Array.from(calls[0].params.slice(1)), ['2026-10-01', '2026-11-01']);
});

test('sin referencias o rango válido no se consulta el filtro de fechas', async () => {
    const { Klass, calls } = createModel();
    assert.deepEqual(Array.from(await Klass.getFacturasCompraFueraDeMes({ mesIntrastat: '2026-10' })), []);
    assert.deepEqual(Array.from(await Klass.getFacturasCompraFueraDeMes({
        mesIntrastat: '2026-13', facturasList: [{ codserfaccompra: 'A', nfaccompra: '1' }],
    })), []);
    assert.equal(calls.length, 0);
});

test('las líneas válidas con IVA 16 no se marcan incorrectas en el diagnóstico auxiliar', () => {
    assert.equal(motivoExclusionCompra({ albaranes: 1, lineas: 2, lineas_aptas: 2, codigos_iva: '16' }), '');
});

test('el diagnóstico auxiliar explica exclusiones con IVA o albaranes incorrectos', () => {
    assert.match(motivoExclusionCompra({ albaranes: 0 }), /albaranes/i);
    assert.match(motivoExclusionCompra({ albaranes: 1, lineas: 0 }), /líneas/i);
    assert.match(motivoExclusionCompra({ albaranes: 1, lineas: 2, lineas_iva_no_permitido: 1, codigos_iva: '21' }), /21/);
});

test('el diagnóstico auxiliar distingue líneas auxiliares, importe cero y producto sin referencia', () => {
    assert.match(motivoExclusionCompra({ albaranes: 1, lineas: 2, lineas_sin_importe: 2 }), /cero/);
    assert.match(motivoExclusionCompra({ albaranes: 1, lineas: 1, lineas_auxiliares: 1 }), /auxiliares/);
    assert.match(motivoExclusionCompra({ albaranes: 1, lineas: 1, lineas_sin_producto: 1 }), /referencia/);
});

test('el diagnóstico auxiliar conserva referencia y fecha contable', () => {
    const result = diagnosticoCompra({ codserfaccompra: ' C ', nfaccompra: ' 003 ', fecha_contable: '2026-10-06', codprove: 'P2' }, 'IVA ajeno');
    assert.equal(result.factura, 'C-003');
    assert.equal(result.fechaContable, '2026-10-06');
});

test('el controlador mantiene el flujo histórico sin aplicar la lógica revertida', () => {
    assert.match(controllerSource, /tipo ===\s*'compras'/);
    assert.match(controllerSource, /\.generarCompras\(/);
    assert.match(controllerSource, /getFacturasCompraConIvaNoPermitidoByList\(/);
    assert.match(controllerSource, /getLineasComprasIntrastatFaltantesPorMes\(/);
    assert.match(controllerSource, /codigosPermitidos:\s*\[\s*'04',\s*'16'/);
    assert.doesNotMatch(controllerSource, /getResumenComprasPorFechaContable\(/);
});
