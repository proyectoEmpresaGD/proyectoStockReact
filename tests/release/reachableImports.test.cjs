'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { inspectGraph } = require('../../scripts/checkReachableImports.cjs');

function withFixture(files, fn) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'app-stock-release-'));
  try {
    for (const [name, contents] of Object.entries(files)) {
      const target = path.join(root, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents);
    }
    return fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('resuelve CSS, reexports, módulos JSX e imágenes alcanzables', () => {
  withFixture({
    'src/main.jsx': `import './main.css'; import App from './App'; export { default as View } from './View.jsx';`,
    'src/App.jsx': `export default function App() { return null }`,
    'src/View.jsx': `export default null;`,
    'src/main.css': `@import './base.css'; .logo {background-image: url('./logo.svg')}`,
    'src/base.css': `.test{display:block}`,
    'src/logo.svg': '<svg/>',
    'server/index.js': `import { start } from './start.js'; start();`,
    'server/start.js': `export const start = () => {};`,
  }, (root) => assert.deepEqual(inspectGraph(root).missing, []));
});

test('detecta un CSS ausente incluso cuando está importado indirectamente', () => {
  withFixture({
    'src/main.jsx': `import './App.jsx';`,
    'src/App.jsx': `import './missing.css';`,
    'server/index.js': `// backend aislado`,
  }, (root) => assert.deepEqual(inspectGraph(root).missing,
    [{ from: 'src/App.jsx', import: './missing.css' }]));
});

test('no da falsos positivos con copias de código fuera del grafo activo', () => {
  withFixture({
    'src/main.jsx': `import './App.jsx';`,
    'src/App.jsx': `export default null;`,
    'src/legacy/Old.jsx': `import './unused.css';`,
    'server/index.js': `// ok`,
  }, (root) => assert.deepEqual(inspectGraph(root).missing, []));
});

test('detecta una importación rota en el servidor sin ejecutarlo ni acceder a la base de datos', () => {
  withFixture({
    'src/main.jsx': `// ok`,
    'server/index.js': `import './db/missing.js'`,
  }, (root) => assert.deepEqual(inspectGraph(root).missing,
    [{ from: 'server/index.js', import: './db/missing.js' }]));
});
