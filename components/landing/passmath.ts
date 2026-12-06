/** Pure helpers behind WalletPass v2: progress maths, tiers, short card id, colour picking. */

export const clampStamps = (k: number, n: number) => Math.max(0, Math.min(Math.floor(k) || 0, Math.max(0, n)));
/** 0..1 */
export const progressRatio = (k: number, n: number) => (n <= 0 ? 0 : clampStamps(k, n) / n);
export const stampsLeft = (k: number, n: number) => Math.max(0, n - clampStamps(k, n));
export const isRewardReady = (k: number, n: number) => n > 0 && clampStamps(k, n) >= n;

export type TierId = 'new' | 'bronze' | 'silver' | 'gold';
/** Lifetime visits needed for each tier, ascending. */
export const TIER_STEPS: readonly { id: TierId; min: number }[] = [
  { id: 'new', min: 0 },
  { id: 'bronze', min: 3 },
  { id: 'silver', min: 10 },
  { id: 'gold', min: 25 },
];
export function tierFor(visits: number): TierId {
  let cur: TierId = 'new';
  for (const s of TIER_STEPS) if (visits >= s.min) cur = s.id;
  return cur;
}

/** "3F9A-C21D" from any opaque id. */
export function shortCardId(id: string): string {
  const a = id.replace(/[^a-z0-9]/gi, '').toUpperCase().padEnd(8, '0').slice(0, 8);
  return `${a.slice(0, 4)}-${a.slice(4)}`;
}

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const contrastRatio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** White or near-black, whichever reads better on `hex` (white for non-#rrggbb input). */
export function inkOn(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return '#FFFFFF';
  return contrastRatio('#FFFFFF', hex) >= contrastRatio('#1C1B19', hex) ? '#FFFFFF' : '#1C1B19';
}
