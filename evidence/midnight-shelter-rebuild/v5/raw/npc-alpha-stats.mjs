// Alpha statistics for an 8-bit RGBA PNG (no interlace) or a PAM (from dwebp -pam). Read only.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
function png(buf) {
  let p = 8, w, h, ct, bd, il, idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p); const type = buf.toString('ascii', p + 4, p + 8); const d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; il = d[12]; }
    if (type === 'IDAT') idat.push(d);
    p += 12 + len;
  }
  if (bd !== 8 || ct !== 6 || il !== 0) throw new Error(`unsupported PNG bd=${bd} ct=${ct} il=${il}`);
  const raw = inflateSync(Buffer.concat(idat)); const bpp = 4, stride = w * bpp; const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]; const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y > 0 ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + x] = v & 255;
    }
  }
  return { w, h, px: out };
}
function pam(buf) {
  const end = buf.indexOf('ENDHDR\n') + 7; const hdr = buf.toString('ascii', 0, end);
  const w = Number(/WIDTH (\d+)/.exec(hdr)[1]), h = Number(/HEIGHT (\d+)/.exec(hdr)[1]), d = Number(/DEPTH (\d+)/.exec(hdr)[1]);
  if (d !== 4) throw new Error('PAM depth ' + d);
  return { w, h, px: buf.subarray(end) };
}
const f = process.argv[2]; const buf = readFileSync(f);
const { w, h, px } = f.endsWith('.png') ? png(buf) : pam(buf);
let opaque = 0, clear = 0, partial = 0, edgeOpaque = 0, edgeTotal = 0, minX = w, minY = h, maxX = -1, maxY = -1, cornerA = [];
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const a = px[(y * w + x) * 4 + 3];
  if (a === 255) opaque++; else if (a === 0) clear++; else partial++;
  if (a > 0) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  if (x === 0 || y === 0 || x === w - 1 || y === h - 1) { edgeTotal++; if (a > 16) edgeOpaque++; }
}
for (const [x, y] of [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]]) cornerA.push(px[(y * w + x) * 4 + 3]);
const n = w * h;
console.log(JSON.stringify({ file: f.split('/').pop(), width: w, height: h, opaquePct: +(100 * opaque / n).toFixed(2), transparentPct: +(100 * clear / n).toFixed(2), partialPct: +(100 * partial / n).toFixed(2), borderPixelsAlphaOver16Pct: +(100 * edgeOpaque / edgeTotal).toFixed(2), cornerAlpha: cornerA, visibleBBox: [minX, minY, maxX, maxY] }));
const hist = new Array(9).fill(0);
for (let i = 3; i < px.length; i += 4) hist[Math.min(8, px[i] >> 5)]++;
let mx = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > mx) mx = px[i];
console.log(JSON.stringify({ alphaHistogramBy32: hist.map(v => +(100 * v / n).toFixed(2)), maxAlpha: mx }));
