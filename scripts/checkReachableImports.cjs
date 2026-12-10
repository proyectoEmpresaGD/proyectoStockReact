#!/usr/bin/env node
'use strict';

// Preflight de las entradas reales. No inspecciona archivos de prueba ni copias
// históricas fuera del grafo importado; no necesita Vite ni acceso a la red.
const fs = require('node:fs');
const path = require('node:path');

const AUTO_EXT = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.json', '.css', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.woff', '.woff2', '.pdf'];
const SCRIPT_EXT = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx']);
const ENTRYPOINTS = ['src/main.jsx', 'server/index.js'];

function importedSpecifiers(source, file) {
  const result = new Set();
  if (file.endsWith('.css')) {
    for (const match of source.matchAll(/@import\s+(?:url\(\s*)?['"]([^'"\r\n]+)['"]/g)) result.add(match[1]);
    for (const match of source.matchAll(/\burl\(\s*['"]?([^\s'"\)]+)['"]?\s*\)/g)) result.add(match[1]);
  } else {
    // Imports y reexports con "from" (también multilínea).
    for (const match of source.matchAll(/(?:^|[;\r\n])\s*(?:import|export)\s+(?:(?!\b(?:import|export)\s)[\s\S]){0,1600}?\bfrom\s*['"]([^'"\r\n]+)['"]/gm)) result.add(match[1]);
    // Imports por efecto secundario, require y dinámicos con ruta literal.
    for (const match of source.matchAll(/\bimport\s*['"]([^'"\r\n]+)['"]/g)) result.add(match[1]);
    for (const match of source.matchAll(/\b(?:require|import)\s*\(\s*['"]([^'"\r\n]+)['"]/g)) result.add(match[1]);
  }
  return [...result].filter((value) => value.startsWith('./') || value.startsWith('../'));
}

function resolveRelative(from, specifier) {
  const clean = specifier.split(/[?#]/, 1)[0];
  const requested = path.resolve(path.dirname(from), clean);
  const candidates = [requested, ...AUTO_EXT.map((ext) => requested + ext),
    ...AUTO_EXT.filter((ext) => SCRIPT_EXT.has(ext)).map((ext) => path.join(requested, 'index' + ext))];
  return candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) || null;
}

function inspectGraph(projectRoot, entrypoints = ENTRYPOINTS) {
  const visited = new Set();
  const pending = entrypoints.map((entry) => path.resolve(projectRoot, entry));
  const missing = [];
  let edges = 0;
  while (pending.length) {
    const current = pending.pop();
    if (visited.has(current)) continue;
    visited.add(current);
    if (!fs.existsSync(current)) {
      missing.push({ from: '(entrada)', import: path.relative(projectRoot, current) });
      continue;
    }
    if (![...SCRIPT_EXT, '.css'].includes(path.extname(current))) continue;
    const source = fs.readFileSync(current, 'utf8');
    for (const specifier of importedSpecifiers(source, current)) {
      edges++;
      const target = resolveRelative(current, specifier);
      if (!target) missing.push({ from: path.relative(projectRoot, current), import: specifier });
      else if ([...SCRIPT_EXT, '.css'].includes(path.extname(target))) pending.push(target);
    }
  }
  return { files: visited.size, imports: edges, missing };
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const result = inspectGraph(root);
  console.log(`Entradas activas: ${ENTRYPOINTS.join(', ')}`);
  console.log(`Archivos alcanzables: ${result.files}; imports relativos: ${result.imports}`);
  if (result.missing.length) {
    console.error(`ERROR: ${result.missing.length} referencias locales no resueltas:`);
    for (const entry of result.missing) console.error(`  ${entry.from} -> ${entry.import}`);
    process.exitCode = 1;
  } else {
    console.log('OK: no faltan imports relativos alcanzables desde las entradas.');
  }
}
module.exports = { inspectGraph, importedSpecifiers, resolveRelative };
