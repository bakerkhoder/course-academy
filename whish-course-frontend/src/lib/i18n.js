/**
 * Tiny translation layer (no library needed).
 *
 * - The English text IS the key:  t('Browse courses')  →  'تصفح الدورات' in Arabic, the same text in English.
 *   A missing translation simply shows the English, so nothing ever breaks.
 * - Placeholders:  t('{n} lessons', { n: 4 }).
 * - Arabic plurals: the dictionary value may be { zero, one, two, few, many, other } and is picked with
 *   Intl.PluralRules using vars.n.
 * - Switching language remounts the app (see <I18nProvider>), so plain `t()` calls anywhere re-render.
 * - Server messages are translated with tServer(): exact match first, then patterns with {placeholders}.
 */
import { useSyncExternalStore } from 'react';
import ar from '../i18n/ar/index.js';

export const LANGS = { en: { label: 'English', short: 'EN', dir: 'ltr' }, ar: { label: 'العربية', short: 'ع', dir: 'rtl' } };
const STORE_KEY = 'lang';
const dictionaries = { ar };

function initialLang() {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved && LANGS[saved]) return saved;
  } catch { /* storage blocked: fall through */ }
  return navigator.language?.toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

let lang = initialLang();
const listeners = new Set();

export const getLang = () => lang;
export const isRtl = () => LANGS[lang].dir === 'rtl';
/** Locale for Intl formatting. Arabic keeps Western digits (0-9), as is usual in Lebanon. */
export const locale = () => (lang === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB');

export function setLang(next) {
  if (!LANGS[next] || next === lang) return;
  lang = next;
  try { localStorage.setItem(STORE_KEY, next); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m)) : s);
const plural = (forms, n) => forms[new Intl.PluralRules(lang).select(Number(n) || 0)] ?? forms.other;

export function t(text, vars) {
  const hit = dictionaries[lang]?.[text];
  if (hit == null) return fill(text, vars);
  return fill(typeof hit === 'object' ? plural(hit, vars?.n) : hit, vars);
}

// Patterns built once from keys that contain {placeholders}, used for messages coming from the server
let patterns;
function serverPatterns() {
  if (patterns) return patterns;
  patterns = Object.keys(dictionaries.ar)
    .filter((k) => k.includes('{'))
    .map((k) => {
      const names = [];
      const src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{(\w+)\\?\}/g, (_, n) => { names.push(n); return '(.+?)'; });
      return { key: k, names, re: new RegExp(`^${src}$`) };
    });
  return patterns;
}

/** Translate a message the API sent in English (errors, validation). */
export function tServer(msg) {
  if (!msg || lang === 'en') return msg;
  if (dictionaries[lang]?.[msg] != null) return t(msg);
  for (const p of serverPatterns()) {
    const m = msg.match(p.re);
    if (m) return t(p.key, Object.fromEntries(p.names.map((n, i) => [n, m[i + 1]])));
  }
  return msg;
}

export const useLang = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, getLang);
