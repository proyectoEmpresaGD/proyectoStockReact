import { parentPort, workerData } from 'node:worker_threads';
import { readIntrastatInput } from './intrastatInput.js';

try {
    const result = readIntrastatInput(Buffer.from(workerData.bytes), workerData.isCsv);
    parentPort.postMessage({ ok: true, ...result });
} catch {
    // Deliberately do not expose parser internals or untrusted workbook contents.
    parentPort.postMessage({ ok: false });
}
