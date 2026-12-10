import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchHomeIndicators } from '../../src/services/homeIndicatorsClient.js';
import { clipboardImage } from '../../src/features/ferias/cardImages.js';
import { mergeDetectedClientFields } from '../../src/features/ferias/cardFields.js';
import { emptyFairClient } from '../../shared/feriasClientFields.js';

const paths = ['/api/clients', '/api/products', '/api/stock', '/api/pedventa/count'];
const payloads = [{ total: 0 }, { total: 12 }, [{ stockactual: '1.50' }, { stockactual: '2.25' }], { total: 4 }];
const response = (data, status = 200) => ({ status, ok: status === 200, json: async () => data });

test('dashboard preserves endpoints, headers, exact stock formula and real zeros', async () => {
    const seen = []; const controller = new AbortController();
    const result = await fetchHomeIndicators({ token: 'test', apiBase: 'https://example.invalid/', signal: controller.signal, fetchImpl: async (url, options) => {
        seen.push(new URL(url).pathname);
        assert.equal(options.headers.Authorization, 'Bearer test');
        assert.equal(options.signal, controller.signal);
        return response(payloads[seen.length - 1]);
    } });
    assert.deepEqual(seen, paths);
    assert.deepEqual(result, { values: { clients: 0, products: 12, stock: '3.75', orders: 4 }, failed: [] });
});
test('one failing indicator does not erase the others or report a false zero', async () => {
    let i = 0;
    const result = await fetchHomeIndicators({ token: 'test', fetchImpl: async () => { const index = i++; return response(payloads[index], index === 1 ? 500 : 200); } });
    assert.deepEqual(result, { values: { clients: 0, products: null, stock: '3.75', orders: 4 }, failed: ['products'] });
});
test('401 stops subsequent requests and marks unavailable indicators', async () => {
    let calls = 0;
    const result = await fetchHomeIndicators({ token: 'test', fetchImpl: async () => { calls++; return response(null, 401); } });
    assert.equal(calls, 1);
    assert.deepEqual(result.failed, ['clients', 'products', 'stock', 'orders']);
});
test('aborting a request stops later indicators even if transport returns data', async () => {
    const controller = new AbortController(); let calls = 0;
    await assert.rejects(fetchHomeIndicators({ token: 'test', signal: controller.signal, fetchImpl: async () => { calls++; controller.abort(); return response(payloads[0]); } }), { name: 'AbortError' });
    assert.equal(calls, 1);
});
test('anonymous requests are never dispatched', async () => {
    await assert.rejects(fetchHomeIndicators({ token: '', fetchImpl: () => assert.fail() }), /Authentication required/);
});
test('hook cancels requests and gates rendered data on current token and retry', () => {
    const hook = readFileSync(new URL('../../src/hooks/useHomeIndicators.js', import.meta.url), 'utf8');
    assert.match(hook, /return \(\) => controller\.abort\(\)/);
    assert.match(hook, /snapshot\?\.token === token && snapshot\.retryIndex === retryIndex/);
    assert.match(hook, /if \(!enabled \|\| !token\)/);
});
test('clipboard selects an image from items, falls back to files, rejects text', () => {
    const photo = { type: 'image/png' };
    assert.equal(clipboardImage({ items: [{ kind: 'string', type: 'text/plain' }, { kind: 'file', type: 'image/png', getAsFile: () => photo }] }), photo);
    assert.equal(clipboardImage({ files: [{ type: 'text/plain' }, photo] }), photo);
    assert.equal(clipboardImage({ files: [{ type: 'text/plain' }] }), undefined);
    assert.equal(clipboardImage(undefined), undefined);
});
test('OCR keeps manual entries and only fills recognized empty fields without mutation', () => {
    const current = { ...emptyFairClient(), company: 'Manual', phone: '  ' };
    const updated = mergeDetectedClientFields(current, { company: 'OCR', email: 'test@example.invalid', phone: '123', country: ' ', city: 12, admin: true, constructor: 'bad' });
    assert.equal(updated.company, 'Manual'); assert.equal(updated.email, 'test@example.invalid'); assert.equal(updated.phone, '123'); assert.equal(updated.country, ''); assert.equal(updated.city, ''); assert.equal(Object.hasOwn(updated, 'admin'), false); assert.equal(Object.hasOwn(updated, 'constructor'), false); assert.equal(current.email, '');
});
