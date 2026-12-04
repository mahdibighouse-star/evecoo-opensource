import { describe, it, expect } from 'vitest';
import { lowerFirst, readableOn, onWhite, normalizeHex, qrMatrix, POSTER_PX } from '@/lib/poster';
import { passwordStrength } from '@/lib/password';

describe('poster helpers', () => {
  it('lowercases the first letter of a sentence-like reward only', () => {
    expect(lowerFirst('Un café offert')).toBe('un café offert');
    expect(lowerFirst('TV offerte')).toBe('TV offerte');
    expect(lowerFirst('  1 pizza  ')).toBe('1 pizza');
  });
  it('picks a readable foreground', () => {
    expect(readableOn('#6D3BF5')).toBe('#ffffff');
    expect(readableOn('#FFE066')).toBe('#0B1222');
  });
  it('darkens light brand colours for text on white', () => {
    expect(onWhite('#FFE066')).not.toBe('#ffe066');
    expect(onWhite('#6D3BF5')).toBe('#6d3bf5');
  });
  it('normalizes hex', () => {
    expect(normalizeHex('#ABCDEF')).toBe('#abcdef');
    expect(normalizeHex('nope')).toBe('#6d3bf5');
  });
  it('has 300 dpi pixel sizes with the paper aspect', () => {
    expect(Math.abs(POSTER_PX.A5[1] / POSTER_PX.A5[0] - 210 / 148)).toBeLessThan(0.001);
    expect(Math.abs(POSTER_PX.A4[1] / POSTER_PX.A4[0] - 297 / 210)).toBeLessThan(0.001);
    expect(POSTER_PX.A5).toEqual([1748, 2480]);
  });
  it('builds a QR matrix', () => {
    const q = qrMatrix('https://biome.app/join/?id=abc');
    expect(q.size).toBeGreaterThanOrEqual(21);
    expect(q.get(0, 0)).toBe(true);
  });
});

describe('passwordStrength', () => {
  it('rates by length and variety', () => {
    expect(passwordStrength('').level).toBe('empty');
    expect(passwordStrength('abc').level).toBe('weak');
    expect(passwordStrength('password1234').score).toBeLessThanOrEqual(1);
    expect(passwordStrength('Tr0ub4dor&3x').score).toBeGreaterThanOrEqual(3);
    expect(passwordStrength('correct horse battery staple 42!').level).toBe('strong');
  });
});
