import { STAMP_NAMES, type StampName } from '@/components/illustration/stamps';

/** Maps the card's icon setting to StampGrid inputs: a library glyph, or the owner's image ('custom'). */
export function stampLook(c: { icon: string | null; stampImage: string | null }): { stamp: StampName; stampImage: string | null } {
  if (c.icon === 'custom' && c.stampImage) return { stamp: 'star', stampImage: c.stampImage };
  const stamp = (STAMP_NAMES as readonly string[]).includes(c.icon ?? '') ? (c.icon as StampName) : 'star';
  return { stamp, stampImage: null };
}
