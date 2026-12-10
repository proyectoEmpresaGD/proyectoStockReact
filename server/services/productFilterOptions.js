// Catálogo: mantener las consultas DISTINCT originales, incluida la pareja
// (colección, marca), para no alterar duplicados, valores ni orden de filas.
// Limitar a dos lecturas concurrentes evita ocupar las 12 conexiones del pool.
const FILTER_QUERIES = [
  ['brands', 'SELECT DISTINCT codmarca FROM productos', 'codmarca'],
  ['collections', 'SELECT DISTINCT coleccion, codmarca FROM productos', 'coleccion'],
  ['fabricTypes', 'SELECT DISTINCT tipo FROM productos', 'tipo'],
  ['fabricPatterns', 'SELECT DISTINCT estilo FROM productos', 'estilo'],
  ['martindaleValues', 'SELECT DISTINCT martindale FROM productos', 'martindale'],
  ['usoValues', 'SELECT DISTINCT uso FROM productos', 'uso'],
  ['colors', 'SELECT DISTINCT colorprincipal FROM productos', 'colorprincipal'],
  ['tonalidades', 'SELECT DISTINCT tonalidad FROM productos', 'tonalidad'],
];

export async function loadProductFilterOptions(pool) {
  const options = {};
  for (let i = 0; i < FILTER_QUERIES.length; i += 2) {
    const batch = FILTER_QUERIES.slice(i, i + 2);
    const responses = await Promise.all(batch.map(([, sql]) => pool.query(sql)));
    for (let j = 0; j < batch.length; j += 1) {
      const [name, , column] = batch[j];
      options[name] = responses[j].rows.map((row) => row[column]);
    }
  }
  return options;
}
