import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseIntrastatRowsIsolated, INTRASTAT_ISOLATED_TIMEOUT_MS } from '../../server/utils/intrastatParseIsolated.mjs';
import { INTRASTAT_MAX_FILE_BYTES } from '../../shared/intrastatFileValidation.js';

const workerUrl = new URL('../fixtures/intrastatWorkerFixture.mjs', import.meta.url);
const run = (text, options = {}) => parseIntrastatRowsIsolated(Buffer.from(text), options.isCsv ?? false, { workerUrl, ...options });

test('Un proceso aislado entrega las filas y conserva el indicador CSV', async () => {
    assert.deepEqual(await run('MAR-001', { isCsv: true }), { hasSheet: true, rows: [{ CODIGO: 'MAR-001', FORMATO: 'csv' }] });
    assert.deepEqual(await run('MAR-002'), { hasSheet: true, rows: [{ CODIGO: 'MAR-002', FORMATO: 'excel' }] });
});

test('Los cambios de prototipos dentro del parser no salen a la aplicación', async () => {
    await run('MAR-003');
    assert.equal(Object.prototype._untrustedWorkbookMarker, undefined);
});

test('Sin hojas conserva un resultado distinto al de un archivo vacío', async () => {
    assert.deepEqual(await run('no-sheet'), { hasSheet: false, rows: [] });
});

test('Un worker colgado se interrumpe al exceder el tiempo máximo', async () => {
    await assert.rejects(run('wait', { timeoutMs: 160 }), /tiempo máximo/);
    assert.equal(INTRASTAT_ISOLATED_TIMEOUT_MS, 60_000);
});

test('Un worker defectuoso no permite consumir datos no validados', async () => {
    await assert.rejects(run('crash'), /No se ha podido interpretar/);
    await assert.rejects(run('wrong-shape'), /No se ha podido interpretar/);
});

test('El lector comprueba límites antes de iniciar un worker', async () => {
    await assert.rejects(parseIntrastatRowsIsolated(Buffer.alloc(0), false, { workerUrl }), /vacío/);
    await assert.rejects(parseIntrastatRowsIsolated(Buffer.alloc(INTRASTAT_MAX_FILE_BYTES + 1), false, { workerUrl }), /límite/);
    await assert.rejects(run('x', { timeoutMs: 0 }), /Configuración/);
});

test('El controlador usa el lector compartido directamente por defecto y permite aislarlo', () => {
    const controller = readFileSync(new URL('../../server/controllers/intrastat.js', import.meta.url), 'utf8');
    const worker = readFileSync(new URL('../../server/utils/intrastatParseWorker.mjs', import.meta.url), 'utf8');
    assert.match(controller, /process\.env\.INTRASTAT_PARSER_MODE === 'isolated'\s*\? await parseIntrastatRowsIsolated\(req\.file\.buffer, isCsv\)\s*: readIntrastatInput\(req\.file\.buffer, isCsv\)/);
    assert.match(worker, /readIntrastatInput\(Buffer\.from\(workerData\.bytes\), workerData\.isCsv\)/);
});
