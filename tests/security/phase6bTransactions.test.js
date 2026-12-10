import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withTransaction } from '../../server/db/withTransaction.js';
function fixture(fail = {}) {
    const calls = [];
    const client = { async query(sql) { calls.push(sql); if (fail[sql]) throw fail[sql]; }, release(destroy) { calls.push(['release', destroy]); } };
    return { calls, client, pool: { async connect() { calls.push('connect'); return client; } } };
}
test('success commits and releases exactly once', async () => {
    const f = fixture();
    assert.equal(await withTransaction(f.pool, async c => { assert.equal(c,f.client); await c.query('work'); return 42; }),42);
    assert.deepEqual(f.calls,['connect','BEGIN','work','COMMIT',['release',undefined]]);
});
test('operation error rolls back, preserves error', async () => {
    const e = new Error('work'); const f = fixture({work:e});
    await assert.rejects(withTransaction(f.pool,c=>c.query('work')), x=>x===e);
    assert.deepEqual(f.calls,['connect','BEGIN','work','ROLLBACK',['release',undefined]]);
});
test('rollback failure discards connection and preserves original error', async () => {
    const e = new Error('work'); const f = fixture({work:e,ROLLBACK:new Error('rollback')});
    await assert.rejects(withTransaction(f.pool,c=>c.query('work')), x=>x===e);
    assert.deepEqual(f.calls,['connect','BEGIN','work','ROLLBACK',['release',true]]);
});
test('failed BEGIN discards connection without executing work', async () => {
    const e = new Error('begin'); const f = fixture({BEGIN:e});
    await assert.rejects(withTransaction(f.pool,c=>c.query('work')), x=>x===e);
    assert.deepEqual(f.calls,['connect','BEGIN',['release',true]]);
});
test('failed COMMIT never repeats work', async () => {
    const e = new Error('commit'); const f = fixture({COMMIT:e});
    await assert.rejects(withTransaction(f.pool,c=>c.query('work')), x=>x===e);
    assert.deepEqual(f.calls,['connect','BEGIN','work','COMMIT','ROLLBACK',['release',undefined]]);
});
test('note creation reads its result using the same client before commit', () => {
    const s=readFileSync(new URL('../../server/models/Postgres/notas.js',import.meta.url),'utf8').split('static async create(')[1].split('static async update(')[0];
    assert.match(s,/withTransaction\(pool, async \(client\)/); assert.match(s,/return this.getById\(\{ id: note.id, user, client \}\)/);
});
