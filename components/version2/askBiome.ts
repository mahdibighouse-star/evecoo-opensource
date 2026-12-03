/**
 * "Ask Biome": a rule-based generator for the /version2/ hero. Pure TypeScript, no network, no model.
 * It reads one free-text sentence (French or English, accents optional) and extracts the business type,
 * the city, the guests per day and the average spend. Anything missing falls back to a per-type default.
 */
import type { PassSlug } from '@/components/landing/passes';

export type BizType =
  | 'cafe' | 'bakery' | 'barber' | 'kebab' | 'pizza' | 'burger'
  | 'sushi' | 'nails' | 'boba' | 'gelato' | 'flowers' | 'pets';

export const BIZ_TYPES: readonly BizType[] = ['cafe', 'bakery', 'barber', 'kebab', 'pizza', 'burger', 'sushi', 'nails', 'boba', 'gelato', 'flowers', 'pets'];

/** Business type -> demo pass in components/landing/passes.ts (colours, art, stamp icon, stamps required). */
export const TYPE_SLUG: Record<BizType, PassSlug> = {
  cafe: 'coffee', bakery: 'bakehouse', barber: 'barber', kebab: 'kebab', pizza: 'pizza', burger: 'burger',
  sushi: 'sushi', nails: 'nail', boba: 'boba', gelato: 'gelato', flowers: 'bloom', pets: 'paws',
};

/** Typical guests per day and average spend (EUR) when the visitor does not say. */
export const TYPE_DEFAULTS: Record<BizType, { guests: number; spend: number }> = {
  cafe: { guests: 90, spend: 4.5 },
  bakery: { guests: 120, spend: 6 },
  barber: { guests: 12, spend: 25 },
  kebab: { guests: 80, spend: 9 },
  pizza: { guests: 70, spend: 14 },
  burger: { guests: 80, spend: 11 },
  sushi: { guests: 50, spend: 20 },
  nails: { guests: 10, spend: 40 },
  boba: { guests: 70, spend: 6 },
  gelato: { guests: 100, spend: 5 },
  flowers: { guests: 25, spend: 22 },
  pets: { guests: 8, spend: 45 },
};

/** Same assumptions as the "Problem B" calculator: share of customers who come back, without and with Biome. */
export const RETURN_WITHOUT = 40;
export const RETURN_WITH = 65;
export const DAYS = 30;

/** Keyword map. Keys are matched on accent-free lower-case text, on word boundaries. */
const KEYWORDS: Record<BizType, string[]> = {
  cafe: ['cafe', 'cafes', 'coffee', 'coffee shop', 'coffeeshop', 'salon de the', 'tea room', 'tearoom', 'torrefacteur', 'roaster', 'barista', 'kaffee'],
  bakery: ['boulangerie', 'boulanger', 'boulangere', 'patisserie', 'patissier', 'bakery', 'baker', 'viennoiserie', 'backerei', 'bakehouse'],
  barber: ['barbier', 'barber', 'barbershop', 'barber shop', 'coiffeur', 'coiffeuse', 'coiffure', 'salon de coiffure', 'hairdresser', 'hair salon', 'friseur'],
  kebab: ['kebab', 'kebap', 'doner', 'shawarma', 'grec', 'gyros', 'snack turc'],
  pizza: ['pizzeria', 'pizza', 'pizzas'],
  burger: ['burger', 'burgers', 'hamburger', 'hamburgers', 'smash'],
  sushi: ['sushi', 'sushis', 'maki', 'japonais', 'japanese', 'ramen', 'poke'],
  nails: ['ongle', 'ongles', 'onglerie', 'manucure', 'nail', 'nails', 'nail bar', 'nail salon', 'prothesiste ongulaire'],
  boba: ['bubble tea', 'boba', 'bubble', 'thes glaces'],
  gelato: ['glace', 'glaces', 'glacier', 'glacerie', 'gelato', 'gelateria', 'ice cream', 'icecream', 'ice-cream', 'sorbet'],
  flowers: ['fleuriste', 'fleur', 'fleurs', 'florist', 'flower', 'flowers', 'bouquet', 'bouquets', 'blumen'],
  pets: ['toilettage', 'toiletteur', 'toiletteuse', 'animalerie', 'animaux', 'groomer', 'grooming', 'pet shop', 'pet store', 'pet', 'pets', 'chien', 'chiens', 'dog', 'dogs', 'veterinaire'],
};

