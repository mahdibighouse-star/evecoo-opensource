// Minimal single-page PDF writer: one image XObject stretched over the whole page. No dependencies.
// The image is either a JPEG (DCTDecode, pass the file bytes) or raw RGB samples compressed with zlib (FlateDecode).

export type PdfImage = {
  width: number;
  height: number;
  /** JPEG file bytes for DCTDecode, or zlib-compressed 8-bit RGB rows for FlateDecode. */
  data: Uint8Array;
  filter: 'DCTDecode' | 'FlateDecode';
};

export type PdfOptions = {
  /** Page size in PDF points (1/72 in). */
  widthPt: number;
  heightPt: number;
  image: PdfImage;
  title?: string;
};

const enc = new TextEncoder();
const num = (n: number) => (Math.round(n * 100) / 100).toString();

function utf16Hex(s: string): string {
  let h = 'FEFF';
  for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase();
  return `<${h}>`;
}

export function buildPdf(o: PdfOptions): Uint8Array {
  const { widthPt: w, heightPt: h, image: img } = o;
  const chunks: Uint8Array[] = [];
  let len = 0;
  const push = (b: Uint8Array | string) => {
    const u = typeof b === 'string' ? enc.encode(b) : b;
    chunks.push(u);
    len += u.length;
  };
  const offsets: number[] = [];
  const obj = (n: number, body: string) => {
    offsets[n] = len;
    push(`${n} 0 obj\n${body}\nendobj\n`);
  };

  // Header; the second line (bytes > 127) marks the file as binary for transfer tools.
  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(w)} ${num(h)}] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>`);

  offsets[4] = len;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${img.filter} /Length ${img.data.length} >>\nstream\n`);
  push(img.data);
  push('\nendstream\nendobj\n');

  const content = `q\n${num(w)} 0 0 ${num(h)} 0 0 cm\n/Im0 Do\nQ\n`;
  obj(5, `<< /Length ${enc.encode(content).length} >>\nstream\n${content}endstream`);
  obj(6, `<< /Producer (Biome) /Title ${utf16Hex(o.title ?? 'Biome')} >>`);

  const xrefAt = len;
  let xref = 'xref\n0 7\n0000000000 65535 f \n';
  for (let i = 1; i <= 6; i++) xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(xref);
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const out = new Uint8Array(len);
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

/** Drops the alpha channel of canvas pixel data (RGBA) and returns tightly packed RGB. */
export function rgbaToRgb(rgba: Uint8ClampedArray | Uint8Array): Uint8Array {
  const n = rgba.length / 4;
  const out = new Uint8Array(n * 3);
  for (let i = 0, j = 0, k = 0; i < n; i++, j += 4, k += 3) {
    out[k] = rgba[j];
    out[k + 1] = rgba[j + 1];
    out[k + 2] = rgba[j + 2];
  }
  return out;
}

/** zlib-compresses bytes (the format PDF's FlateDecode expects) with the platform CompressionStream, or null if unsupported. */
export async function deflateZlib(data: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A4 / A5 in PDF points. */
export const PAGE_PT = { A5: [419.53, 595.28], A4: [595.28, 841.89] } as const;
