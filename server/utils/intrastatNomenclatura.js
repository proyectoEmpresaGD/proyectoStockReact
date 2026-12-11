import nc2026 from '../data/intrastat/nc-2026.json' with { type: 'json' };

const catalogos = new Map([
    [String(nc2026.anio), new Map(Object.entries(nc2026.descripciones))],
]);

export function descripcionNcPorPeriodo(codigo, periodo) {
    const anio = /^(\d{4})-(?:0[1-9]|1[0-2])$/.exec(String(periodo ?? '').trim())?.[1];
    const clave = String(codigo ?? '').replace(/\s/g, '');
    if (!/^\d{8}$/.test(clave)) return '';

    return catalogos.get(anio)?.get(clave) ?? '';
}
