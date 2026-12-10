import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generatePassword } from '../../src/utils/generatePassword.js';
const read = p => readFileSync(new URL('../../'+p, import.meta.url),'utf8');
const users = read('src/pages/gestionusuarios.jsx');
const profile = read('src/pages/PerfilUsuario.jsx');
test('password generator preserves length and character classes', () => {
 for (const length of [4,12,24]) for(let i=0;i<50;i++) {
  const p=generatePassword(length); assert.equal(p.length,length);
  for(const re of [/[A-Z]/,/[a-z]/,/[2-9]/,/[@#$%&*_-]/]) assert.match(p,re);
 }
 assert.equal(generatePassword().length,12);
});
test('password generator uses cryptographic randomness without Math.random',()=>{
 const s=read('src/utils/generatePassword.js'); assert.match(s,/crypto\.getRandomValues/); assert.doesNotMatch(s,/Math\.random/);
});
test('create and update have synchronous guards and disabled fields',()=>{
 assert.equal((users.match(/if \(saveLock.current \|\| deleteUserLock.current\) return;\n        resetMessages/g)||[]).length,3);
 assert.equal((users.match(/saveLock.current = true;/g)||[]).length,2);
 assert.equal((users.match(/saveLock.current = false;/g)||[]).length,2);
 assert.match(users,/<fieldset disabled=\{saving\}/);
});
test('user loading errors hide stale results and permit retry',()=>{
 assert.match(users,/signal: controller.signal/); assert.match(users,/if \(!Array.isArray\(data\)\) throw/);
 assert.match(users,/!loadError && <section/); assert.match(users,/onRetry=\{fetchUsers\}/);
});
test('user editor keeps focus and displays errors within dialog',()=>{
 assert.match(users,/keepFocusInside\(event, dialog\)/); assert.match(users,/busyRef.current\) closeRef.current/); assert.match(users,/error && <div role="alert"/);
});
test('profile mutations have independent synchronous guards',()=>{
 for(const name of ['profileLock','languageLock','themeLock']) {assert.ok(profile.includes(`${name}.current = true`));assert.ok(profile.includes(`${name}.current = false`));}
 assert.match(profile,/<fieldset disabled=\{saving\}/);
});
