// Decision 0076, Plato's cave, version B: TypeScript written for speed, from
// the specification (cave-written.ts), the same pixels bit for bit. Planes of
// Int32Array kept across frames and nothing allocated in a frame; the
// figures in a typed array; the pass across with its edges apart, its middle
// without clamps; the pass down as rows added into a row, then the colour
// written as one word over the ImageData's bytes. Shown in full, so that it
// can be bettered (decision 0054, G9).

export const W = 480;
export const H = 270;
export const SW = 240;
export const SH = 135;

/** lowbias32 (Wellons, 2018) of an integer. */
function hash(n: number): number {
  let h = Math.imul(n, 374761393);
  h ^= h >>> 16;
  h = Math.imul(h, 2146121005);
  h ^= h >>> 15;
  h = Math.imul(h, -2073254261);
  h ^= h >>> 16;
  return h;
}

/** A triangle wave of period 2p, from 0 to p; x is never negative. */
function tri(x: number, p: number): number {
  return Math.abs((x % (2 * p)) - p);
}

export class Cave {
  readonly shadows = new Int32Array(SW * SH);
  readonly wall = new Int32Array(W * H);
  readonly across = new Int32Array(W * H);
  readonly sum = new Int32Array(W);
  readonly figures = new Int32Array(40);
  readonly image = new ImageData(W, H);
  readonly words = new Int32Array(this.image.data.buffer);

  draw(t: number, r: number): void {
    const { shadows, wall, across, sum, figures, words } = this;
    // 1. The fire and the figures, at half size.
    const fx = SW / 2 + tri(t * 5, 6) - 3;
    const fy = SH - 4;
    const flame = 200 + (hash(t * 7 + 3) & 31) - 16;
    for (let i = 0; i < 5; i++) {
      const hi = hash(i + 1);
      const rx = 12 + ((hi >>> 4) & 7);
      const ry = 34 + ((hi >>> 8) & 15);
      const cx =
        24 + i * 42 + (hi & 15) + tri(t * (1 + ((hi >>> 12) & 3)) + ((hi >>> 16) & 255), 40) - 20;
      figures.set([cx, 90, rx, ry, cx, 90 - ry - 8 + tri(t * 3 + i * 17, 4), 9, 9], i * 8);
    }
    for (let y = 0; y < SH; y++) {
      const dy = y - fy;
      for (let x = 0; x < SW; x++) {
        const dx = x - fx;
        let light = flame - ((dx * dx + dy * dy) >> 7) + (hash(y * SW + x) & 15) - 8;
        light = light < 0 ? 0 : light > 255 ? 255 : light;
        for (let j = 0; j < 40; j += 4) {
          const ex = x - figures[j]!;
          const ey = y - figures[j + 1]!;
          const rx = figures[j + 2]!;
          const ry = figures[j + 3]!;
          if (ex * ex * ry * ry + ey * ey * rx * rx <= rx * rx * ry * ry) {
            light >>= 2;
            break;
          }
        }
        shadows[y * SW + x] = light;
      }
    }
    // 2. The wall: twice the size, each row swayed by the warm air.
    for (let y = 0; y < H; y++) {
      const sway = (tri(y + t * 3, 48) >> 2) - 6;
      const o = y * W;
      const so = (y >> 1) * SW;
      for (let x = 0; x < W; x++) {
        let sx = (x + sway) >> 1;
        sx = sx < 0 ? 0 : sx > SW - 1 ? SW - 1 : sx;
        wall[o + x] = shadows[so + sx]!;
      }
    }
    // 3. The blur across: the edges clamped, the middle read straight.
    const inv = Math.floor(4194304 / ((r + 1) * (r + 1)));
    for (let y = 0; y < H; y++) {
      const o = y * W;
      for (let x = 0; x < W; x++) {
        let s = 0;
        let w = 1;
        if (x >= r && x + r < W) {
          for (let k = -r; k <= r; k++) {
            s += w * wall[o + x + k]!;
            w += k < 0 ? 1 : -1;
          }
        } else {
          for (let k = -r; k <= r; k++) {
            const xx = x + k < 0 ? 0 : x + k > W - 1 ? W - 1 : x + k;
            s += w * wall[o + xx]!;
            w += k < 0 ? 1 : -1;
          }
        }
        across[o + x] = (s * inv + 2097152) >> 22;
      }
    }
    // 4. The blur down, rows added into a row, then the colour of the fire.
    for (let y = 0; y < H; y++) {
      sum.fill(0);
      let w = 1;
      for (let k = -r; k <= r; k++) {
        const yy = y + k < 0 ? 0 : y + k > H - 1 ? H - 1 : y + k;
        const so = yy * W;
        for (let x = 0; x < W; x++) sum[x] = sum[x]! + w * across[so + x]!;
        w += k < 0 ? 1 : -1;
      }
      const o = y * W;
      for (let x = 0; x < W; x++) {
        const v = (sum[x]! * inv + 2097152) >> 22;
        const red = (v * 300) >> 8;
        words[o + x] =
          (red > 255 ? 255 : red) | (((v * 180) >> 8) << 8) | (((v * 90) >> 8) << 16) | -16777216;
      }
    }
  }
}
