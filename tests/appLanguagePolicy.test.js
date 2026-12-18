import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PORTUGUESE_APP_ENABLED, APP_LANGUAGE_CODES, isAppLanguageEnabled,
  normalizeAppLanguage, resolveAppLanguage,
} from '../shared/appLanguagePolicy.js';
import { APP_LANGUAGES, LANGUAGES, translate } from '../src/i18n/translations.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('only enabled interface languages are exposed by the shared policy', () => {
  const expected = PORTUGUESE_APP_ENABLED ? ['es', 'en', 'pt'] : ['es', 'en'];
  assert.deepEqual(APP_LANGUAGE_CODES, expected);
  assert.deepEqual(Object.keys(APP_LANGUAGES), expected);
  for (const code of expected) assert.ok(isAppLanguageEnabled(code));
  assert.equal(isAppLanguageEnabled('pt'), PORTUGUESE_APP_ENABLED);
  for (const invalid of ['fr', 'toString', 'PT', null, [], undefined]) {
    assert.equal(isAppLanguageEnabled(invalid), false);
    assert.equal(normalizeAppLanguage(invalid), 'es');
  }
});

test('disabled Portuguese from a server account, local storage or a programmatic selection falls back safely', () => {
  const fallback = PORTUGUESE_APP_ENABLED ? 'pt' : 'es';
  assert.equal(normalizeAppLanguage('pt'), fallback);
  assert.equal(resolveAppLanguage('pt', 'en'), fallback);
  assert.equal(resolveAppLanguage(undefined, 'pt'), fallback);
  assert.equal(resolveAppLanguage('es', 'pt'), 'es');
  assert.equal(resolveAppLanguage('en', 'pt'), 'en');
  assert.equal(resolveAppLanguage('invalid', 'en'), 'en');
  assert.equal(resolveAppLanguage(undefined, undefined), 'es');
});

test('UI selectors and persisted preference use the same policy; opening a PT account does not write preferences', () => {
  const context = read('src/i18n/LanguageContext.jsx');
  const login = read('src/components/Login.jsx');
  const profile = read('src/pages/PerfilUsuario.jsx');
  const auth = read('server/controllers/auth.js');
  assert.match(context, /resolveAppLanguage\(user\.idioma, cached\)/);
  assert.match(context, /normalizeAppLanguage\(requested\)/);
  assert.match(context, /languages: APP_LANGUAGES/);
  const preferenceEffect = context.slice(context.indexOf('// A persisted server preference'), context.indexOf('const setLanguage = useCallback'));
  assert.doesNotMatch(preferenceEffect, /setItem\(|axios|fetch\(/);
  for (const component of [login, profile]) {
    assert.match(component, /Object\.entries\(languages\)\.map/);
    assert.doesNotMatch(component, /<option value="pt"/);
  }
  assert.match(profile, /!Object\.hasOwn\(languages, next\)/);
  assert.match(auth, /if \(!isAppLanguageEnabled\(idioma\)\)/);
});

test('all translation dictionaries and explicit Portuguese document/customer communication remain intact', () => {
  assert.ok(LANGUAGES.pt);
  assert.equal(translate('pt', 'Mi perfil'), 'O meu perfil');
  assert.equal(translate('en', 'Mi perfil'), 'My profile');
  assert.equal(translate('es', 'Mi perfil'), 'Mi perfil');
  assert.match(read('src/pages/FeriasPage.jsx'), /<option value="pt">Português<\/option>/);
  assert.match(read('src/pages/CentroInformesPage.jsx'), /<option value="pt">Português<\/option>/);
});
