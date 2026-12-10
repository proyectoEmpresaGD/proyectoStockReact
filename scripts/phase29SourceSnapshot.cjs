#!/usr/bin/env node
'use strict';
// Inventario reproducible del código, tests, configuración y locks.
// No lee .env, almacenes de datos ni uploads y no toca servicios externos.
// Incluye los assets de public (también binarios) para detectar cambios visuales o de traducción.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const SOURCE_DIRS = Object.freeze(['src', 'server', 'tests', 'scripts', '.github/workflows']);
const CODE_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.css', '.scss', '.json', '.yml', '.yaml', '.html']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-ssr', '.vite', 'web', 'uploads', 'upload', 'storage', 'backups', 'backup', 'data', 'cache', 'logs', 'reports', 'tmp', 'temp', 'public', 'fixtures']);
const SKIP_FILE = /^(?:\.env(?:\.|$)|\.DS_Store$)/i;
const EXTRA_FILES = Object.freeze([
  'package.json', 'package-lock.json', 'server/package.json', 'server/package-lock.json',
  'index.html', '.eslintrc.cjs', 'tailwind.config.js', 'postcss.config.js',
  'vite.config.js', 'vite.config.mjs', 'vite.config.ts', '.nvmrc', '.node-version', 'vercel.json',
]);
function listFiles(base = root) {
  const found = new Set();
  function scan(dir, includePublicAssets = false) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink() || SKIP_FILE.test(entry.name) ||
          (includePublicAssets && entry.name.startsWith('.'))) continue;
      if (entry.isDirectory()) {
        const lower = entry.name.toLowerCase();
        // public/data contiene recursos estáticos, no datos de usuarios.
        if (!SKIP_DIRS.has(lower) || (includePublicAssets && lower === 'data')) {
          scan(path.join(dir, entry.name), includePublicAssets);
        }
      } else if (entry.isFile() && (includePublicAssets || CODE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))) {
        found.add(path.relative(base, path.join(dir, entry.name)).split(path.sep).join('/'));
      }
    }
  }
  for (const dir of SOURCE_DIRS) scan(path.join(base, dir));
  scan(path.join(base, 'public'), true);
  for (const file of EXTRA_FILES) {
    const absolute = path.join(base, file);
    if (fs.existsSync(absolute) && fs.lstatSync(absolute).isFile()) found.add(file);
  }
  return [...found].sort();
}
function snapshot(base = root) {
  const files = Object.fromEntries(listFiles(base).map((name) => [name,
    crypto.createHash('sha256').update(fs.readFileSync(path.join(base, name))).digest('hex')]));
  const encoded = Object.entries(files).map(([name, hash]) => `${name}\0${hash}\n`).join('');
  return { schema: 1, algorithm: 'sha256', digest: crypto.createHash('sha256').update(encoded).digest('hex'), files };
}
function compare(expected, actual) {
  if (!expected || expected.schema !== 1 || expected.algorithm !== 'sha256' || typeof expected.files !== 'object' || !expected.files) {
    throw new Error('Manifiesto SHA-256 inválido');
  }
  const modified = [], added = [], removed = [];
  for (const [file, hash] of Object.entries(actual.files)) {
    if (!Object.hasOwn(expected.files, file)) added.push(file);
    else if (hash !== expected.files[file]) modified.push(file);
  }
  for (const file of Object.keys(expected.files)) if (!Object.hasOwn(actual.files, file)) removed.push(file);
  return { same: !modified.length && !added.length && !removed.length && expected.digest === actual.digest,
    modified, added, removed };
}
function main(args = process.argv.slice(2)) {
  const reportPath = path.join(root, 'reports', 'phase29', 'codigo.sha256.json');
  const current = snapshot();
  if (args.length === 0 || (args.length === 1 && args[0] === '--write')) {
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify({ ...current, generatedAt: new Date().toISOString() }, null, 2) + '\n');
    console.log(`SHA-256: ${current.digest} (${Object.keys(current.files).length} archivos). Escrito: ${path.relative(root, reportPath)}`);
    return 0;
  }
  if (args.length === 2 && args[0] === '--verify') {
    const expected = JSON.parse(fs.readFileSync(path.resolve(args[1]), 'utf8'));
    const result = compare(expected, current);
    if (result.same) console.log(`PASS: huella idéntica (${current.digest})`);
    else console.error('FAIL: cambios detectados', JSON.stringify(result));
    return result.same ? 0 : 1;
  }
  console.error('Uso: node scripts/phase29SourceSnapshot.cjs [--write | --verify RUTA_MANIFIESTO]');
  return 2;
}
if (require.main === module) process.exitCode = main();
module.exports = { listFiles, snapshot, compare, main };
