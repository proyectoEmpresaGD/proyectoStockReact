#!/usr/bin/env node
'use strict';
// Audita imports relativos de hojas CSS antes de generar un paquete o arrancar Vite.
// No requiere dependencias externas ni modifica archivos.
const fs = require('node:fs');
const path = require('node:path');

const SOURCE_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.css']);
function walk(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) {
      // src/tests y src/src son copias/fixtures no importadas por Vite.
      if (['tests', 'src'].includes(entry.name)) return [];
      return walk(path.join(directory, entry.name));
    }
    const file = path.join(directory, entry.name);
    return entry.isFile() && SOURCE_EXTENSIONS.has(path.extname(file)) ? [file] : [];
  });
}
function checkStyleImports(root) {
  const sourceRoot = path.join(root, 'src');
  if (!fs.existsSync(sourceRoot)) return [`No existe el directorio src: ${sourceRoot}`];
  const missing = [];
  for (const file of walk(sourceRoot)) {
    const code = fs.readFileSync(file, 'utf8');
    const isCss = file.endsWith('.css');
    const pattern = isCss
      ? /@import\s+(?:url\(\s*)?['"](\.{1,2}\/[^'"\r\n]+?\.css)['"]/g
      : /\bimport\s+(?:[^'"\r\n]*?\s+from\s+)?['"](\.{1,2}\/[^'"\r\n]+?\.css)['"]/g;
    for (const match of code.matchAll(pattern)) {
      const expected = path.resolve(path.dirname(file), match[1]);
      if (!fs.existsSync(expected)) {
        missing.push(`${path.relative(root, file)} -> ${match[1]}`);
      }
    }
  }
  return missing;
}
if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const missing = checkStyleImports(root);
  if (missing.length) {
    console.error('ERROR: faltan hojas de estilo importadas localmente:');
    for (const item of missing) console.error(`  ${item}`);
    console.error('Recupera los CSS de la entrega acumulativa antes de arrancar Vite.');
    process.exitCode = 1;
  } else {
    console.log('OK: todos los imports CSS locales apuntan a archivos existentes.');
  }
}
module.exports = { checkStyleImports };
