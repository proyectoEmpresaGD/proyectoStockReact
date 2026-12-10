// Revisión estructural sin red y sin instalar/modificar paquetes.
// Se ejecuta con `npm run deps:check` desde la raíz del proyecto.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');

function verify(directory, name) {
  const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(directory, 'package-lock.json'), 'utf8'));
  assert.equal(lock.lockfileVersion, 3, `Formato de bloqueo inesperado en ${name}`);
  assert.equal(lock.name, manifest.name, `Nombre diferente en ${name}`);
  const current = lock.packages?.[''];
  assert.ok(current, `Falta el paquete raíz en ${name}`);
  for (const section of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    assert.deepEqual(current[section] || {}, manifest[section] || {},
      `Desajuste de ${section} entre package.json y package-lock.json en ${name}`);
    for (const dependency of Object.keys(manifest[section] || {})) {
      assert.ok(lock.packages[`node_modules/${dependency}`],
        `Falta ${dependency} en el bloqueo de ${name}`);
    }
  }
  const declared = Object.keys(manifest.dependencies || {}).length;
  const development = Object.keys(manifest.devDependencies || {}).length;
  console.log(`✓ ${name}: ${declared} directas, ${development} de desarrollo, ${Object.keys(lock.packages).length-1} entradas en lock.`);
  return lock;
}

const front = verify(root, 'frontend');
const back = verify(path.join(root, 'server'), 'backend');
const pkgs = front.packages;
const requireIntegrity = (name) => {
  const entry = pkgs[`node_modules/${name}`];
  assert.ok(entry, `Falta ${name} en el bloqueo`);
  assert.match(entry.integrity || '', /^sha512-/, `Falta integridad: ${name}`);
  return entry;
};
const axios = requireIntegrity('axios');
assert.equal(axios.version, '1.20.0', 'Versión de Axios inesperada');
const router = requireIntegrity('react-router');
const domRouter = requireIntegrity('react-router-dom');
const parsedVersion = (value) => String(value).split('.').slice(0, 3).map(Number);
const atLeast = (actual, baseline) => {
  const a = parsedVersion(actual);
  const b = parsedVersion(baseline);
  if (a.some((n) => !Number.isInteger(n))) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
};
// La fase piloto debe admitir ambos estados: producción v6 y checkout aislado v7.
// Se valida la combinación COMPLETA de manifiesto, lock y hashes; no se altera el lock local.
if (domRouter.version === '6.30.6') {
  assert.equal(front.packages[''].dependencies['react-router-dom'], '^6.30.6');
  assert.equal(router.version, '6.30.6', 'React Router 6 no coincide con react-router-dom');
  const remix = requireIntegrity('@remix-run/router');
  assert.equal(remix.version, '1.23.4');
  assert.equal(router.dependencies?.['@remix-run/router'], '1.23.4');
  assert.equal(domRouter.dependencies?.['react-router'], '6.30.6');
  assert.equal(domRouter.dependencies?.['@remix-run/router'], '1.23.4');
  console.log('✓ React Router v6.30.6: lock y compatibilidad previos intactos (vulnerabilidad pendiente).');
} else {
  assert.ok(atLeast(domRouter.version, '7.18.5'), 'React Router DOM debe ser >=7.18.5 en el piloto');
  assert.equal(router.version, domRouter.version, 'React Router y DOM deben coincidir exactamente');
  assert.equal(front.packages[''].dependencies['react-router-dom'], domRouter.version, 'El piloto debe fijar versión exacta de DOM');
  assert.equal(front.packages[''].dependencies['react-router'], router.version, 'El piloto debe fijar versión exacta del núcleo');
  assert.equal(domRouter.dependencies?.['react-router'] ?? domRouter.peerDependencies?.['react-router'], router.version,
    'react-router-dom debe depender del mismo núcleo (o declararlo como peer)');
  console.log(`✓ Piloto React Router ${router.version}: manifiesto, lock, versiones y hashes coherentes.`);
}
console.log('Comprobación estructural superada. npm audit y pruebas reales siguen siendo obligatorios.');

// Corrección de seguridad Multer (sin modificar rutas ni controladores).
assert.equal(back.packages['node_modules/multer']?.version, '2.4.0', 'Multer debe permanecer en 2.4.0');
assert.equal(back.packages['node_modules/multer']?.dependencies?.['concat-stream'], undefined, 'Dependencia obsoleta concat-stream en Multer');
assert.ok(back.packages['node_modules/multer']?.integrity?.startsWith('sha512-'), 'Falta hash de integridad para Multer');
console.log('✓ Multer 2.4.0 con integridad y grafo de dependencias revisados.');
