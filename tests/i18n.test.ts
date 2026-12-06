import { describe, expect, it } from 'vitest';
import { cookieValue, DEFAULT_LOCALE, formatNumber, formatPrice, resolveLocale, translate, weekdayShort } from '@/lib/i18n';
import { availableLocales, getMessages } from '@/lib/i18n-build';

const getT = (locale: string) => {
  const m = getMessages(locale);
  return (key: string, vars?: Record<string, string | number>) => translate(m, locale, key, vars);
};

describe('i18n', () => {
  it('interpolates variables', () => {
    expect(getT('en')('automations.welcome.title', { name: 'Ada' })).toBe('Welcome, Ada!');
    expect(getT('fr')('automations.welcome.title', { name: 'Ada' })).toBe('Bienvenue, Ada\u00a0!');
    expect(getT('en')('card.progress', { stamps: 3, total: 10 })).toBe('3 / 10 stamps');
  });

  it('missing key returns the key; plural falls back to .other / category', () => {
    expect(translate({}, 'en', 'no.such')).toBe('no.such');
    const m = { 'n.one': '{count} item', 'n.other': '{count} items' };
    expect(translate(m, 'en', 'n', { count: 1 })).toBe('1 item');
    expect(translate(m, 'en', 'n', { count: 5 })).toBe('5 items');
    expect(translate({ 'n.other': 'many {count}' }, 'en', 'n', { count: 1 })).toBe('many 1');
  });

  it('french is the default catalog; en stays the per-key fallback', () => {
    const en = getMessages('en');
    const fr = getMessages('fr');
    expect(DEFAULT_LOCALE).toBe('fr');
    expect(getMessages('xx')).toEqual(fr);
    expect(fr['nav.login']).toBe('Connexion');
    expect(en['nav.login']).toBe('Log in');
    expect(translate({ ...en, 'common.save': 'Speichern' }, 'de', 'common.cancel')).toBe(en['common.cancel']);
  });

  it('resolveLocale: explicit cookie, else fr; Accept-Language never switches language', () => {
    const avail = availableLocales();
    expect(avail).toEqual(expect.arrayContaining(['en', 'fr']));
    expect(resolveLocale(avail, {})).toBe('fr');
    expect(resolveLocale(avail, { cookie: 'en' })).toBe('en');
    expect(resolveLocale(avail, { cookie: 'EN-gb' })).toBe('en');
    expect(resolveLocale(avail, { cookie: 'zz' })).toBe('fr');
    expect(resolveLocale(avail, { cookie: '../../etc/passwd' })).toBe('fr');
    expect(resolveLocale(['de', 'en', 'fr'], { cookie: 'de' })).toBe('de');
    expect(cookieValue('a=1; locale=de', 'locale')).toBe('de');
  });

  it('formats price, numbers and weekday with Intl in the active locale', () => {
    expect(formatPrice('en', 29)).toBe('€29');
    expect(formatPrice('fr', 29).replace(/\s/g, ' ')).toBe('29 €');
    expect(formatNumber('fr', 1312).replace(/\s/g, ' ')).toBe('1 312');
    expect(formatNumber('en', 1312)).toBe('1,312');
    expect(weekdayShort('en', 0)).toBe('Mon');
    expect(weekdayShort('fr', 0)).toMatch(/^lun/);
  });
});
