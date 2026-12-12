import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  const crc = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
function distance(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
const trace = [[.27,.5],[.39,.5],[.45,.38],[.53,.62],[.60,.46],[.65,.50],[.73,.50]];
for (const [name, size, maskable] of [['icon-192',192,false], ['icon-512',512,false], ['icon-maskable-512',512,true]]) {
  const pixels = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = (x + .5) / size, ny = (y + .5) / size;
    const circle = Math.hypot(nx - .5, ny - .5);
    const line = Math.min(...trace.slice(1).map((point, i) => distance(nx, ny, trace[i], point)));
    const color = line < .016 ? [112, 249, 218, 255] : circle < .34 ? [27, 68, 65, 255]
      : circle < .48 || maskable ? [11, 24, 30, 255] : [0, 0, 0, 0];
    pixels.set(color, y * (size * 4 + 1) + 1 + x * 4);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  writeFileSync(`public/${name}.png`, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header), chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]));
}
