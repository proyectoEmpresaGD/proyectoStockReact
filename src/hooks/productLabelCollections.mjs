const key = value => String(value ?? '').trim().normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/\s+/g, ' ').toUpperCase();

export function collectionNames(values) {
    return [...new Set(values.filter(v => typeof v === 'string' && v.trim()))]
        .sort((a,b) => a.localeCompare(b, 'es', { numeric: true }));
}

export function matchCollection(names, input) {
    const exact = names.find(name => name.trim() === input.trim());
    if (exact) return exact;
    const matches = names.filter(name => key(name) === key(input));
    return matches.length === 1 ? matches[0] : null;
}

export function collectionLabels(rows, collection) {
    const byCode = new Map();
    for (const product of rows) {
        const code = String(product?.codprodu ?? '').trim().toUpperCase();
        if (!code || byCode.has(code)
            || /QUALITY|CUTTING/i.test(product.desprodu ?? '')
            || String(product.coleccion ?? '').trim() !== collection.trim()) continue;
        byCode.set(code, product);
    }
    return [...byCode.values()].sort((a,b) =>
        String(a.desprodu ?? '').localeCompare(String(b.desprodu ?? ''), 'es', { numeric: true })
        || a.codprodu.localeCompare(b.codprodu));
}
