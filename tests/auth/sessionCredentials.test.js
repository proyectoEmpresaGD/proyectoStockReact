import test from 'node:test';
import assert from 'node:assert/strict';
import { sessionRecord, newSessionId, matchesRefresh, isCurrentSession } from '../../server/services/sessionCredentials.js';
import { createLoginRateLimit } from '../../server/middlewares/loginRateLimit.js';

test('session record stores no bearer credential, binds refresh and access to sid', () => {
    const sid = newSessionId();
    const other = newSessionId();
    assert.notEqual(sid, other);
    const user = { active_session: true, refresh_token: sessionRecord(sid, 'secret-refresh') };
    assert.equal(user.refresh_token.length, 100);
    assert.ok(!user.refresh_token.includes('secret-refresh'));
    assert.ok(matchesRefresh(user, sid, 'secret-refresh'));
    assert.ok(!matchesRefresh(user, sid, 'wrong'));
    assert.ok(!matchesRefresh(user, other, 'secret-refresh'));
    assert.ok(!isCurrentSession({ ...user, active_session: false }, sid));
    assert.ok(!isCurrentSession({ ...user, refresh_token: 'legacy' }, sid));
    user.refresh_token = sessionRecord(sid, 'rotated');
    assert.ok(isCurrentSession(user, sid));
    assert.ok(!matchesRefresh(user, sid, 'secret-refresh'));
    assert.ok(matchesRefresh(user, sid, 'rotated'));
});
function call(limit, ip, username, forwarded = 'fake') {
    const res = { code: 200, headers: {}, status(c) { this.code = c; return this; }, json() {}, setHeader(k,v) { this.headers[k] = v; } };
    limit({ ip, body: {username}, headers: {'x-forwarded-for': forwarded} }, res, () => {});
    return res;
}
test('rate limit per pair and IP, ignores spoofed forwarding, resets after window', () => {
    let t = 0;
    const limit = createLoginRateLimit({now: () => t, windowMs: 1000, ipLimit: 3, pairLimit: 2});
    assert.equal(call(limit,'A','User').code,200);
    assert.equal(call(limit,'A','user').code,200);
    assert.equal(call(limit,'A',' USER ','changed').code,429);
    assert.equal(call(limit,'A','different').code,200);
    assert.equal(call(limit,'A','third').code,429);
    assert.equal(call(limit,'B','user').code,200);
    t=1000;
    assert.equal(call(limit,'A','user').code,200);
});
test('rate limit has a hard capacity and returns Retry-After', () => {
    const limit = createLoginRateLimit({maxKeys:2});
    assert.equal(call(limit,'A','one').code,200);
    const res = call(limit,'B','two');
    assert.equal(res.code,429);
    assert.ok(Number(res.headers['Retry-After']) > 0);
});
