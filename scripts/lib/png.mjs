// Just enough PNG to read pixels back out of a screenshot: 8-bit,
// non-interlaced, RGB or RGBA, which is what the browser hands us.
import { inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(SIGNATURE))
    throw new Error("Not a PNG buffer.");

  let offset = 8;
  let header = null;
  const data = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR")
      header = {
        width: body.readUInt32BE(0),
        height: body.readUInt32BE(4),
        depth: body[8],
        colorType: body[9],
        interlace: body[12],
      };
    else if (type === "IDAT") data.push(body);
    else if (type === "IEND") break;
    offset += length + 12;
  }
  if (!header) throw new Error("PNG has no IHDR chunk.");
  if (header.depth !== 8 || header.interlace !== 0)
    throw new Error(
      `Unsupported PNG: depth ${header.depth}, interlace ${header.interlace}.`,
    );

  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[header.colorType];
  if (!channels)
    throw new Error(`Unsupported PNG colour type ${header.colorType}.`);

  const { width, height } = header;
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    const prior = y ? pixels.subarray((y - 1) * stride, y * stride) : null;

    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[x - channels] : 0;
      const b = prior ? prior[x] : 0;
      const c = prior && x >= channels ? prior[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[x] = value & 255;
    }
  }
  return { width, height, channels, pixels };
}

// Median colour inside a rect, which shrugs off sprite edges and antialiasing
// far better than an average does.
export function sampleRect(image, { x, y, width, height }) {
  const { channels, pixels, width: w, height: h } = image;
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(w, Math.round(x + width));
  const y1 = Math.min(h, Math.round(y + height));
  if (x1 <= x0 || y1 <= y0) return null;

  const reds = [];
  const greens = [];
  const blues = [];
  const stepX = Math.max(1, Math.floor((x1 - x0) / 24));
  const stepY = Math.max(1, Math.floor((y1 - y0) / 12));
  for (let py = y0; py < y1; py += stepY)
    for (let px = x0; px < x1; px += stepX) {
      const i = (py * w + px) * channels;
      reds.push(pixels[i]);
      greens.push(pixels[i + 1]);
      blues.push(pixels[i + 2]);
    }
  if (!reds.length) return null;
  const median = (list) => {
    list.sort((a, b) => a - b);
    return list[list.length >> 1];
  };
  return [median(reds), median(greens), median(blues)];
}
