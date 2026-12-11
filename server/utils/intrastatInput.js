import XLSX from 'xlsx-js-style';
import { readIntrastatCsv } from './intrastatCsv.js';
import { readIntrastatSheet } from './intrastatAlbaranes.js';

export function readIntrastatInput(buffer, isCsv) {
    if (isCsv) {
        return readIntrastatSheet(XLSX, XLSX.utils.aoa_to_sheet(readIntrastatCsv(buffer)));
    }

    const workbook = XLSX.read(buffer, { type: 'buffer' });
    return readIntrastatSheet(
        XLSX,
        workbook.Sheets?.[workbook.SheetNames?.[0]],
        workbook.Workbook?.WBProps?.date1904,
    );
}
