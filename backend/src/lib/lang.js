// Language requested by the interface (X-Lang header: fr, en or es). Used to display in the user's language the contents
// that exist in several versions (demonstration data, seed team messages). Missing or unknown: original text.
export const LANGS = ['fr', 'en', 'es'];
export const reqLang = (req) => {
  const h = String(req.headers['x-lang'] ?? '').toLowerCase().slice(0, 2);
  return LANGS.includes(h) ? h : null;
};
/** Version of `fallback` in `lang` if `i18n` ({ fr, en, es }) holds it, otherwise `fallback`. */
export const loc = (i18n, lang, fallback) => (lang && i18n && typeof i18n === 'object' && i18n[lang]) || fallback;
