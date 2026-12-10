import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { loadProductFilterOptions } from '../../server/services/productFilterOptions.js';

const names = ['brands', 'collections', 'fabricTypes', 'fabricPatterns', 'martindaleValues', 'usoValues', 'colors', 'tonalidades'];
const columns = ['codmarca', 'coleccion', 'tipo', 'estilo', 'martindale', 'uso', 'colorprincipal', 'tonalidad'];
const sqls = [
  'SELECT DISTINCT codmarca FROM productos',
  'SELECT DISTINCT coleccion, codmarca FROM productos',
  'SELECT DISTINCT tipo FROM productos',
  'SELECT DISTINCT estilo FROM productos',
  'SELECT DISTINCT martindale FROM productos',
  'SELECT DISTINCT uso FROM productos',
  'SELECT DISTINCT colorprincipal FROM productos',
  'SELECT DISTINCT tonalidad FROM productos',
];

const responses = sqls.map((sql, i) => ({
  sql,
  rows: i === 1
    ? [{ coleccion: 'Colección A', codmarca: 'ARE' }, { coleccion: 'Colección A', codmarca: 'BAS' }]
    : [{ [columns[i]]: `Valor ${i}` }, { [columns[i]]: null }],
}));

function fakeDb({ delay = 0, failure } = {}) {
  const calls = [];
  let inFlight = 0;
  let peak = 0;
  return {
    calls,
    get peak() { return peak; },
    async query(sql) {
      const i = sqls.indexOf(sql);
      assert.notEqual(i, -1, `SQL desconocida: ${sql}`);
      calls.push(sql);
      inFlight++;
      peak = Math.max(peak, inFlight);
      try {
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        if (failure === i) throw new Error('Fallo de consulta simulado');
        return { rows: responses[i].rows.map((r) => ({ ...r })) };
      } finally {
        inFlight--;
      }
    },
  };
}

async function legacySequential(db) {
  const result = {};
  for (let i = 0; i < sqls.length; i++) {
    const { rows } = await db.query(sqls[i]);
    result[names[i]] = rows.map((r) => r[columns[i]]);
  }
  return result;
}

test('Los ocho filtros conservan SQL, campos, valores nulos y colecciones por marca', async () => {
  const legacy = fakeDb();
  const optimized = fakeDb();
  const expected = await legacySequential(legacy);
  const received = await loadProductFilterOptions(optimized);
  assert.deepEqual(received, expected);
  assert.deepEqual(optimized.calls, sqls);
  assert.deepEqual(received.collections, ['Colección A', 'Colección A']);
});

test('El catálogo solo usa dos consultas paralelas', async () => {
  const db = fakeDb({ delay: 8 });
  await loadProductFilterOptions(db);
  assert.equal(db.peak, 2);
  assert.equal(db.calls.length, 8);
});

test('Un fallo en consulta no entrega filtros parciales', async () => {
  const db = fakeDb({ failure: 4 });
  await assert.rejects(loadProductFilterOptions(db), /Fallo de consulta simulado/);
});

// Se prueba el cuerpo real del controlador con modelo sustituido; no accede a BD.
function getProductController(model) {
  const filename = new URL('../../server/controllers/productos.js', import.meta.url);
  const source = readFileSync(filename, 'utf8')
    .replace(/^import \{ ProductModel \} from .*;\s*/m, '')
    .replace('export class ProductController', 'class ProductController');
  const ctx = vm.createContext({ ProductModel: model, console });
  return vm.runInContext(`${source}\nProductController`, ctx);
}

test('El controlador conserva paginación, filtros y JSON con listado y total paralelos', async () => {
  let active = 0;
  let peak = 0;
  const args = [];
  async function operation(method, filters) {
    args.push({ method, ...filters });
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 8));
    active--;
    return method === 'getAll' ? [{ codprodu: 'ARE001' }] : 41;
  }
  const ProductController = getProductController({
    getAll: (filters) => operation('getAll', filters),
    getProductCount: (filters) => operation('getProductCount', filters),
  });
  const res = { json(payload) { this.payload = payload; }, status(s) { this.code = s; return this; } };
  await new ProductController().getAll({ query: { CodFamil: '01', CodSubFamil: '02', page: '3', limit: '10' } }, res);
  assert.equal(peak, 2);
  assert.equal(res.code, undefined);
  assert.equal(JSON.stringify(res.payload), JSON.stringify({ products: [{ codprodu: 'ARE001' }], total: 41 }));
  assert.equal(args.length, 2);
  assert.ok(args.some((a) => a.method === 'getAll' && a.offset === 20 && a.limit === 10 && a.CodFamil === '01' && a.CodSubFamil === '02'));
  assert.ok(args.some((a) => a.method === 'getProductCount' && a.CodFamil === '01' && a.CodSubFamil === '02'));
});

test('Error en conteo conserva HTTP 500 y cuerpo de error', async () => {
  const ProductController = getProductController({
    getAll: async () => [{ codprodu: 'ARE001' }],
    getProductCount: async () => { throw new Error('Conteo interrumpido'); },
  });
  const res = { json(payload) { this.payload = payload; }, status(s) { this.code = s; return this; } };
  await new ProductController().getAll({ query: {} }, res);
  assert.equal(res.code, 500);
  assert.equal(res.payload.error, 'Conteo interrumpido');
});