/** Cities of the region (Luxembourg, Belgium, France) that are recognised even without "à" / "in". Accent-free keys. */
const CITIES: Record<string, string> = {
  'luxembourg': 'Luxembourg', 'luxembourg-ville': 'Luxembourg-Ville', 'luxembourg ville': 'Luxembourg-Ville', 'esch': 'Esch', 'esch-sur-alzette': 'Esch-sur-Alzette',
  'esch sur alzette': 'Esch-sur-Alzette', 'differdange': 'Differdange', 'dudelange': 'Dudelange', 'bettembourg': 'Bettembourg', 'mersch': 'Mersch', 'ettelbruck': 'Ettelbruck',
  'diekirch': 'Diekirch', 'echternach': 'Echternach', 'wiltz': 'Wiltz', 'grevenmacher': 'Grevenmacher', 'remich': 'Remich', 'belval': 'Belval', 'kirchberg': 'Kirchberg',
  'bruxelles': 'Bruxelles', 'brussels': 'Brussels', 'liege': 'Liège', 'namur': 'Namur', 'arlon': 'Arlon', 'mons': 'Mons', 'charleroi': 'Charleroi', 'anvers': 'Anvers', 'antwerp': 'Antwerp',
  'gand': 'Gand', 'ghent': 'Ghent', 'bastogne': 'Bastogne', 'metz': 'Metz', 'thionville': 'Thionville', 'nancy': 'Nancy', 'longwy': 'Longwy', 'strasbourg': 'Strasbourg', 'lille': 'Lille',
  'paris': 'Paris', 'lyon': 'Lyon', 'reims': 'Reims', 'sarreguemines': 'Sarreguemines', 'sarrebruck': 'Sarrebruck', 'trier': 'Trier', 'treves': 'Trèves',
};

/** Words that end a city name when it is typed after "à" / "in" ("Boulangerie à Esch et 120 clients"). */
const CITY_STOP = new Set(['et', 'and', 'avec', 'with', 'pour', 'for', 'par', 'per', 'environ', 'about', 'around', 'approx', 'approximativement', 'plus', 'je', 'we', 'nous', 'on', 'qui', 'that', 'ou', 'or', 'ouvert', 'open']);

