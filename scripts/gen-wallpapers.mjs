// Card wallpapers: white/black shapes with alpha, so each one takes the shop's own card colour.
// Writes public/wallpapers/<name>.svg (web card) and php/api/_app/wallpapers/<name>.png (1032x336, Google Wallet banner),
// plus public/wallet-letter/<a-z0-9>.png: the logo Google requires for shops that have not uploaded one (star: other scripts).
// Run: node scripts/gen-wallpapers.mjs   (names mirror lib/card-look.ts and CardAssets::WALLPAPERS)
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const S = 1000;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const r = (a, b) => a + rnd() * (b - a);
const f = (n) => +n.toFixed(1);
const W = (a) => `fill="#fff" fill-opacity="${a}"`;
const B = (a) => `fill="#000" fill-opacity="${a}"`;
const line = (a, w) => `fill="none" stroke="#fff" stroke-opacity="${a}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const each = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const wave = (y, amp, len, ph) => {
  let d = `M-50 ${f(y + Math.sin(ph) * amp)}`;
  for (let x = -50; x <= S + 50; x += 25) d += `L${x} ${f(y + Math.sin((x / len) * 2 * Math.PI + ph) * amp + Math.sin((x / len) * Math.PI + ph * 2) * amp * 0.45)}`;
  return d;
};

const art = {
  waves: () => each(9, (i) => `<path d="${wave(70 + i * 115, 46, 760, i * 0.75)}V1100H-50Z" ${i % 2 ? B(0.075) : W(0.085)}/>`),
  aurora: () => `<defs>${[['w', '#fff'], ['k', '#000']].map(([id, c]) => `<radialGradient id="${id}">${each(9, (i) => `<stop offset="${f(i * 12.5)}%" stop-color="${c}" stop-opacity="${((0.46 * (1 + Math.cos((i / 8) * Math.PI))) / 2).toFixed(3)}"/>`)}</radialGradient>`).join('')}</defs>`
    + [[180, 330, 480, 250, -24, 'w'], [820, 470, 520, 230, -30, 'w'], [540, 720, 560, 230, 18, 'k'], [640, 90, 500, 220, 8, 'k'], [150, 930, 520, 230, -12, 'w']]
      .map(([x, y, a, b, t, c]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" transform="rotate(${t} ${x} ${y})" fill="url(#${c})"/>`).join(''),
  contours: () => [[250, 420, 13], [800, 640, 12], [620, 60, 8]].map(([cx, cy, n], k) => each(n, (i) => {
    const R = 26 + i * 34; let d = '';
    for (let a = 0; a <= 72; a++) { const t = (a / 72) * 2 * Math.PI; const q = R * (1 + 0.16 * Math.sin(3 * t + k) + 0.09 * Math.sin(5 * t + k * 2 + i * 0.12)); d += `${a ? 'L' : 'M'}${f(cx + q * 1.25 * Math.cos(t))} ${f(cy + q * Math.sin(t))}`; }
    return `<path d="${d}Z" ${line(f((0.3 - i * 0.014) * 100) / 100, i % 4 ? 2 : 4)}/>`;
  })).join(''),
  sunburst: () => each(18, (i) => { const a = (i / 18) * 2 * Math.PI, b = a + Math.PI / 18; const p = (t) => `${f(500 + 1100 * Math.cos(t))} ${f(620 + 1100 * Math.sin(t))}`; return `<path d="M500 620L${p(a)}L${p(b)}Z" ${W(0.13)}/>`; })
    + `<circle cx="500" cy="620" r="150" ${W(0.12)}/><circle cx="500" cy="620" r="105" ${W(0.14)}/>`,
  scallops: () => { let o = ''; for (let y = 18; y >= -1; y--) for (let x = -1; x < 9; x++) { const cx = x * 125 + (y % 2 ? 62.5 : 0), cy = 1000 - y * 62.5 + 60; o += `<circle cx="${cx}" cy="${cy}" r="60" ${line(0.3, 3)}/><circle cx="${cx}" cy="${cy}" r="41" ${line(0.22, 3)}/><circle cx="${cx}" cy="${cy}" r="21" ${W(0.16)}/>`; } return o; },
  zellige: () => { let o = ''; const T = 125; for (let y = 0; y <= 8; y++) for (let x = 0; x <= 8; x++) { const cx = x * T, cy = y * T; let d = ''; for (let i = 0; i < 16; i++) { const R = i % 2 ? 35 : 50, t = (i / 16) * 2 * Math.PI; d += `${i ? 'L' : 'M'}${f(cx + R * Math.cos(t))} ${f(cy + R * Math.sin(t))}`; } o += `<path d="${d}Z" ${W((x + y) % 2 ? 0.17 : 0.09)}/><path d="${d}Z" ${line(0.3, 2.5)}/><circle cx="${cx}" cy="${cy}" r="13" ${B(0.16)}/><path d="M${cx + 62.5} ${cy + 36}L${cx + 89} ${cy + 62.5}L${cx + 62.5} ${cy + 89}L${cx + 36} ${cy + 62.5}Z" ${B(0.12)}/>`; } return o; },
  terrazzo: () => { let o = ''; for (let gy = 0; gy < 11; gy++) for (let gx = 0; gx < 11; gx++) { const cx = gx * 95 + r(0, 60), cy = gy * 95 + r(0, 60), R = r(11, 34), n = 5 + Math.floor(rnd() * 3), t0 = r(0, 6); let d = ''; for (let i = 0; i < n; i++) { const t = t0 + (i / n) * 2 * Math.PI, q = R * r(0.65, 1.15); d += `${i ? 'L' : 'M'}${f(cx + q * Math.cos(t))} ${f(cy + q * Math.sin(t))}`; } const k = rnd(); o += `<path d="${d}Z" stroke-linejoin="round" ${k < 0.4 ? W(0.26) : k < 0.72 ? W(0.13) : B(0.17)}/>`; } return o; },
  leaves: () => { let o = ''; const leaf = (x, y, s, a, op) => { let l = ''; for (let i = 0; i < 8; i++) { const yy = -30 - i * 34, len = 118 - i * 11; for (const m of [-1, 1]) l += `<path d="M0 ${yy}Q${m * len * 0.55} ${yy - 52} ${m * len} ${yy - 44}Q${m * len * 0.6} ${yy + 6} 0 ${yy + 12}Z"/>`; } return `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})" ${op}><path d="M-3 40L0 -320L3 40Z"/>${l}</g>`; };
    [[60, 480, 1.25, 38, W(0.15)], [960, 420, 1.3, -48, W(0.13)], [430, 620, 1.05, 8, B(0.13)], [760, 860, 1.2, 32, W(0.12)], [180, 1010, 1.3, -14, W(0.13)], [560, 1100, 1.1, -34, B(0.13)], [520, 250, 0.95, -28, W(0.11)], [980, 1080, 1.1, -20, W(0.12)], [250, 210, 0.8, 68, B(0.12)]].forEach((a) => { o += leaf(...a); }); return o; },
  dunes: () => `<circle cx="745" cy="415" r="92" ${W(0.3)}/><circle cx="745" cy="415" r="140" ${W(0.1)}/>`
    + `<path d="M-10 560Q180 400 370 520T760 500T1010 560V1010H-10Z" ${W(0.13)}/><path d="M-10 640Q240 500 480 620T1010 570V1010H-10Z" ${B(0.13)}/><path d="M-10 740Q300 590 600 720T1010 690V1010H-10Z" ${W(0.12)}/><path d="M-10 860Q260 730 560 840T1010 800V1010H-10Z" ${B(0.15)}/>`
    + [[130, 380], [300, 350], [460, 400], [930, 350], [560, 90], [190, 130], [830, 190], [370, 220]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" ${W(0.5)}/>`).join(''),
  halftone: () => { let o = ''; for (let y = 0; y <= 25; y++) for (let x = 0; x <= 25; x++) { const px = x * 40 + (y % 2 ? 20 : 0), py = y * 40, v = Math.sin(px / 210 + py / 330) * 0.5 + 0.5; const q = 2 + v * v * 15; o += `<circle cx="${px}" cy="${py}" r="${f(q)}" ${W(0.2)}/>`; } return o; },
  confetti: () => { let o = ''; for (let gy = 0; gy < 10; gy++) for (let gx = 0; gx < 10; gx++) { const x = f(gx * 105 + r(0, 70)), y = f(gy * 105 + r(0, 70)), a = f(r(0, 180)), k = Math.floor(rnd() * 5); o += `<g transform="translate(${x} ${y}) rotate(${a})">${[`<rect x="-5" y="-22" width="10" height="44" rx="5" ${W(0.3)}/>`, `<circle r="10" ${W(0.24)}/>`, `<path d="M-26 0Q-13 -20 0 0T26 0" ${line(0.34, 6)}/>`, `<circle r="13" ${line(0.3, 5)}/>`, `<rect x="-12" y="-12" width="24" height="24" rx="5" ${B(0.18)}/>`][k]}</g>`; } return o; },
  silk: () => each(34, (i) => { const y = -260 + i * 42; return `<path d="M-20 ${y + 230}C260 ${y - 70 + i * 6} 480 ${y + 470 - i * 7} 1020 ${y + 60}" ${line(f((0.1 + 0.22 * Math.abs(Math.sin(i * 0.33))) * 100) / 100, i % 3 ? 2 : 5)}/>`; }),
};

