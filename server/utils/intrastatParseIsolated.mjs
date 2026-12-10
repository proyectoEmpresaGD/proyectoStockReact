import { Worker } from 'node:worker_threads';
import { INTRASTAT_MAX_FILE_BYTES } from '../../shared/intrastatFileValidation.js';

// Isolate legacy workbook parsing from the main V8 context. Not a security sandbox.
export const INTRASTAT_ISOLATED_TIMEOUT_MS = 60_000;
export const INTRASTAT_ISOLATED_HEAP_MB = 256;

export function parseIntrastatRowsIsolated(buffer, isCsv, options = {}) {
    if (!(buffer instanceof Uint8Array) || buffer.byteLength === 0 || buffer.byteLength > INTRASTAT_MAX_FILE_BYTES) {
        return Promise.reject(new Error('El archivo Intrastat está vacío o supera el límite permitido.'));
    }
    const WorkerClass = options.WorkerClass ?? Worker;
    const workerUrl = options.workerUrl ?? new URL('./intrastatParseWorker.mjs', import.meta.url);
    const timeoutMs = options.timeoutMs ?? INTRASTAT_ISOLATED_TIMEOUT_MS;
    const heapMb = options.heapMb ?? INTRASTAT_ISOLATED_HEAP_MB;
    if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || !Number.isSafeInteger(heapMb) || heapMb < 16) {
        return Promise.reject(new TypeError('Configuración del lector Intrastat aislado inválida.'));
    }

    return new Promise((resolve, reject) => {
        let worker;
        try {
            // Worker threads use a distinct V8 isolate: changes to Object.prototype in
            // an untrusted workbook cannot modify the application's main JS context.
            worker = new WorkerClass(workerUrl, {
                workerData: { bytes: buffer, isCsv: Boolean(isCsv) },
                env: {},
                resourceLimits: { maxOldGenerationSizeMb: heapMb, maxYoungGenerationSizeMb: 32 },
            });
        } catch (error) {
            reject(error);
            return;
        }
        let finished = false;
        const finish = (error, rows) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            // Releasing the worker after a result also prevents leftover async work.
            void worker.terminate().catch(() => {});
            if (error) reject(error);
            else resolve(rows);
        };
        const timer = setTimeout(() => {
            finish(new Error('La lectura Intrastat excedió el tiempo máximo permitido.'));
        }, timeoutMs);
        worker.once('message', (message) => {
            if (message?.ok === true && typeof message.hasSheet === 'boolean' && Array.isArray(message.rows)) {
                finish(null, { hasSheet: message.hasSheet, rows: message.rows });
            } else {
                finish(new Error('No se ha podido interpretar el archivo Intrastat.'));
            }
        });
        worker.once('error', () => finish(new Error('No se ha podido interpretar el archivo Intrastat.')));
        worker.once('exit', () => {
            if (!finished) finish(new Error('El lector Intrastat terminó sin devolver datos.'));
        });
    });
}