/** Lower-case, strip diacritics, unify apostrophes and dashes, collapse spaces. */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’‘`´]/g, "'")
    .replace(/[–—]/g, '-')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/\s+/g, ' ')
    .trim();
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Hit = { type: BizType; at: number; len: number };

/** Earliest keyword in the text wins ("boulangerie-café" is a bakery); on a tie the longer keyword wins. */
function detectType(f: string): BizType | null {
  let best: Hit | null = null;
  for (const type of BIZ_TYPES) {
    for (const kw of KEYWORDS[type]) {
      const m = new RegExp(`(?:^|[^a-z0-9])(${esc(kw)})(?![a-z0-9])`).exec(f);
      if (!m) continue;
      const at = m.index + m[0].length - m[1].length;
      if (!best || at < best.at || (at === best.at && kw.length > best.len)) best = { type, at, len: kw.length };
    }
  }
  return best ? best.type : null;
}

const titleCase = (s: string) => s.replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());

function detectCity(raw: string): string | null {
  const f = fold(raw);
  // 1. A known city anywhere in the text (longest name first, so "esch-sur-alzette" beats "esch").
  const known = Object.keys(CITIES).sort((a, b) => b.length - a.length);
  const preps = new RegExp(`(?:^|[^a-z])(?:a|in|at|near|pres de|dans|sur|bei|from|de|du)\\s+(?:la |le |l'|the )?(${known.map(esc).join('|')})(?![a-z0-9])`);
  const pm = preps.exec(f);
  if (pm) return CITIES[pm[1]];
  const any = new RegExp(`(?:^|[^a-z])(${known.map(esc).join('|')})(?![a-z0-9])`).exec(f);
  if (any) return CITIES[any[1]];

  // 2. After a preposition: "à Strassen", "in Wasserbillig", "près de Rodange".
  //    Works on the original text so a capital letter is kept; a bare "a" only counts before a capitalised word.
  const re = /(?:^|[\s,;(])(?:à|in|at|near|près de|pres de|dans|bei)\s+(?:la |le |l['’]|the |les )?((?:[\p{L}][\p{L}'’-]*)(?:\s+[\p{L}][\p{L}'’-]*){0,2})/iu;
  const reA = /(?:^|[\s,;(])a\s+(?:la |le |l['’])?((?:\p{Lu}[\p{L}'’-]*)(?:\s+[\p{L}][\p{L}'’-]*){0,2})/u;
  const m = re.exec(raw) ?? reA.exec(raw);
  if (!m) return null;
  const out: string[] = [];
  for (const w of m[1].split(/\s+/)) {
    const fw = fold(w);
    if (CITY_STOP.has(fw) || /\d/.test(w)) break;
    // A word that is itself a business keyword ends the name ("à Esch boulangerie").
    if (detectType(fw)) break;
    out.push(w);
    if (/[,;]$/.test(w)) break;
  }
  const name = out.join(' ').replace(/[,;.]+$/g, '').trim();
  if (name.length < 2) return null;
  return titleCase(name);
}

const NUM = '(\\d{1,5}(?:[\\s.]\\d{3})*(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?)';
const toNum = (s: string) => {
  let x = s.replace(/\s/g, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, ''); // 1.200 -> 1200
  return Number(x.replace(',', '.'));
};

const NOUNS = '(?:clients?|customers?|couverts?|covers?|visiteurs?|visitors?|personnes?|people|passages?|visites?|entrees?|tickets?|commandes?|orders?|coupes?|rendez-vous|rdv|appointments?|bookings?|guests?|kunden)';
const PER_DAY = '(?:par\\s+jour|/\\s*jour|/\\s*j|per\\s+day|a\\s+day|each\\s+day|every\\s+day|daily|/\\s*day|par\\s+j|quotidien\\w*|jour|day)';
const PER_WEEK = '(?:par\\s+semaine|/\\s*semaine|/\\s*sem|per\\s+week|a\\s+week|each\\s+week|weekly|/\\s*week|hebdo\\w*)';
const PER_MONTH = '(?:par\\s+mois|/\\s*mois|per\\s+month|a\\s+month|each\\s+month|monthly|/\\s*month|mensuel\\w*)';

function detectGuests(f: string): number | null {
  const take = (re: RegExp, div: number): number | null => {
    const m = re.exec(f);
    if (!m) return null;
    const n = toNum(m[1]) / div;
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  // "120 clients par jour", "120 clients/jour", "120 customers a day", "120 per day"; week and month are scaled to a day.
  const withNoun = (per: string, div: number) => take(new RegExp(`(?:^|[^\\d.,])${NUM}\\s*${NOUNS}\\s*(?:de\\s+)?(?:,\\s*)?${per}`), div);
  const bare = (per: string, div: number) => take(new RegExp(`(?:^|[^\\d.,€$])${NUM}\\s*(?!euros?|eur\\b|%)${per}`), div);
  let g = withNoun(PER_DAY, 1) ?? withNoun(PER_WEEK, 7) ?? withNoun(PER_MONTH, DAYS) ?? bare(PER_DAY, 1) ?? bare(PER_WEEK, 7) ?? bare(PER_MONTH, DAYS);
  if (g === null) {
    // "environ 120 clients", "about 80 customers", "120 clients": a count of people with no period means "a day".
    g = take(new RegExp(`(?:^|[^\\d.,])${NUM}\\s*${NOUNS}(?![a-z])`), 1);
  }
  if (g === null) {
    // "une cinquantaine de clients" is out of scope; "traffic of 150" / "frequentation 150"
    g = take(new RegExp(`(?:frequentation|footfall|traffic|affluence)\\s*(?:de|of|:)?\\s*${NUM}`), 1);
  }
  return g === null ? null : Math.min(2000, Math.max(1, Math.round(g)));
}

function detectSpend(f: string): number | null {
  const MONEY = '(?:€|eur\\b|euros?\\b)';
  const tries: RegExp[] = [
    new RegExp(`(?:panier|ticket|depense|montant|spend|basket|average|avg|moyen\\w*)[^\\d]{0,24}?${NUM}\\s*${MONEY}?`),
    new RegExp(`${NUM}\\s*${MONEY}(?:\\s*(?:de |of |en |in )?(?:panier|ticket|moyen\\w*|average|avg|per (?:customer|client|head|visit)|par (?:client|visite|personne|passage)|each|chacun))?`),
    new RegExp(`${MONEY}\\s*${NUM}`),
  ];
  for (const re of tries) {
    const m = re.exec(f);
    if (!m) continue;
    const n = toNum(m[1]);
    if (Number.isFinite(n) && n > 0 && n <= 500) return Math.round(n * 100) / 100;
  }
  return null;
}

export type Parsed = {
  type: BizType;
  /** False when the sentence named no known business type (the generator then shows a café as an example). */
  typeFound: boolean;
  city: string | null;
  guests: number;
  guestsFound: boolean;
  spend: number;
  spendFound: boolean;
};

export function parseShop(input: string): Parsed {
  const raw = (input ?? '').slice(0, 280);
  const f = fold(raw);
  const found = detectType(f);
  const type: BizType = found ?? 'cafe';
  const g = detectGuests(f);
  const s = detectSpend(f);
  return {
    type,
    typeFound: found !== null,
    city: detectCity(raw),
    guests: g ?? TYPE_DEFAULTS[type].guests,
    guestsFound: g !== null,
    spend: s ?? TYPE_DEFAULTS[type].spend,
    spendFound: s !== null,
  };
}

export type Estimate = {
  /** Revenue per month from customers who come back, without and with Biome. */
  base: number;
  without: number;
  withBiome: number;
  extraMonth: number;
  extraYear: number;
};

/** guests x 30 days x average spend x (65 % - 40 %). The formula is shown to the visitor next to the figure. */
export function estimateExtra(guests: number, spend: number, from = RETURN_WITHOUT, to = RETURN_WITH): Estimate {
  const base = guests * DAYS * spend;
  const without = base * (from / 100);
  const withBiome = base * (to / 100);
  const extraMonth = Math.max(0, Math.round(withBiome - without));
  return { base, without, withBiome, extraMonth, extraYear: extraMonth * 12 };
}

export type Plan = Parsed & {
  slug: PassSlug;
  /** Stamps needed for the reward (from the demo pass of that business type). */
  stamps: number;
  /** Stamps shown on the generated card. */
  filled: number;
  estimate: Estimate;
};

/** Everything the result panel shows, from one sentence. The wording itself lives in the message catalogs. */
export function buildPlan(input: string, stampsByType?: Partial<Record<BizType, number>>): Plan {
  const p = parseShop(input);
  const stamps = stampsByType?.[p.type] ?? DEFAULT_STAMPS[p.type];
  return {
    ...p,
    slug: TYPE_SLUG[p.type],
    stamps,
    filled: Math.max(1, Math.round(stamps * 0.6)),
    estimate: estimateExtra(p.guests, p.spend),
  };
}

/** Mirrors stampsRequired in passes.ts (checked by tests/askBiome.test.ts). */
export const DEFAULT_STAMPS: Record<BizType, number> = {
  cafe: 8, bakery: 8, barber: 8, kebab: 10, pizza: 10, burger: 8, sushi: 8, nails: 8, boba: 8, gelato: 10, flowers: 6, pets: 8,
};

/** The sample shown before anyone types, and without JavaScript. */
export const SAMPLE_INPUT = 'Boulangerie à Esch, 120 clients par jour';
