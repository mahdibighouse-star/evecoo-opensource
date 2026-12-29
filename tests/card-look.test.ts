import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { WALLPAPERS, wallpaperUrl } from '@/lib/card-look';

it('every wallpaper has its web art, wallet art, server entry and label', () => {
  const php = readFileSync('php/api/_app/src/CardAssets.php', 'utf8').split('const WALLPAPERS')[1].split('];')[0];
  expect([...php.matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...WALLPAPERS]);
  for (const n of WALLPAPERS) {
    for (const l of ['fr', 'en']) expect(JSON.parse(readFileSync(`messages/${l}.json`, 'utf8'))[`dashboard.card.wallpapers.${n}`]).toBeTruthy();
    if (n === 'none') continue;
    expect(existsSync(`public${wallpaperUrl(n, null)}`)).toBe(true);
    expect(existsSync(`php/api/_app/wallpapers/${n}.png`)).toBe(true);
  }
});

it('picks the photo, the default or nothing', () => {
  expect(wallpaperUrl('custom', 'data:x')).toBe('data:x');
  expect(wallpaperUrl('custom', null)).toBe('/wallpapers/waves.webp');
  expect(wallpaperUrl(null, null)).toBe('/wallpapers/waves.webp');
  expect(wallpaperUrl('none', 'data:x')).toBeNull();
});
