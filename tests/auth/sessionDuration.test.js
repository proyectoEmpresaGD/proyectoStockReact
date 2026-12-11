import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const controller = readFileSync(new URL('../../server/controllers/auth.js', import.meta.url), 'utf8');
const manager = readFileSync(new URL('../../src/Auth/sessionManager.js', import.meta.url), 'utf8');
test('login and renewal use the same finite eight-hour access and fourteen-day refresh policies', () => {
    assert.match(controller, /const ACCESS_TOKEN_TTL = '8h'/);
    assert.match(controller, /const REFRESH_TOKEN_TTL = '14d'/);
    assert.equal((controller.match(/expiresIn: ACCESS_TOKEN_TTL/g)||[]).length, 2);
    assert.equal((controller.match(/expiresIn: REFRESH_TOKEN_TTL/g)||[]).length, 2);
    assert.match(controller, /REFRESH_ROTATION_WINDOW_SECONDS = 48 \* 60 \* 60/);
    assert.match(controller, /decoded\.exp - Math\.floor\(Date\.now\(\) \/ 1000\) <= REFRESH_ROTATION_WINDOW_SECONDS/);
    assert.match(controller, /matchesRefresh\(user, decoded.sid, refreshToken\)/);
    assert.match(controller, /if \(!rotated\)/);
});
test('renewal has bounded time and an anticipatory window', () => {
    assert.match(manager, /RENEW_BEFORE_MS = 15 \* 60 \* 1000/);
    assert.match(manager, /REFRESH_TIMEOUT_MS = 25000/);
    assert.match(manager, /setTimeout\(\(\) => abort.abort\(\), REFRESH_TIMEOUT_MS\)/);
});
