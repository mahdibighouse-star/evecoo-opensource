'use client';

import { useT } from './I18nProvider';

// Language names are shown in their own language (never translated).
const NATIVE: Record<string, string> = { fr: 'Français', en: 'English' };

// Compact segmented FR | EN switch. Shared by the landing nav and every app page.
export function LocaleSwitcher({ className = '' }: { className?: string }) {
  const { t, locale, locales, setLocale } = useT();
  if (locales.length < 2) return null;
  const order = [...locales].sort((a, b) => (a === 'fr' ? -1 : b === 'fr' ? 1 : a.localeCompare(b)));
  return (
    <div className={`locale-switch ${className}`.trim()} role="group" aria-label={t('locale.label')}>
      {order.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          className="locale-btn"
          aria-pressed={l === locale}
          aria-label={NATIVE[l] ?? l}
          title={NATIVE[l] ?? l}
          onClick={() => setLocale(l)}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export default LocaleSwitcher;
