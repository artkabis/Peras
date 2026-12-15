// Decision 0076, Plato's cave: the specification, and version A, TypeScript
// as usually written. A flame flickers before five figures; their shadows on
// the wall are drawn at half size, stretched to the wall with a sway of the
// air, blurred by a tent of radius r, and coloured by the fire. Every number
// is an integer, so every version gives the same pixels, bit for bit.
// Written as a canvas filter is usually written: one byte a value
// (Uint8ClampedArray), x and y loops, each tap's index clamped with
// Math.min and Math.max, the colour written a byte at a time into the
// ImageData's bytes. Kept as written once the protocol is registered.

export const W = 480;
export const H = 270;
export const SW = 240;
export const SH = 135;

/** lowbias32 (Wellons, 2018) of an integer. */
export function hash(n: number): number {
  let h = Math.imul(n, 374761393);
  h ^= h >>> 16;
  h = Math.imul(h, 2146121005);
  h ^= h >>> 15;
  h = Math.imul(h, -2073254261);
  h ^= h >>> 16;
  return h;
}

/** A triangle wave of period 2p, from 0 to p; x is never negative. */
export function tri(x: number, p: number): number {
  return Math.abs((x % (2 * p)) - p);
}

function inside(x: number, y: number, cx: number, cy: number, rx: number, ry: number): boolean {
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx * ry * ry + dy * dy * rx * rx <= rx * rx * ry * ry;
}

export class Cave {
  readonly shadows = new Uint8ClampedArray(SW * SH);
  readonly wall = new Uint8ClampedArray(W * H);
  readonly across = new Uint8ClampedArray(W * H);
  readonly blurred = new Uint8ClampedArray(W * H);
  readonly image = new ImageData(W, H);

  draw(t: number, r: number): void {
    // 1. The fire and the figures, at half size.
    const fx = SW / 2 + tri(t * 5, 6) - 3;
    const fy = SH - 4;
    const flame = 200 + (hash(t * 7 + 3) & 31) - 16;
    const figures: number[][] = [];
    for (let i = 0; i < 5; i++) {
      const hi = hash(i + 1);
      const rx = 12 + ((hi >>> 4) & 7);
      const ry = 34 + ((hi >>> 8) & 15);
      const cx =
        24 + i * 42 + (hi & 15) + tri(t * (1 + ((hi >>> 12) & 3)) + ((hi >>> 16) & 255), 40) - 20;
      const cy = 90;
      figures.push([cx, cy, rx, ry]);
      figures.push([cx, cy - ry - 8 + tri(t * 3 + i * 17, 4), 9, 9]);
    }
    for (let y = 0; y < SH; y++) {
      for (let x = 0; x < SW; x++) {
        const dx = x - fx;
        const dy = y - fy;
        let light = flame - ((dx * dx + dy * dy) >> 7) + (hash(y * SW + x) & 15) - 8;
        light = Math.min(255, Math.max(0, light));
        for (const [cx, cy, rx, ry] of figures) {
          if (inside(x, y, cx!, cy!, rx!, ry!)) {
            light = light >> 2;
            break;
          }
        }
        this.shadows[y * SW + x] = light;
      }
    }
    // 2. The wall: twice the size, each row swayed by the warm air.
    for (let y = 0; y < H; y++) {
      const sway = (tri(y + t * 3, 48) >> 2) - 6;
      for (let x = 0; x < W; x++) {
        const sx = Math.min(SW - 1, Math.max(0, (x + sway) >> 1));
        this.wall[y * W + x] = this.shadows[(y >> 1) * SW + sx]!;
      }
    }
    // 3. The blur, a tent of radius r: across, then down.
    const inv = Math.floor(4194304 / ((r + 1) * (r + 1)));
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          const xx = Math.min(W - 1, Math.max(0, x + k));
          sum += (r + 1 - Math.abs(k)) * this.wall[y * W + xx]!;
        }
        this.across[y * W + x] = (sum * inv + 2097152) >> 22;
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) {
          const yy = Math.min(H - 1, Math.max(0, y + k));
          sum += (r + 1 - Math.abs(k)) * this.across[yy * W + x]!;
        }
        this.blurred[y * W + x] = (sum * inv + 2097152) >> 22;
      }
    }
    // 4. The colour of the fire.
    const data = this.image.data;
    for (let i = 0; i < W * H; i++) {
      const v = this.blurred[i]!;
      data[i * 4] = Math.min(255, (v * 300) >> 8);
      data[i * 4 + 1] = (v * 180) >> 8;
      data[i * 4 + 2] = (v * 90) >> 8;
      data[i * 4 + 3] = 255;
    }
  }
}
