// A successful HTTP status alone does not guarantee a downloadable report.
export async function assertReportFile(blob, format) {
  const bytes = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
  const valid = format === 'pdf'
    ? bytes.length === 5 && String.fromCharCode(...bytes) === '%PDF-'
    : (format === 'xlsx' || format === 'excel') && bytes.length >= 4
      && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4;
  if (!valid) throw new Error('El servidor no ha devuelto un archivo de informe válido. Vuelve a intentarlo.');
}
