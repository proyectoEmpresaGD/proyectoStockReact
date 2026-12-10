import { VERIFY_MAX_FILES, VERIFY_MAX_FILE_BYTES, VERIFY_MAX_TOTAL_BYTES, VERIFY_MAX_BODY_BYTES, VERIFY_LIMIT_MESSAGE } from '../../shared/verifyUploadLimits.js';

export class VerifyUploadError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}
const invalid = () => new VerifyUploadError(400, 'La solicitud debe contener archivos PDF válidos.');
const oversized = () => new VerifyUploadError(413, VERIFY_LIMIT_MESSAGE);
export function parseVerifyMultipart(req, createParser) {
    return new Promise((resolve, reject) => {
        if (Number(req.headers['content-length']) > VERIFY_MAX_BODY_BYTES) { req.resume(); reject(oversized()); return; }
        let parser;
        try {
            parser = createParser({ headers: req.headers, limits: { files: VERIFY_MAX_FILES, fileSize: VERIFY_MAX_FILE_BYTES + 1, fields: 32, fieldSize: 4096, parts: 43, headerPairs: 100 } });
        } catch { req.resume(); reject(invalid()); return; }
        const files = [];
        let bodyBytes = 0, fileBytes = 0, done = false;
        const fail = (error) => {
            if (done) return;
            done = true;
            req.unpipe(parser);
            req.removeListener('data', countBody);
            // No destruir el parser dentro de sus propios callbacks internos.
            queueMicrotask(() => parser.destroy());
            req.resume();
            reject(error);
        };
        function countBody(chunk) { bodyBytes += chunk.length; if (bodyBytes > VERIFY_MAX_BODY_BYTES) fail(oversized()); }
        req.on('data', countBody);
        req.once('aborted', () => fail(invalid()));
        req.once('error', () => fail(invalid()));
        parser.on('error', () => fail(invalid()));
        for (const event of ['filesLimit', 'fieldsLimit', 'partsLimit']) parser.on(event, () => fail(oversized()));
        parser.on('field', (_name, _value, info) => { if (info?.valueTruncated || info?.nameTruncated) fail(oversized()); });
        parser.on('file', (name, file, info) => {
            file.on('error', () => fail(invalid()));
            const { filename, mimeType } = info || {};
            if (done || name !== 'files' || !/\.pdf$/i.test(filename || '') || !['application/pdf', 'application/octet-stream'].includes(mimeType)) { file.resume(); fail(invalid()); return; }
            const chunks = [];
            let size = 0;
            file.on('limit', () => fail(oversized()));
            file.on('data', chunk => {
                if (done) return;
                size += chunk.length; fileBytes += chunk.length;
                if (size > VERIFY_MAX_FILE_BYTES || fileBytes > VERIFY_MAX_TOTAL_BYTES) { fail(oversized()); return; }
                chunks.push(chunk);
            });
            file.on('end', () => {
                if (done) return;
                const buffer = Buffer.concat(chunks);
                if (!buffer.subarray(0, 1024).includes(Buffer.from('%PDF-'))) { fail(invalid()); return; }
                files.push({ filename, mimeType, buffer });
            });
        });
        parser.on('finish', () => {
            if (done) return;
            if (!files.length) { fail(invalid()); return; }
            done = true;
            req.removeListener('data', countBody);
            resolve({ files });
        });
        req.pipe(parser);
    });
}
