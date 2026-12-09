import { describe, expect, it } from 'vitest';
import { BIZ_TYPES, DEFAULT_STAMPS, TYPE_DEFAULTS, TYPE_SLUG, buildPlan, estimateExtra, fold, parseShop, SAMPLE_INPUT } from '@/components/version2/askBiome';
import { PASS_BY_SLUG } from '@/components/landing/passes';

describe('askBiome: business type', () => {
  it.each([
    ['Boulangerie à Esch, 120 clients par jour', 'bakery'],
    ['boulangerie', 'bakery'],
    ['Pâtisserie du centre', 'bakery'],
    ['I run a small bakery', 'bakery'],
    ['Café à Luxembourg', 'cafe'],
    ['CAFE a Metz', 'cafe'],
    ['coffee shop in Brussels', 'cafe'],
    ['Salon de thé', 'cafe'],
    ['Barbier à Thionville', 'barber'],
    ['barber shop, 14 clients a day', 'barber'],
    ['salon de coiffure', 'barber'],
    ['Kebab à Differdange', 'kebab'],
    ['Döner place', 'kebab'],
    ['pizzeria Roma', 'pizza'],
    ['Smash burger bar', 'burger'],
    ['restaurant japonais', 'sushi'],
    ['onglerie à Liège', 'nails'],
    ['Nail bar', 'nails'],
    ['bubble tea shop', 'boba'],
    ['Glacier à Namur', 'gelato'],
    ['ice cream parlour', 'gelato'],
    ['Fleuriste à Nancy', 'flowers'],
    ['toilettage canin', 'pets'],
    ['dog grooming', 'pets'],
  ])('%s -> %s', (input, type) => {
    const p = parseShop(input);
    expect(p.type).toBe(type);
    expect(p.typeFound).toBe(true);
  });

  it('takes the first business named', () => {
    expect(parseShop('Boulangerie-café à Esch').type).toBe('bakery');
    expect(parseShop('café boulangerie').type).toBe('cafe');
  });

  it('does not match inside another word', () => {
    expect(parseShop('Rapizza').typeFound).toBe(false);
    expect(parseShop('baker street').type).toBe('bakery');
  });

  it('falls back to a café example when nothing is recognised', () => {
    const p = parseShop('Mon super commerce');
    expect(p.typeFound).toBe(false);
    expect(p.type).toBe('cafe');
    expect(p.guests).toBe(TYPE_DEFAULTS.cafe.guests);
  });

  it('copes with empty and very long input', () => {
    expect(parseShop('').typeFound).toBe(false);
    expect(() => parseShop('x'.repeat(5000))).not.toThrow();
  });
});

describe('askBiome: city', () => {
  it.each([
    ['Boulangerie à Esch, 120 clients par jour', 'Esch'],
    ['boulangerie a esch', 'Esch'],
    ['Café à Luxembourg-Ville', 'Luxembourg-Ville'],
    ['Bakery in Esch-sur-Alzette', 'Esch-sur-Alzette'],
    ['barber in Liège, 20 clients', 'Liège'],
    ['Café à Liege', 'Liège'],
    ['Kebab Differdange', 'Differdange'],
    ['Pizzeria près de Metz', 'Metz'],
    ['Fleuriste à Wasserbillig', 'Wasserbillig'],
    ['café à Sainte-Marie-aux-Chênes, 40 clients par jour', 'Sainte-Marie-Aux-Chênes'],
    ['burger at Rodange and 80 customers a day', 'Rodange'],
  ])('%s -> %s', (input, city) => {
    expect(parseShop(input).city).toBe(city);
  });

  it('is null when no city is given', () => {
    expect(parseShop('Boulangerie, 120 clients par jour').city).toBeNull();
    expect(parseShop('a bakery').city).toBeNull();
  });
});

