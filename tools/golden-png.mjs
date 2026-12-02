// The PNG side of tools/golden.mjs and tools/golden-hub.mjs: Chrome's canvas PNGs read to RGBA and written back,
// an image's hash, and two images compared pixel by pixel.
import { createHash } from 'node:crypto'
import zlib from 'node:zlib'

// ---- PNG: 8-bit RGB or RGBA, not interlaced (what Chrome's canvas writes), to RGBA and back ----
export function readPng(buf) {
  let p = 8, w, h, type, idat = []
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len)
    if (kind === 'IHDR') {
      ;[w, h, type] = [d.readUInt32BE(0), d.readUInt32BE(4), d[9]]
      if (d[8] !== 8 || (type !== 2 && type !== 6) || d[12]) throw new Error('unsupported PNG')
    } else if (kind === 'IDAT') idat.push(d)
    p += 12 + len
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = type === 6 ? 4 : 3, stride = w * bpp
  const px = Buffer.alloc(stride * h), out = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0
      const c = x >= bpp && y ? px[row - stride + x - bpp] : 0
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c)
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]
      px[row + x] = (raw[src + x] + pred) & 255
    }
  }
  for (let i = 0; i < w * h; i++) {
    for (let k = 0; k < bpp; k++) out[i * 4 + k] = px[i * bpp + k]
    if (bpp === 3) out[i * 4 + 3] = 255
  }
  return { w, h, data: out }
}
export function writePng({ w, h, data }) {
  const chunk = (kind, d) => {
    const len = Buffer.alloc(4), crc = Buffer.alloc(4), body = Buffer.concat([Buffer.from(kind, 'latin1'), d])
    len.writeUInt32BE(d.length)
    crc.writeUInt32BE(zlib.crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13), raw = Buffer.alloc((w * 4 + 1) * h)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr.set([8, 6, 0, 0, 0], 8)
  for (let y = 0; y < h; y++) data.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
export const hashOf = img => createHash('sha256').update(`${img.w}x${img.h}:`).update(img.data).digest('hex')
// Pixels of b that differ from a by more than n in a channel, and the diff image: those red, the rest b dimmed to grey.
// rects: ruled rectangles in b's px, [x0, y0, x1, y1]; a differing pixel in one is counted in ruled[k] instead (blue).
export function compare(a, b, n, rects = []) {
  if (a.w !== b.w || a.h !== b.h) return { count: b.w * b.h, size: `${a.w}x${a.h} → ${b.w}x${b.h}`, diff: null }
  const out = Buffer.alloc(b.data.length), ruled = rects.map(() => 0)
  let count = 0
  for (let i = 0; i < b.data.length; i += 4) {
    let off = false
    for (let k = 0; k < 4; k++) if (Math.abs(a.data[i + k] - b.data[i + k]) > n) off = true
    const x = (i / 4) % b.w, y = Math.floor(i / 4 / b.w),
      r = off ? rects.findIndex(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1) : -1
    if (r >= 0) { ruled[r]++; out.set([0, 120, 255, 255], i) }
    else if (off) { count++; out.set([255, 0, 0, 255], i) }
    else {
      const g = Math.round((b.data[i] + b.data[i + 1] + b.data[i + 2]) / 9)
      out.set([g, g, g, b.data[i + 3] ? 255 : 0], i)
    }
  }
  return { count, ruled, diff: count ? { w: b.w, h: b.h, data: out } : null }
}
