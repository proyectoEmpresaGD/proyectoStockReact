import { parentPort, workerData } from 'node:worker_threads';
import XLSX from 'xlsx-js-style';
import { readIntrastatCsv } from './intrastatCsv.js';

// No DB connection, HTTP server, or application secrets are loaded into this worker.
// This module is only used with INTRASTAT_PARSER_MODE=isolated in staging.
try {
    const buffer = Buffer.from(workerData.bytes);
    const sheet = workerData.isCsv
        ? XLSX.utils.aoa_to_sheet(readIntrastatCsv(buffer))
        : (() => {
            const workbook = XLSX.read(buffer, { type: 'buffer' });
            return workbook.Sheets?.[workbook.SheetNames?.[0]];
        })();
    // Preserve the existing JSON conversion (headers, formatted strings, empty cells).
    parentPort.postMessage({
        ok: true,
        hasSheet: Boolean(sheet),
        rows: sheet ? XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false }) : [],
    });
} catch {
    // Deliberately do not expose parser internals or untrusted workbook contents.
    parentPort.postMessage({ ok: false });
}
