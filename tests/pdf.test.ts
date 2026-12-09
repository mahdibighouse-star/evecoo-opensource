import { describe, it, expect } from 'vitest';
import zlib from 'node:zlib';
import { buildPdf, rgbaToRgb, deflateZlib, PAGE_PT } from '@/lib/pdf';

const latin = (u: Uint8Array) => Buffer.from(u).toString('latin1');

describe('buildPdf', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
  const pdf = buildPdf({ widthPt: PAGE_PT.A5[0], heightPt: PAGE_PT.A5[1], image: { width: 1748, height: 2480, data: jpeg, filter: 'DCTDecode' }, title: 'Café – Affiche' });
  const text = latin(pdf);

  it('has the PDF header and EOF trailer', () => {
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.endsWith('%%EOF\n')).toBe(true);
    expect(text).toContain('trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>');
  });

  it('startxref points at the xref table and every entry points at its object', () => {
    const sx = Number(/startxref\n(\d+)\n%%EOF/.exec(text)![1]);
    expect(text.slice(sx, sx + 4)).toBe('xref');
    const lines = text.slice(sx).split('\n');
    expect(lines[1]).toBe('0 7');
    expect(lines[2]).toBe('0000000000 65535 f ');
    for (let i = 1; i <= 6; i++) {
      const entry = lines[2 + i];
      expect(entry).toMatch(/^\d{10} 00000 n $/);
      const off = Number(entry.slice(0, 10));
      expect(text.slice(off, off + `${i} 0 obj`.length)).toBe(`${i} 0 obj`);
    }
  });

  it('sizes the page and embeds the image with a correct /Length', () => {
    expect(text).toContain('/MediaBox [0 0 419.53 595.28]');
    expect(text).toContain('/Width 1748 /Height 2480');
    expect(text).toContain('/Filter /DCTDecode');
    const m = /\/Length (\d+) >>\nstream\n/.exec(text.slice(text.indexOf('/Subtype /Image')))!;
    const start = text.indexOf('stream\n', text.indexOf('/Subtype /Image')) + 7;
    expect(Number(m[1])).toBe(jpeg.length);
    expect(Array.from(pdf.slice(start, start + jpeg.length))).toEqual(Array.from(jpeg));
    expect(text.slice(start + jpeg.length, start + jpeg.length + 17)).toBe('\nendstream\nendobj');
  });

  it('draws the image over the full page', () => {
    expect(text).toContain('419.53 0 0 595.28 0 0 cm\n/Im0 Do');
  });

  it('stores the title as UTF-16BE', () => {
    expect(text).toContain('/Title <FEFF');
  });
});

describe('flate path', () => {
  it('rgbaToRgb drops alpha', () => {
    expect(Array.from(rgbaToRgb(new Uint8Array([1, 2, 3, 255, 4, 5, 6, 0])))).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('deflateZlib output is valid zlib', async () => {
    const raw = new Uint8Array(3000).map((_, i) => i % 7);
    const z = await deflateZlib(raw);
    expect(z).not.toBeNull();
    expect(Array.from(zlib.inflateSync(Buffer.from(z!)))).toEqual(Array.from(raw));
  });
});
