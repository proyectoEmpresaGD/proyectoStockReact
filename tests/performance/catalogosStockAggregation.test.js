import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOGOS_ALMACEN_FILTER,
  CATALOGOS_QUERY,
  CATALOGOS_EXPORT_QUERY,
} from '../../server/models/Postgres/catalogos.js';

// Los filtros de catálogo se usan también en Excel. Ambos caminos deben aplicar
// la misma fórmula y deben conservar los valores NULL para almacén central vacío.
for (const [name, sql] of [
  ['consulta paginada', CATALOGOS_QUERY],
  ['exportación Excel', CATALOGOS_EXPORT_QUERY],
]) {
  test(`${name}: agrega stock una sola vez por producto`, () => {
    assert.equal((sql.match(/\bFROM stock s\b/g) || []).length, 1);
    assert.doesNotMatch(sql, /\bpendiente_fabricacion\b|\bFROM stock sf\b/);
    assert.equal((sql.match(/\bLEFT JOIN resumen_stock\b/g) || []).length, 1);
  });

  test(`${name}: conserva la separación almacén central / fabricación global`, () => {
    const centralFilter = `FILTER (WHERE ${CATALOGOS_ALMACEN_FILTER})`;
    assert.equal(sql.split(centralFilter).length - 1, 4);
    assert.match(sql, /SUM\(COALESCE\(s\.canpenfabri, 0\)\)::numeric AS canpenfabri/);
    assert.match(sql, /COUNT\(\*\)::integer AS registros_fabricacion/);
    assert.match(sql, /COALESCE\(s\.registros_stock, 0\) > 0 AS stock_registrado/);
    assert.match(sql, /COALESCE\(s\.registros_fabricacion, 0\) > 0 AS fabricacion_registrada/);
    assert.doesNotMatch(sql, /COALESCE\(s\.stockactual, 0\)\s*\+/);
  });
}
