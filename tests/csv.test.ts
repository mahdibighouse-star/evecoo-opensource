import { expect, it } from 'vitest';
import { toCsv } from '@/lib/csv';

it('quotes cells and defuses spreadsheet formulas', () => {
  expect(toCsv([['Zoé "Z"', '=HYPERLINK("x")', null, 3]])).toBe('\uFEFF"Zoé ""Z""","\'=HYPERLINK(""x"")","","3"');
});