for (const d of ['public/wallpapers', 'php/api/_app/wallpapers', 'public/wallet-letter']) mkdirSync(d, { recursive: true });
for (const [name, fn] of Object.entries(art)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" preserveAspectRatio="xMidYMid slice">${fn()}</svg>`;
  writeFileSync(`public/wallpapers/${name}.svg`, svg);
  await sharp(Buffer.from(svg), { density: 110 }).resize(1032, 1032).extract({ left: 0, top: 348, width: 1032, height: 336 }).png({ palette: true, quality: 90 }).toFile(`php/api/_app/wallpapers/${name}.png`);
}
for (const c of 'abcdefghijklmnopqrstuvwxyz0123456789') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="660" height="660"><rect width="660" height="660" fill="#fff"/><text x="330" y="455" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="350" text-anchor="middle" fill="#14182B">${c.toUpperCase()}</text></svg>`;
  await sharp(Buffer.from(svg)).png({ palette: true, colours: 16 }).toFile(`public/wallet-letter/${c}.png`);
}
const star = '<svg xmlns="http://www.w3.org/2000/svg" width="660" height="660"><rect width="660" height="660" fill="#fff"/><path transform="translate(114 104) scale(18)" fill="#14182B" d="m12 2.6 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 16.7 6.4 19.9l1.2-6.3L3 9.2l6.3-.8Z"/></svg>';
await sharp(Buffer.from(star)).png({ palette: true, colours: 16 }).toFile('public/wallet-letter/star.png');
