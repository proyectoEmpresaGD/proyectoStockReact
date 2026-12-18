/** Temporary availability of the StockReact interface, independent of translations
 * and customer document/email languages. Change to true after the PT-PT audit. */
export const PORTUGUESE_APP_ENABLED = false;
export const DEFAULT_APP_LANGUAGE = 'es';

const allLanguageCodes = Object.freeze(['es', 'en', 'pt']);
export const APP_LANGUAGE_CODES = Object.freeze(
  allLanguageCodes.filter(code => code !== 'pt' || PORTUGUESE_APP_ENABLED),
);

export function isAppLanguageEnabled(value) {
  return typeof value === 'string' && APP_LANGUAGE_CODES.includes(value);
}

export function normalizeAppLanguage(value) {
  return isAppLanguageEnabled(value) ? value : DEFAULT_APP_LANGUAGE;
}

/** Do not overwrite server preferences while a language is unavailable. */
export function resolveAppLanguage(accountPreference, cachedPreference) {
  if (typeof accountPreference === 'string' && allLanguageCodes.includes(accountPreference)) {
    return normalizeAppLanguage(accountPreference);
  }
  return normalizeAppLanguage(cachedPreference);
}
