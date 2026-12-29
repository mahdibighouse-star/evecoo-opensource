import { STAMP_NAMES, type StampName } from '@/components/illustration/stamps';

/** Ready-made wallpapers (public/wallpapers/<name>.svg, see scripts/gen-wallpapers.mjs); 'none' = plain colour. Mirrors CardAssets::WALLPAPERS. */
export const WALLPAPERS = [
  'waves', 'aurora', 'dunes', 'leaves', 'silk', 'contours', 'zellige', 'scallops', 'terrazzo', 'confetti',
  'sunburst', 'halftone', 'none',
] as const;
export const DEFAULT_WALLPAPER = 'waves';

/** Image URL of the card's wallpaper, or null for a plain card. */
export function wallpaperUrl(name: string | null, image: string | null): string | null {
  if (name === 'none') return null;
  if (name === 'custom' && image) return image;
  return `/wallpapers/${(WALLPAPERS as readonly string[]).includes(name ?? '') ? name : DEFAULT_WALLPAPER}.svg`;
}

export type CardLook = { icon: string | null; stampImage: string | null; wallpaper: string | null; wallpaperImage: string | null };

/** Maps the card's design settings to what the card components draw: a library glyph or the owner's image, and the wallpaper. */
export function stampLook(c: CardLook): { stamp: StampName; stampImage: string | null; wallpaper: string | null } {
  const wallpaper = wallpaperUrl(c.wallpaper, c.wallpaperImage);
  if (c.icon === 'custom' && c.stampImage) return { stamp: 'star', stampImage: c.stampImage, wallpaper };
  const stamp = (STAMP_NAMES as readonly string[]).includes(c.icon ?? '') ? (c.icon as StampName) : 'star';
  return { stamp, stampImage: null, wallpaper };
}
