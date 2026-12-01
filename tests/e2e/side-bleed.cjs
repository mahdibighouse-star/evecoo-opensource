// Playwright check: no violet (the fixed .atmo glow) may show in the outer columns of any section at any scroll position.
// Run:  NODE_PATH=/opt/node22/lib/node_modules node tests/e2e/side-bleed.cjs [baseUrl] [urls,comma,separated] [WxH,WxH]   (serve dist/public_html first)
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8140';
const WIDTHS = (process.argv[4] ? process.argv[4].split(',').map((x) => x.split('x').map(Number)) : [[1280, 800], [1440, 900], [1920, 1080], [2560, 1300], [390, 844]]);
const URLS = (process.argv[3] || '/,/?all=b').split(',');
const COLS = 4; // columns sampled at each edge

// A light pixel with a clear blue/violet cast (glow lilac E4DAFF .. BFA8FA) counts. The navy footer is dark; greys have b~g.
// The hero (its glow / lilac field is the design), the pinned statement and the 110px violet-to-white fade at the top of
// the logos strip are exempt: every row below that zone must be plain page background at the edges.

(async () => {
  const browser = await chromium.launch();
  const decoder = await (await browser.newContext()).newPage();
  let bad = 0;
  for (const [w, h] of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'no-preference' });
    for (const url of URLS) {
      const page = await ctx.newPage();
      await page.goto(base + url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1600);
      const total = await page.evaluate(() => document.documentElement.scrollHeight);
      const hits = [];
      const zone = () => page.evaluate(() => {
        const bottoms = [...document.querySelectorAll('.hero, .hb-hero, .statement')].map((e) => e.getBoundingClientRect().bottom + scrollY);
        const logos = document.querySelector('.logos');
        if (document.querySelector('.hb') && logos) bottoms.push(logos.getBoundingClientRect().top + scrollY + 120);
        return Math.max(0, ...bottoms);
      });
      const step = Math.round(h * 0.45);
      for (let y = 0; y < total; y += step) {
        await page.evaluate((y) => scrollTo(0, y), y);
        await page.waitForTimeout(60);
        const z = await zone();
        const minRow = Math.max(0, Math.ceil(z - y));
        if (minRow >= h) continue;
        const found = [];
        for (const [x0, side] of [[0, 'left'], [w - COLS, 'right']]) {
          // only the edge strip below the exempt zone is captured: far cheaper than a full viewport per step
          const png = (await page.screenshot({ clip: { x: x0, y: minRow, width: COLS, height: h - minRow } })).toString('base64');
          const row = await decoder.evaluate(async (b64) => {
            const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
            const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
            const x = c.getContext('2d'); x.drawImage(img, 0, 0);
            const d = x.getImageData(0, 0, img.width, img.height).data;
            for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; if ((r + g + b) / 3 > 150 && b - g >= 26 && b > r) return { row: Math.floor(i / 4 / img.width), rgb: [r, g, b] }; }
            return null;
          }, png);
          if (row) found.push({ side, row: row.row + minRow, rgb: row.rgb });
        }
        if (found.length) {
          const where = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('section,footer,header,nav') || e).className || e.tagName : '?'; }, [found[0].side === 'left' ? 1 : w - 2, Math.min(h - 1, found[0].row)]);
          hits.push({ y, zone: Math.round(z), ...found[0], where: String(where).slice(0, 60) });
        }
      }
      const tag = `${w}x${h} ${url}`;
      if (hits.length) { bad += hits.length; console.log('FAIL', tag, JSON.stringify(hits.slice(0, 4)), hits.length > 4 ? `(+${hits.length - 4})` : ''); }
      else console.log('ok  ', tag, `(${Math.ceil(total / step)} samples)`);
      await page.close();
    }
    await ctx.close();
  }
  await browser.close();
  process.exit(bad ? 1 : 0);
})();
