import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { securityHeaders, preventAuthCaching } from '../../server/middlewares/securityHeaders.js';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
function execute(middleware) {
  const headers = {};
  let nextCalls = 0;
  middleware({}, { setHeader: (name, value) => { headers[name] = value; } }, () => { nextCalls++; });
  assert.equal(nextCalls, 1);
  return headers;
}
test('cabeceras básicas no cambian la política de caché general ni bloquean CORS', () => {
  assert.deepEqual(execute(securityHeaders), {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
  });
  const source = read('server/index.js');
  assert.ok(source.indexOf('app.use(securityHeaders);') >= 0);
  assert.ok(source.indexOf('app.use(securityHeaders);') < source.indexOf('app.use(corsHandler);'));
});
test('login, refresh y demás rutas auth impiden guardar respuestas en caché', () => {
  assert.deepEqual(execute(preventAuthCaching), { 'Cache-Control': 'no-store' });
  const source = read('server/routes/auth.js');
  assert.ok(source.indexOf('authRouter.use(preventAuthCaching);') >= 0);
  assert.ok(source.indexOf('authRouter.use(preventAuthCaching);') < source.indexOf("authRouter.post('/login'"));
});
test('Vercel frontend preserva no-store en HTML y manifiesto de versión', () => {
  const { headers } = JSON.parse(read('vercel.json'));
  const global = headers.find(x => x.source === '/(.*)').headers;
  assert.ok(global.some(x => x.key === 'X-Content-Type-Options' && x.value === 'nosniff'));
  assert.ok(global.some(x => x.key === 'Referrer-Policy' && x.value === 'strict-origin-when-cross-origin'));
  for (const path of ['/', '/index.html', '/app-version.json']) {
    assert.ok(headers.find(x => x.source === path).headers.some(x => x.key === 'Cache-Control' && x.value === 'no-store, max-age=0'));
  }
});
test('plantillas no contienen valores sensibles y los permisos piloto están desactivados', () => {
  const allowed = new Map([['CDI_READ_ENABLED','false'],['CDI_TEST_WRITES_ENABLED','false'],['CDI_PILOT_WRITES_ENABLED','false'],['CDI_PILOT_PRODUCTION_CONFIRMED','false'],['FERIAS_EMAIL_TEST_MODE','true']]);
  for (const file of ['.env.example', 'server/.env.example']) {
    const entries = read(file).split(/\r?\n/).filter(line => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line));
    const keys = new Set();
    for (const line of entries) {
      const [key, ...rest] = line.split('=');
      assert.ok(!keys.has(key)); keys.add(key);
      assert.equal(rest.join('='), allowed.get(key) ?? '', key);
    }
  }
});

test('la protección del índice Git reconoce secretos y permite plantillas', async () => {
  const { isSensitivePath } = (await import('../../scripts/checkSensitiveTrackedFiles.cjs')).default;
  for (const file of ['.env', 'server/.env', 'server/.env.production', 'Server/Clientes.json', 'server/Productos.json', 'certs/secret.PFX', 'backup.zip', 'server/copia.zip']) assert.equal(isSensitivePath(file), true, file);
  for (const file of ['.env.example', 'server/.env.example', 'server/cdi-test.env.example', 'package-lock.json', 'src/pages/FeriasPage.jsx']) assert.equal(isSensitivePath(file), false, file);
});
