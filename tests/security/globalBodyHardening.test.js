import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const index = readFileSync(new URL('../../server/index.js', import.meta.url), 'utf8');

// Test sin dependencias externas para mantener la regla de seguridad auditable
// incluso cuando falta instalar node_modules en el entorno de revisión.
test('JSON normal conserva ambos límites y rechaza cuerpos comprimidos', () => {
  assert.match(index, /app\.use\(json\(\{ inflate: false \}\)\);/);
  assert.match(index, /app\.use\('\/api\/ferias\/tarjeta\/leer', authMiddleware, json\(\{ limit: '2mb', inflate: false \}\)\);/);
  assert.ok(index.indexOf("app.use('/api/ferias/tarjeta/leer'") < index.indexOf('app.use(json({ inflate: false }));'));
});

test('el parser responde con códigos HTTP correctos, antes de las rutas', () => {
  const bodyParserAt = index.indexOf('app.use(json({ inflate: false }));');
  const customHandlerAt = index.indexOf("err?.type === 'encoding.unsupported'");
  const firstProtectedRouterAt = index.indexOf('app.use("/api/products"');
  assert.ok(bodyParserAt >= 0 && bodyParserAt < customHandlerAt && customHandlerAt < firstProtectedRouterAt);
  assert.match(index, /'encoding\.unsupported'[\s\S]*?status\(415\)/);
  assert.match(index, /'entity\.too\.large'[\s\S]*?status\(413\)/);
  assert.match(index, /'entity\.parse\.failed'[\s\S]*?status\(400\)/);
});
