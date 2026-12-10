'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..');
function runForVersions(core, dom) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'appstock-router-policy-'));
  try {
    for (const dir of ['scripts', 'server/controllers', 'server/routes']) fs.mkdirSync(path.join(temp, dir), { recursive: true });
    fs.copyFileSync(path.join(root, 'scripts/checkDependencyRisks.cjs'), path.join(temp, 'scripts/checkDependencyRisks.cjs'));
    const front = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
    const back = fs.readFileSync(path.join(root, 'server/package-lock.json'), 'utf8');
    front.packages['node_modules/react-router'].version = core;
    front.packages['node_modules/react-router-dom'].version = dom;
    delete front.packages['node_modules/xlsx-js-style']; // Solo para aislar la regla Router de otros riesgos.
    fs.writeFileSync(path.join(temp, 'package-lock.json'), JSON.stringify(front));
    fs.writeFileSync(path.join(temp, 'server/package-lock.json'), back);
    for (const rel of ['server/controllers/intrastat.js', 'server/routes/intrastat.js', 'server/routes/auth.js']) {
      fs.writeFileSync(path.join(temp, rel), '// Fixture sin endpoints ni lectura Excel');
    }
    return spawnSync(process.execPath, ['scripts/checkDependencyRisks.cjs', '--fail-on-open'], {
      cwd: temp, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test' },
    });
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}
test('La rama v6 sigue bloqueada por CVE-2026-53669', () => {
  const run = runForVersions('6.30.6', '6.30.6');
  assert.equal(run.status, 2);
  assert.match(run.stdout, /CVE-2026-53669 abierta/);
});
test('La rama 7 anterior a la corrección también queda bloqueada', () => {
  const run = runForVersions('7.17.9', '7.17.9');
  assert.equal(run.status, 2);
  assert.match(run.stdout, /CVE-2026-53669 abierta/);
});
test('El router corregido no dispara artificialmente la alerta del router', () => {
  const run = runForVersions('7.18.5', '7.18.5');
  assert.equal(run.status, 0, run.stderr + '\n' + run.stdout);
  assert.doesNotMatch(run.stdout, /CVE-2026-53669 abierta/);
});
test('Un núcleo y un DOM con versiones distintas continúan bloqueando', () => {
  const run = runForVersions('7.18.5', '7.18.6');
  assert.equal(run.status, 2);
  assert.match(run.stdout, /versiones del núcleo/);
});
