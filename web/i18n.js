// Language choice and string lookup (tr). No DOM needed, so node tests can import this module too.
import vi from './i18n/vi.js';
import en from './i18n/en.js';
import ja from './i18n/ja.js';
import ko from './i18n/ko.js';
import zh from './i18n/zh.js';
import es from './i18n/es.js';
import th from './i18n/th.js';
export const I18N_STRINGS = { vi, en, ja, ko, zh, es, th };
const LANGS = [
  ['vi', 'Tiếng Việt'],
  ['en', 'English'],
  ['ja', '日本語'],
  ['ko', '한국어'],
  ['zh', '简体中文'],
  ['es', 'Español'],
  ['th', 'ไทย'],
];
const CODES = LANGS.map(l => l[0]),
  KEY = 'terrarium-lang',
  FALLBACK = 'en';
const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
// ?lang= in the URL first (the picker's fallback when storage is blocked), then the saved choice, then the
// browser's languages by prefix (zh-TW still maps to zh), else English.
function detect(storage, languages, search) {
  try {
    const q = search && new URLSearchParams(search).get('lang');
    if (CODES.includes(q)) return q;
  } catch (e) {}
  try {
    const v = storage && storage.getItem(KEY);
    if (CODES.includes(v)) return v;
  } catch (e) {}
  for (const l of languages || []) {
    const p = String(l || '')
      .toLowerCase()
      .split('-')[0];
    if (CODES.includes(p)) return p;
  }
  return FALLBACK;
}
const store = (() => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
})();
const nav = typeof navigator !== 'undefined' ? navigator : null;
let lang = detect(
  store,
  nav ? (nav.languages && nav.languages.length ? nav.languages : [nav.language]) : [],
  typeof location !== 'undefined' ? location.search : '',
);
const table = l => I18N_STRINGS[l];
// Missing keys fall back to English, then Vietnamese (the source language), then the key itself so the gap shows.
function tr(key, params) {
  let v = has(table(lang), key)
    ? table(lang)[key]
    : has(table('en'), key)
      ? table('en')[key]
      : has(table('vi'), key)
        ? table('vi')[key]
        : key;
  if (typeof v !== 'string' || !params) return v;
  return v.replace(/\{(\w+)\}/g, (m, n) => (has(params, n) ? String(params[n]) : m));
}
// The hub's language cookie (QA H-09): its server pages read tr_lang (hub/strings.js langOf) and set it as below
// (hub/server.js). Written only once the hub's boot turns it on (useCookie); the local page never writes it.
const COOKIE = 'tr_lang',
  COOKIE_S = 365 * 86400;
let jar = null;
const writeCookie = l => {
  if (!jar) return;
  try {
    jar.doc.cookie = `${COOKIE}=${l}; Path=/; Max-Age=${COOKIE_S}; SameSite=Lax${jar.secure ? '; Secure' : ''}`;
  } catch (e) {}
};
// Hub mode on (doc = the page's document; null turns it off). The cookie's code when it is one of CODES and differs
// from the language in use, with no ?lang= in the URL: a choice made on a server page since (the world page writes
// both on each change), for the caller to switch to. Otherwise null, after writing the language in use.
function useCookie(doc, { secure = false, search = '' } = {}) {
  jar = doc ? { doc, secure: !!secure } : null;
  if (!jar) return null;
  let asked = null,
    had = null;
  try {
    asked = new URLSearchParams(search || '').get('lang');
    const m = /(?:^|;)\s*tr_lang=([^;]*)/.exec(String(doc.cookie || ''));
    had = m ? m[1].trim() : null;
  } catch (e) {}
  if (!CODES.includes(asked) && CODES.includes(had) && had !== lang) return had;
  writeCookie(lang);
  return null;
}
// Returns false for an unknown code, otherwise whether the choice was saved ('saved') or only applied ('applied').
function setLang(l, { persist = true } = {}) {
  if (!CODES.includes(l)) return false;
  lang = l;
  let saved = false;
  if (persist && store) {
    try {
      store.setItem(KEY, l);
      saved = store.getItem(KEY) === l;
    } catch (e) {}
  }
  writeCookie(l);
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  return saved ? 'saved' : 'applied';
}
// BCP 47 tag for Intl formatting (dates, numbers) in the current language.
const LOCALES = { vi: 'vi-VN', en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', zh: 'zh-CN', es: 'es-ES', th: 'th-TH' };
if (typeof document !== 'undefined') document.documentElement.lang = lang;
export const I18n = {
  LANGS,
  CODES,
  KEY,
  detect,
  tr,
  setLang,
  useCookie,
  get lang() {
    return lang;
  },
  get locale() {
    return LOCALES[lang];
  },
};
export { tr };
