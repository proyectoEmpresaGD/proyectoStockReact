// Keep the existing API contracts and authorization transport. A failed
// indicator is unknown, not zero; independent indicators remain available.
export const EMPTY_HOME_INDICATORS = Object.freeze({ clients: null, products: null, stock: null, orders: null });

const indicators = [
    ['clients', '/api/clients', data => data.total || 0],
    ['products', '/api/products', data => data.total || 0],
    ['stock', '/api/stock', data => data.reduce((acc, stock) => acc + parseFloat(stock.stockactual || 0), 0).toFixed(2)],
    ['orders', '/api/pedventa/count', data => data.total ?? 0],
];

export async function fetchHomeIndicators({ token, signal, apiBase = '', fetchImpl = globalThis.fetch }) {
    if (!token) throw new Error('Authentication required');
    const values = { ...EMPTY_HOME_INDICATORS };
    const failed = [];
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const base = apiBase.replace(/\/$/, '');
    for (const [key, path, read] of indicators) {
        signal?.throwIfAborted();
        try {
            const response = await fetchImpl(`${base}${path}`, { headers, signal });
            signal?.throwIfAborted();
            if (response.status === 401) {
                // The shared auth transport has already had its opportunity to renew.
                failed.push(...indicators.slice(indicators.findIndex(item => item[0] === key)).map(item => item[0]));
                break;
            }
            if (!response.ok) throw new Error('Indicator request failed');
            const value = read(await response.json());
            signal?.throwIfAborted();
            if (value === 'NaN' || value === 'Infinity' || value === '-Infinity') throw new Error('Invalid stock total');
            values[key] = value;
        } catch (error) {
            if (signal?.aborted || error?.name === 'AbortError') throw error;
            failed.push(key);
        }
    }
    return { values, failed };
}
