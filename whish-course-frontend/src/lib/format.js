import { locale, t } from './i18n';

// Money keeps the familiar $1,234.50 style in both languages (Arabic locales would show 1.234,50 US$)

export const money = (n, currency = 'USD') =>
  n === 0 ? t('Free') : new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);

export const moneyExact = (n, currency = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n || 0);

export function duration(sec) {
  if (!sec) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h ? t('{h}h {m}m', { h, m }) : m ? (s && m < 10 ? t('{m}m {s}s', { m, s }) : t('{m}m', { m })) : t('{s}s', { s });
}

export const clock = (sec) => {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  return `${m}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
};

// SQLite stores UTC "YYYY-MM-DD HH:MM:SS"
export const parseDate = (s) => (s ? new Date(s.includes('T') ? s : `${s.replace(' ', 'T')}Z`) : null);
export const date = (s) => (s ? parseDate(s).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const dateTime = (s) => (s ? parseDate(s).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const pct = (x) => (x == null ? '—' : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);
export const initials = (name = '') => name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

/** Friendly ratio label, e.g. 0.5625 → "9:16" */
export function ratioLabel(r) {
  const known = [[16 / 9, '16:9'], [9 / 16, '9:16'], [4 / 3, '4:3'], [3 / 4, '3:4'], [1, '1:1'], [4 / 5, '4:5'], [21 / 9, '21:9']];
  const hit = known.find(([v]) => Math.abs(v - r) < 0.02);
  return hit ? hit[1] : r.toFixed(2);
}
