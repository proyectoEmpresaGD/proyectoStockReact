import { parentPort, workerData } from 'node:worker_threads';
const mode = Buffer.from(workerData.bytes).toString('utf8');
if (mode === 'wait') {
    setInterval(() => {}, 1000);
} else if (mode === 'crash') {
    throw new Error('simulated unreadable workbook');
} else if (mode === 'wrong-shape') {
    parentPort.postMessage({ ok: true, rows: {} });
} else if (mode === 'no-sheet') {
    parentPort.postMessage({ ok: true, hasSheet: false, rows: [] });
} else {
    Object.prototype._untrustedWorkbookMarker = 'only inside the worker';
    parentPort.postMessage({ ok: true, hasSheet: true, rows: [{ CODIGO: mode, FORMATO: workerData.isCsv ? 'csv' : 'excel' }] });
}