describe('askBiome: guests per day', () => {
  it.each([
    ['Boulangerie à Esch, 120 clients par jour', 120],
    ['120 clients/jour', 120],
    ['120 customers a day', 120],
    ['about 80 customers per day', 80],
    ['environ 45 clients', 45],
    ['350 clients par semaine', 50],
    ['3000 clients par mois', 100],
    ['1.200 clients par jour', 1200],
    ['60 couverts par jour', 60],
    ['15 par jour', 15],
    ['café, 90 visiteurs / jour, panier 5 €', 90],
  ])('%s -> %d', (input, n) => {
    const p = parseShop(input);
    expect(p.guests).toBe(n);
    expect(p.guestsFound).toBe(true);
  });

  it('uses the per-type default when absent', () => {
    for (const t of BIZ_TYPES) {
      const word = { cafe: 'café', bakery: 'boulangerie', barber: 'barbier', kebab: 'kebab', pizza: 'pizza', burger: 'burger', sushi: 'sushi', nails: 'ongles', boba: 'bubble tea', gelato: 'glacier', flowers: 'fleuriste', pets: 'toilettage' }[t];
      const p = parseShop(word);
      expect(p.type).toBe(t);
      expect(p.guests).toBe(TYPE_DEFAULTS[t].guests);
      expect(p.spend).toBe(TYPE_DEFAULTS[t].spend);
      expect(p.guestsFound).toBe(false);
      expect(p.spendFound).toBe(false);
    }
  });

  it('clamps absurd values', () => {
    expect(parseShop('café 99999 clients par jour').guests).toBe(2000);
    expect(parseShop('café 0 clients par jour').guestsFound).toBe(false);
  });
});

describe('askBiome: average spend', () => {
  it.each([
    ['Café, 90 clients par jour, panier moyen 5 €', 5],
    ['café panier 4,50€', 4.5],
    ['coffee shop, avg spend 6.20 EUR', 6.2],
    ['bakery, 100 customers a day, 7 euros each', 7],
    ['barbier 20 clients par jour, 28€', 28],
    ['kebab ticket moyen de 11 euros', 11],
    ['burger average €12', 12],
  ])('%s -> %d', (input, n) => {
    const p = parseShop(input);
    expect(p.spend).toBe(n);
    expect(p.spendFound).toBe(true);
  });

  it('does not mistake the guest count for money', () => {
    const p = parseShop('Boulangerie à Esch, 120 clients par jour');
    expect(p.spendFound).toBe(false);
    expect(p.spend).toBe(TYPE_DEFAULTS.bakery.spend);
  });
});

describe('askBiome: fold', () => {
  it('strips accents, unifies apostrophes and lower-cases', () => {
    expect(fold('  Pâtisserie   à L’Étoile ')).toBe("patisserie a l'etoile");
    expect(fold('Œuf')).toBe('oeuf');
  });
});

describe('askBiome: estimate (same maths as the Problem B calculator, 40 % -> 65 %)', () => {
  it('guests x 30 days x spend x 25 points', () => {
    const e = estimateExtra(120, 6);
    expect(e.base).toBe(21600);
    expect(e.without).toBeCloseTo(8640);
    expect(e.withBiome).toBeCloseTo(14040);
    expect(e.extraMonth).toBe(5400);
    expect(e.extraYear).toBe(64800);
  });
  it('matches the default calculator state (60 guests, 8 EUR)', () => {
    expect(estimateExtra(60, 8).extraMonth).toBe(3600);
  });
});

describe('askBiome: plan', () => {
  it('builds the sample plan', () => {
    const p = buildPlan(SAMPLE_INPUT);
    expect(p.type).toBe('bakery');
    expect(p.slug).toBe('bakehouse');
    expect(p.city).toBe('Esch');
    expect(p.guests).toBe(120);
    expect(p.estimate.extraMonth).toBe(5400);
    expect(p.filled).toBeGreaterThan(0);
    expect(p.filled).toBeLessThan(p.stamps);
  });
  it('maps every type to an existing demo pass with the same stamp count', () => {
    for (const t of BIZ_TYPES) {
      const pass = PASS_BY_SLUG[TYPE_SLUG[t]];
      expect(pass, t).toBeTruthy();
      expect(DEFAULT_STAMPS[t], t).toBe(pass.stampsRequired);
    }
  });
});
