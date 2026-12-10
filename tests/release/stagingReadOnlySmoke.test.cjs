'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { configFrom, smoke, read, PROTECTED, ACK } = require('../../scripts/stagingReadOnlySmoke.cjs');
const { createServer } = require('node:http');
const sample = {
  STOCK_STAGING_ACK: ACK,
  STOCK_STAGING_FRONTEND_URL: 'http://localhost:5173',
  STOCK_STAGING_API_URL: 'http://localhost:1234',
};

test('se niega a ejecutar sin una confirmación explícita de staging', () => {
  assert.throws(() => configFrom({ ...sample, STOCK_STAGING_ACK: '' }), /CONFIRMO_STAGING_AISLADO/);
});
test('rechaza credenciales URL, hosts remotos por HTTP y rutas ambiguas', () => {
  assert.throws(() => configFrom({ ...sample, STOCK_STAGING_API_URL: 'http://user:secret@localhost:1234' }), /URL no permitida/);
  assert.throws(() => configFrom({ ...sample, STOCK_STAGING_FRONTEND_URL: 'http://stock.example.test' }), /HTTPS/);
  assert.throws(() => configFrom({ ...sample, STOCK_STAGING_API_URL: 'http://localhost:1234/api/health' }), /solo la raíz/);
});
test('staging remoto necesita confirmar el hostname exacto', () => {
  const remote = { ...sample, STOCK_STAGING_FRONTEND_URL: 'https://staging.example.test', STOCK_STAGING_API_URL: 'https://staging.example.test' };
  assert.throws(() => configFrom(remote), /STOCK_STAGING_FRONTEND_URL_EXPECTED_HOST/);
  assert.equal(configFrom({ ...remote, STOCK_STAGING_EXPECTED_HOST: 'staging.example.test' }).api.hostname, 'staging.example.test');
  const separated = { ...remote, STOCK_STAGING_API_URL: 'https://api-staging.example.test',
    STOCK_STAGING_FRONTEND_URL_EXPECTED_HOST: 'staging.example.test',
    STOCK_STAGING_API_URL_EXPECTED_HOST: 'api-staging.example.test' };
  assert.equal(configFrom(separated).api.hostname, 'api-staging.example.test');
});
test('smoke de solo lectura requiere autenticación en todas las rutas operativas', async () => {
  const paths = [];
  const fakeTransport = async (url) => {
    paths.push(`${url.origin}${url.pathname}`);
    if (url.pathname === '/') return { status: 200, body: '<div id="root"></div>' };
    if (url.pathname === '/api/health') return { status: 200, body: '{"ok":true}' };
    return { status: 401, body: '{}' };
  };
  const results = await smoke(configFrom(sample), fakeTransport);
  assert.equal(results.length, PROTECTED.length + 2);
  assert.ok(results.every((r) => r.status === 'PASS'));
  assert.deepEqual(paths.slice(2).map((p) => new URL(p).pathname), PROTECTED);
});
test('detecta acceso anónimo indebido o rutas rotas, sin intentar escrituras', async () => {
  const fakeTransport = async (url) => {
    if (url.pathname === '/') return { status: 200, body: '<div id="root"></div>' };
    if (url.pathname === '/api/health') return { status: 200, body: '{"ok":true}' };
    return { status: url.pathname === '/api/clients' ? 200 : 404, body: '{}' };
  };
  const results = await smoke(configFrom(sample), fakeTransport);
  assert.equal(results.find((r) => r.name === 'no-auth:/api/clients').status, 'FAIL');
  assert.ok(results.some((r) => r.status === 'FAIL'));
});

test('realiza únicamente solicitudes GET contra un servidor simulado aislado', async () => {
  const received = [];
  const server = createServer((req, res) => {
    received.push({ method: req.method, path: req.url });
    if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end('<div id="root"></div>');
    if (req.url === '/api/health') return res.writeHead(200).end('{"ok":true}');
    res.writeHead(401).end('{"error":"login required"}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    const config = configFrom({ ...sample,
      STOCK_STAGING_FRONTEND_URL: `http://127.0.0.1:${port}`,
      STOCK_STAGING_API_URL: `http://127.0.0.1:${port}`,
    });
    const results = await smoke(config, read);
    assert.ok(results.every((r) => r.status === 'PASS'));
    assert.equal(received.length, 2 + PROTECTED.length);
    assert.ok(received.every((request) => request.method === 'GET'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
