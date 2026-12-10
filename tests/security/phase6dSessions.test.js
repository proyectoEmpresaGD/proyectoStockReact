import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validSessionClaims } from '../../server/services/sessionClaims.js';
import { sessionRecord } from '../../server/services/sessionCredentials.js';
import { createAuthMiddleware } from '../../server/middlewares/authMiddlewareCore.js';
const sid = 'a'.repeat(32);
const claims = { id: 1, sid, exp: 2000000000 };
test('legacy and explicit access claims remain compatible, refresh tokens cannot be access tokens', () => {
    assert.ok(validSessionClaims(claims, 'access'));
    assert.ok(validSessionClaims({...claims, kind:'access'}, 'access'));
    assert.ok(validSessionClaims({...claims, id:'1', kind:'refresh'}, 'refresh'));
    assert.ok(!validSessionClaims({...claims, kind:'refresh'}, 'access'));
    assert.ok(!validSessionClaims(claims, 'refresh'));
    assert.ok(!validSessionClaims({...claims, kind:'unknown'}, 'access'));
});
test('invalid identities, session identifiers and expiration claims are rejected', () => {
    for (const id of [null, 0, -1, 1.5, {}, [], 'x', '1e2', Number.MAX_SAFE_INTEGER+1]) assert.equal(validSessionClaims({...claims,id},'access'),false);
    for (const exp of [undefined, null, '2000000000', Infinity, 0, 1.5]) assert.equal(validSessionClaims({...claims,exp},'access'),false);
    for (const invalid of [null, [], 'x', {...claims,sid:'invalid'}]) assert.equal(validSessionClaims(invalid,'access'),false);
});
test('authenticated context retains database permissions but never contains stored credentials', async () => {
    const user = {id:1, role:'comercial', route_access:{'/stock':true}, codrepres:['A'], active_session:true, password:'fake-hash', refresh_token:sessionRecord(sid,'fake-token')};
    const req = {headers:{authorization:'Bearer fake'}};
    let next=0;
    await createAuthMiddleware({verifyToken:()=>({...claims,role:'admin'}),findUser:async()=>user})(req,{},()=>next++);
    assert.equal(next,1);
    assert.equal(req.user.role,'comercial');
    assert.deepEqual(req.user.route_access,user.route_access);
    assert.deepEqual(req.user.codrepres,user.codrepres);
    assert.equal(req.sessionId,sid);
    assert.ok(!Object.hasOwn(req.user,'password'));
    assert.ok(!Object.hasOwn(req.user,'refresh_token'));
    assert.ok(Object.hasOwn(user,'refresh_token'));
});
test('both actual JWT entry points verify HS256 and enforce the corresponding claims', () => {
    const middleware=readFileSync(new URL('../../server/middlewares/authMiddleware.js',import.meta.url),'utf8');
    const controller=readFileSync(new URL('../../server/controllers/auth.js',import.meta.url),'utf8');
    assert.match(middleware,/jwt\.verify\(token, process\.env\.JWT_SECRET, \{ algorithms: \['HS256'\] \}\)/);
    assert.match(middleware,/validSessionClaims\(claims, 'access'\)/);
    assert.match(controller,/jwt\.verify\(refreshToken, process\.env\.JWT_REFRESH_SECRET, \{ algorithms: \['HS256'\] \}\)/);
    assert.match(controller,/validSessionClaims\(decoded, 'refresh'\)/);
    assert.equal((controller.match(/kind: 'access'/g)||[]).length,2);
});
