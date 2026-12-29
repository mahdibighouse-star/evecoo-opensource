// Card wallpapers from the photos in design/wallpapers (made with Canva's image generator, black and white). Each photo becomes a
// layer of white (highlights) and black (shadows) with alpha, so it takes the shop's own card colour.
// Writes public/wallpapers/<name>.webp (web card) and php/api/_app/wallpapers/<name>.png (1032x336, Google Wallet banner),
// plus public/wallet-letter/<a-z0-9>.png: the logo Google requires for shops that have not uploaded one (star: other scripts).
// Run: node scripts/gen-wallpapers.mjs   (names mirror lib/card-look.ts and CardAssets::WALLPAPERS)
import { mkdirSync, readdirSync } from 'node:fs';
import sharp from 'sharp';

/** Part of the photo to keep, when not all of it (the flowers stand in a room). */
const CROP = { flowers: { left: 0, top: 210, width: 1130, height: 470 } };
/** Strength of the relief: same for every photo, whatever its own contrast. */
const SPREAD = 0.17, MAX = 0.5;

async function layer(name, w, h) {
  let im = sharp(`design/wallpapers/${name}.jpg`);
  if (CROP[name]) im = im.extract(CROP[name]);
  const px = await sharp(await im.toBuffer()).resize(w, h, { fit: 'cover' }).greyscale().raw().toBuffer();
  let sum = 0, sq = 0;
  for (const v of px) { sum += v; sq += v * v; }
  const mean = sum / px.length, sd = Math.sqrt(sq / px.length - mean * mean) || 1;
  const out = Buffer.alloc(px.length * 4);
  for (let i = 0; i < px.length; i++) {
    const a = ((px[i] - mean) / sd) * SPREAD;
    out.fill(a > 0 ? 255 : 0, i * 4, i * 4 + 3);
    out[i * 4 + 3] = Math.round(Math.min(MAX, Math.abs(a)) * 255);
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } });
}

for (const d of ['public/wallpapers', 'php/api/_app/wallpapers', 'public/wallet-letter']) mkdirSync(d, { recursive: true });
for (const f of readdirSync('design/wallpapers').filter((n) => n.endsWith('.jpg'))) {
  const name = f.slice(0, -4);
  await (await layer(name, 960, 540)).webp({ quality: 40, alphaQuality: 35, effort: 6 }).toFile(`public/wallpapers/${name}.webp`);
  await (await layer(name, 1032, 336)).png({ palette: true, colours: 32 }).toFile(`php/api/_app/wallpapers/${name}.png`);
}
for (const c of 'abcdefghijklmnopqrstuvwxyz0123456789') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="660" height="660"><rect width="660" height="660" fill="#fff"/><text x="330" y="455" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="350" text-anchor="middle" fill="#14182B">${c.toUpperCase()}</text></svg>`;
  await sharp(Buffer.from(svg)).png({ palette: true, colours: 16 }).toFile(`public/wallet-letter/${c}.png`);
}
const star = '<svg xmlns="http://www.w3.org/2000/svg" width="660" height="660"><rect width="660" height="660" fill="#fff"/><path transform="translate(114 104) scale(18)" fill="#14182B" d="m12 2.6 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 16.7 6.4 19.9l1.2-6.3L3 9.2l6.3-.8Z"/></svg>';
await sharp(Buffer.from(star)).png({ palette: true, colours: 16 }).toFile('public/wallet-letter/star.png');
