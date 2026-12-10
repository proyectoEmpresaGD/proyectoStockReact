import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

// La clase no se conecta a Neon durante la prueba: se sustituye únicamente el pool.
function createStockModel(pool) {
  const path = new URL('../../server/models/Postgres/stock.js', import.meta.url);
  const code = readFileSync(path, 'utf8')
    .replace(/^import .*;\s*$/gm, '')
    .replace('export class StockModel', 'class StockModel');
  const context = vm.createContext({ pool, console, process: { env: {} }, FAMILY_NAME_BY_CODE: {} });
  return vm.runInContext(`${code}\nStockModel`, context);
}

test('20 llamadas simultáneas a la misma tabla consultan information_schema una sola vez', async () => {
  let calls = 0;
  const db = {
    async query(sql, params) {
      calls++;
      assert.match(sql, /FROM information_schema\.columns/);
      assert.deepEqual(Array.from(params), ['productos']);
      await new Promise((resolve) => setTimeout(resolve, 10));
      return { rows: [{ column_name: 'CODPRODU' }, { column_name: 'desprodu' }, { column_name: '' }] };
    },
  };
  const StockModel = createStockModel(db);
  const results = await Promise.all(Array.from({ length: 20 }, () => StockModel.getTableColumns('productos')));
  assert.equal(calls, 1);
  assert.deepEqual([...results[0]], ['codprodu', 'desprodu']);
  assert.ok(results.every((result) => result === results[0]));
  assert.equal(await StockModel.getTableColumns('productos'), results[0]);
  assert.equal(calls, 1);
});

test('Fallo en consulta no se cachea: siguiente llamada puede recuperarse', async () => {
  let calls = 0;
  const StockModel = createStockModel({
    async query() {
      calls++;
      if (calls === 1) throw new Error('DB temporalmente no disponible');
      return { rows: [{ column_name: 'codprodu' }] };
    },
  });
  const responses = await Promise.allSettled([
    StockModel.getTableColumns('stock'),
    StockModel.getTableColumns('stock'),
  ]);
  assert.ok(responses.every((r) => r.status === 'rejected'));
  assert.equal(calls, 1);
  const recovered = await StockModel.getTableColumns('stock');
  assert.deepEqual([...recovered], ['codprodu']);
  assert.equal(calls, 2);
});

test('Distintas tablas tienen cachés separados y conservan nombre de tabla parametrizado', async () => {
  const calls = [];
  const StockModel = createStockModel({
    async query(sql, [name]) {
      calls.push([sql, name]);
      return { rows: [{ column_name: `id_${name}` }] };
    },
  });
  const [a, b] = await Promise.all([
    StockModel.getTableColumns('productos'),
    StockModel.getTableColumns('stock'),
  ]);
  assert.deepEqual([...a], ['id_productos']);
  assert.deepEqual([...b], ['id_stock']);
  assert.equal(calls.length, 2);
});
