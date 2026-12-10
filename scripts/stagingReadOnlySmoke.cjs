#!/usr/bin/env node
'use strict';
// Smoke de solo lectura. NO inicia sesión, NO modifica datos y NO se ejecuta
// automáticamente desde `npm run release:check`.
const { URL } = require('node:url');
const { request } = require('node:http');
const { request: requestTls } = require('node:https');

const ACK = 'CONFIRMO_STAGING_AISLADO';
const PROTECTED = [
  // Siempre GET sin cookies/token: cada endpoint debe rechazar anonimato.
  '/api/stock', '/api/stocklotes', '/api/catalogos', '/api/clients',
  '/api/reservas', '/api/sga/order-locks', '/api/sga/audit', '/api/sga/cdi/status',
  '/api/intrastat', '/api/analytics/dashboard', '/api/analytics/reports/download',
  '/api/commercial-reports/preview', '/api/ferias', '/api/agenda/overview',
  '/api/visits/calendario', '/api/notas', '/api/vacaciones', '/api/jornada/meta',
];

function configFrom(env) {
  if (env.STOCK_STAGING_ACK !== ACK) {
    throw new Error('Falta STOCK_STAGING_ACK=CONFIRMO_STAGING_AISLADO. Nunca apuntar a producción.');
  }
  const pick = (name) => {
    if (!env[name]) throw new Error(`Falta ${name}`);
    const url = new URL(env[name]);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error(`${name}: URL no permitida; sin credenciales, consulta ni fragmentos.`);
    }
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (!isLocal && url.protocol !== 'https:') throw new Error(`${name}: staging remoto debe usar HTTPS.`);
    const expectedHost = env[`${name}_EXPECTED_HOST`] || env.STOCK_STAGING_EXPECTED_HOST;
    if (!isLocal && expectedHost !== url.hostname) {
      throw new Error(`${name}: confirma ${name}_EXPECTED_HOST=${url.hostname}.`);
    }
    if (url.pathname !== '/') throw new Error(`${name}: proporciona solo la raíz del host, sin rutas.`);
    return url;
  };
  return { frontend: pick('STOCK_STAGING_FRONTEND_URL'), api: pick('STOCK_STAGING_API_URL') };
}

// Node http/https sin cookies y sin dependencias. Cuerpo limitado a 64 KiB.
function read(url, { timeoutMs = 8000 } = {}) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === 'https:' ? requestTls : request;
    const req = transport(url, { method: 'GET', timeout: timeoutMs, headers: { 'accept': 'application/json, text/html, */*', 'cache-control': 'no-store' } }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        data += chunk;
        if (data.length > 64 * 1024) req.destroy(new Error('Respuesta supera 64 KiB'));
      });
      res.on('end', () => resolve({ status: res.statusCode, body: data, contentType: res.headers['content-type'] || '' }));
    });
    req.on('timeout', () => req.destroy(new Error(`Tiempo agotado (${timeoutMs} ms)`)));
    req.on('error', reject);
    req.end();
  });
}

async function smoke(config, transport = read) {
  const results = [];
  async function check(name, origin, pathname, accept) {
    const endpoint = new URL(pathname, origin);
    try {
      const response = await transport(endpoint);
      const ok = accept(response);
      results.push({ name, status: ok ? 'PASS' : 'FAIL', httpStatus: response.status });
    } catch (error) {
      results.push({ name, status: 'FAIL', error: error.message });
    }
  }
  await check('frontend-html', config.frontend, '/', (res) => res.status === 200 && /<div[^>]*id=["']root["']/.test(res.body));
  await check('api-health', config.api, '/api/health', (res) => {
    if (res.status !== 200) return false;
    try { return JSON.parse(res.body).ok === true; } catch { return false; }
  });
  for (const endpoint of PROTECTED) {
    await check(`no-auth:${endpoint}`, config.api, endpoint, (res) => res.status === 401 || res.status === 403);
  }
  return results;
}

async function main(env = process.env) {
  let config;
  try { config = configFrom(env); }
  catch (e) { console.error(`BLOQUEADO: ${e.message}`); return 2; }
  const results = await smoke(config);
  // Registrar cada GET evaluado; la matriz de integración comprueba esta evidencia.
  const fs = require('node:fs');
  const path = require('node:path');
  const { snapshot } = require('./phase29SourceSnapshot.cjs');
  const { makeEvidence } = require('./phase31SmokeEvidence.cjs');
  const evidence = makeEvidence(results, snapshot().digest);
  const location = path.resolve(__dirname, '../reports/phase28/staging-anonimo.json');
  fs.mkdirSync(path.dirname(location), { recursive: true });
  fs.writeFileSync(location, JSON.stringify(evidence, null, 2) + '\n');
  for (const item of results) console.log(`${item.status} ${item.name} (${item.httpStatus ?? item.error})`);
  console.log(`Resultado: ${results.filter((r) => r.status === 'PASS').length}/${results.length} comprobaciones de SOLO LECTURA.`);
  console.log('Esto no equivale a pruebas de inicio de sesión, permisos por rol ni operaciones E2E.');
  console.log('Evidencia sin cuerpos ni datos de sesión: reports/phase28/staging-anonimo.json');
  return evidence.outcome === 'PASS' ? 0 : 1;
}
if (require.main === module) main().then((code) => { process.exitCode = code; });
module.exports = { configFrom, smoke, read, PROTECTED, ACK };
