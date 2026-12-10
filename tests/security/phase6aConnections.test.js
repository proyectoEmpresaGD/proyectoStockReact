import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createSqlPoolCache } from '../../server/db/sqlPoolCache.js';
class FakePool extends EventEmitter {
    connected = false;
    closed = 0;
    async connect() { this.connected = true; return this; }
    async close() { this.closed++; this.connected = false; }
}
test('comparte conexión concurrente y separa bases', async () => {
    const acquire = createSqlPoolCache(); let created = 0;
    const factory = () => { created++; return new FakePool(); };
    const [a,b,c] = await Promise.all([acquire('a',factory),acquire('a',factory),acquire('b',factory)]);
    assert.equal(a,b); assert.notEqual(a,c); assert.equal(created,2);
});
test('fallo inicial libera caché y cierra pool sin ocultar error', async () => {
    const acquire = createSqlPoolCache(); const bad = new FakePool(); const error = Error('fallo simulado');
    bad.connect = async () => { throw error; }; bad.close = async () => { bad.closed++; throw Error('close'); };
    await assert.rejects(acquire('a',()=>bad), e=>e===error);
    assert.equal(bad.closed,1); assert.equal((await acquire('a',()=>new FakePool())).connected,true);
});
test('evento error no termina proceso ni cierra pool activo', async () => {
    let warnings=0; const acquire=createSqlPoolCache({onPoolError:()=>warnings++});
    const pool=await acquire('a',()=>new FakePool()); pool.emit('error',Error('simulado'));
    assert.equal(warnings,1); assert.equal(pool.closed,0); assert.equal(await acquire('a',()=>assert.fail()),pool);
});
test('pool desconectado no se entrega y siguiente adquisición recupera', async () => {
    const acquire=createSqlPoolCache(); const pool=await acquire('a',()=>new FakePool()); pool.connected=false;
    await assert.rejects(acquire('a',()=>assert.fail()),/desconectado/);
    assert.notEqual(await acquire('a',()=>new FakePool()),pool);
});
