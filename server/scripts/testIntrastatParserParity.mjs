// Run only in an isolated environment AFTER `npm --prefix server ci`.
// Generates synthetic Excel/CSV examples; never reads customer files or DB data.
import assert from 'node:assert/strict';
import XLSX from 'xlsx-js-style';
import { parseIntrastatRowsIsolated } from '../utils/intrastatParseIsolated.mjs';
import { readIntrastatCsv } from '../utils/intrastatCsv.js';

const rows = [
    ['NUMERO FACTURA', 'PAIS', 'IMPORTE', 'DESCRIPCION'],
    ['AB-001/26', 'FR', 1243.5, 'Téjido lino'],
    ['AB-002/26', 'PT', 0, ''],
    ['A-003/26', 'DE', -33.25, 'Abono'],
];

function parseDirect(buffer, isCsv) {
    const sheet = isCsv
        ? XLSX.utils.aoa_to_sheet(readIntrastatCsv(buffer))
        : (() => {
            const book = XLSX.read(buffer, { type: 'buffer' });
            return book.Sheets?.[book.SheetNames?.[0]];
        })();
    return sheet ? XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false }) : [];
}

async function check(name, buffer, isCsv) {
    const direct = parseDirect(buffer, isCsv);
    const isolated = await parseIntrastatRowsIsolated(buffer, isCsv);
    assert.equal(isolated.hasSheet, true, `${name}: falta hoja`);
    assert.deepEqual(isolated.rows, direct, `${name}: los valores y formatos difieren`);
    console.log(`PASS ${name}: ${direct.length} filas equivalentes`);
}

async function main() {
    for (const bookType of ['xlsx', 'xlsm', 'xls']) {
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), 'Intrastat');
        const buffer = XLSX.write(workbook, { bookType, type: 'buffer' });
        await check(bookType, buffer, false);
    }
    const csv = Buffer.from('NUMERO FACTURA;PAIS;IMPORTE;DESCRIPCION\nAB-001/26;FR;1243,50;Téjido lino\nAB-002/26;PT;0;\n', 'utf8');
    await check('csv', csv, true);
    console.log('PASS paridad local de los cuatro formatos (sin archivos empresariales).');
}
main().catch((err) => { console.error('FAIL paridad Intrastat:', err.message); process.exitCode = 1; });
