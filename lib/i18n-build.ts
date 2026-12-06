// Build-time only (uses fs). Never import from client components.
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_LOCALE, FALLBACK_LOCALE, type Catalog } from './i18n';

const dir = () => path.join(process.cwd(), 'messages');

export function availableLocales(): string[] {
  let list: string[] = [];
  try {
    list = fs
      .readdirSync(dir())
      .filter((f) => /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*\.json$/.test(f))
      .map((f) => f.slice(0, -5));
  } catch {
    list = [];
  }
  for (const l of [DEFAULT_LOCALE, FALLBACK_LOCALE]) if (!list.includes(l)) list.push(l);
  return list.sort();
}

// Only reads files for locales that exist in messages/ (no path traversal).
export function getMessages(locale: string): Catalog {
  const read = (l: string): Catalog => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir(), `${l}.json`), 'utf8')) as Catalog;
    } catch {
      return {};
    }
  };
  // en is the complete fallback catalog; every other locale is merged over it key by key.
  const en = read(FALLBACK_LOCALE);
  const l = availableLocales().includes(locale) ? locale : DEFAULT_LOCALE;
  return l === FALLBACK_LOCALE ? en : { ...en, ...read(l) };
}
