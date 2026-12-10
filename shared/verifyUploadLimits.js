export const VERIFY_MAX_FILES = 10;
export const VERIFY_MAX_FILE_BYTES = 8 * 1024 * 1024;
export const VERIFY_MAX_TOTAL_BYTES = 30 * 1024 * 1024;
export const VERIFY_MAX_BODY_BYTES = VERIFY_MAX_TOTAL_BYTES + 512 * 1024;
export const VERIFY_LIMIT_MESSAGE = 'Máximo 10 PDFs, 8 MB por archivo y 30 MB en total. Divide los archivos en varios lotes.';
export function verifyUploadSelectionError(files) {
    if (!Array.isArray(files) || !files.length) return 'Selecciona al menos un PDF.';
    if (files.length > VERIFY_MAX_FILES || files.some(f => f.size > VERIFY_MAX_FILE_BYTES) || files.reduce((sum, f) => sum + f.size, 0) > VERIFY_MAX_TOTAL_BYTES) return VERIFY_LIMIT_MESSAGE;
    if (files.some(f => !f.size || !/\.pdf$/i.test(f.name) || (f.type && f.type !== 'application/pdf'))) return 'Selecciona archivos PDF válidos y no vacíos.';
    return '';
}
