'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cookieValue, translate, DEFAULT_LOCALE, type Catalog, type T } from '@/lib/i18n';

type Ctx = { t: T; locale: string; locales: string[]; setLocale: (l: string) => void };
const Ctx = createContext<Ctx>({ t: (k) => k, locale: DEFAULT_LOCALE, locales: [DEFAULT_LOCALE], setLocale: () => {} });

const KEY = 'locale';

function readStored(): string | null {
  const c = cookieValue(document.cookie, KEY);
  if (c) return c;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function persist(locale: string) {
  document.cookie = `${KEY}=${encodeURIComponent(locale)}; path=/; max-age=31536000; samesite=lax`;
  try {
    window.localStorage.setItem(KEY, locale);
  } catch {
    /* storage unavailable */
  }
}

// The static export is prerendered in the default locale (fr), so the first render always matches it.
// An inline head script marks <html class="i18n-pending"> (body hidden) when a non-default choice is stored;
// after mount the chosen catalog is fetched from /i18n/<locale>.json, applied, and the page is revealed.
export function I18nProvider(p: { locales: string[]; messages: Catalog; children: ReactNode }) {
  const [state, setState] = useState<{ locale: string; messages: Catalog }>({ locale: DEFAULT_LOCALE, messages: p.messages });
  const cache = useRef<Record<string, Catalog>>({ [DEFAULT_LOCALE]: p.messages });
  const seq = useRef(0);

  const apply = useCallback(
    (locale: string) => {
      const my = ++seq.current;
      const reveal = () => document.documentElement.classList.remove('i18n-pending');
      const commit = (messages: Catalog) => {
        if (my !== seq.current) return;
        document.documentElement.lang = locale;
        document.title = `${translate(messages, locale, 'common.appName')} – ${translate(messages, locale, 'common.tagline')}`;
        setState({ locale, messages });
        reveal();
      };
      if (cache.current[locale]) return commit(cache.current[locale]);
      fetch(`/i18n/${encodeURIComponent(locale)}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<Catalog>) : Promise.reject(new Error('catalog'))))
        .then((cat) => {
          cache.current[locale] = { ...p.messages, ...cat };
          commit(cache.current[locale]);
        })
        .catch(() => {
          if (my === seq.current) reveal();
        });
    },
    [p.messages],
  );

  useEffect(() => {
    const stored = readStored();
    const locale = stored && p.locales.includes(stored) ? stored : DEFAULT_LOCALE;
    if (locale === DEFAULT_LOCALE) {
      document.documentElement.lang = DEFAULT_LOCALE;
      document.documentElement.classList.remove('i18n-pending');
      return;
    }
    apply(locale);
  }, [p.locales, apply]);

  const setLocale = useCallback(
    (l: string) => {
      if (!p.locales.includes(l)) return;
      persist(l);
      apply(l);
    },
    [p.locales, apply],
  );

  const value = useMemo(
    () => ({
      locale: state.locale,
      locales: p.locales,
      setLocale,
      t: ((key, vars) => translate(state.messages, state.locale, key, vars)) as T,
    }),
    [state, p.locales, setLocale],
  );
  return <Ctx.Provider value={value}>{p.children}</Ctx.Provider>;
}

export function useT(): Ctx {
  return useContext(Ctx);
}
