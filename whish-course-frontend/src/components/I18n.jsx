import { Fragment, useEffect } from 'react';
import { LANGS, setLang, useLang } from '../lib/i18n';

/** Sets <html lang dir> and remounts children when the language changes. */
export function I18nProvider({ children }) {
  const current = useLang();
  useEffect(() => {
    document.documentElement.lang = current;
    document.documentElement.dir = LANGS[current].dir;
  }, [current]);
  return <Fragment key={current}>{children}</Fragment>;
}

/** EN / ع toggle for the navbar. */
export function LangToggle({ className = 'btn ghost sm lang-btn' }) {
  const current = useLang();
  const next = current === 'ar' ? 'en' : 'ar';
  return (
    <button type="button" className={className} onClick={() => setLang(next)} aria-label={`${LANGS[next].label}`} title={LANGS[next].label} lang={next}>
      {LANGS[next].short}
    </button>
  );
}
