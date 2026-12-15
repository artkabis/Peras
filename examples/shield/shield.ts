// The Shield of Achilles in TypeScript, as usually written: the same scene as
// shield.peras, function by function, for the demo's comparison. Its tiles
// are kept by the page in a Map with no limit, as a developer does first.

interface Color {
  r: number;
  g: number;
  b: number;
}

function hash(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)) | 0;
  h = h ^ ((h >> 16) & 65535);
  h = Math.imul(h, 2146121005);
  h = h ^ ((h >> 15) & 131071);
  h = Math.imul(h, -2073254261);
  h = h ^ ((h >> 16) & 65535);
  return h;
}

const unit = (h: number): number => (h & 16777215) / 16777216;

function noise(x: number, y: number, seed: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const tx = x - fx;
  const ty = y - fy;
  const ux = tx * tx * (3 - 2 * tx);
  const uy = ty * ty * (3 - 2 * ty);
  const a = unit(hash(fx, fy, seed));
  const b = unit(hash(fx + 1, fy, seed));
  const c = unit(hash(fx, fy + 1, seed));
  const d = unit(hash(fx + 1, fy + 1, seed));
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let k = 0; k < octaves; k++) {
    sum += amp * noise(x * f, y * f, seed + k);
    f *= 2;
    amp *= 0.5;
  }
  return sum;
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (c: number): number => (c < 0 ? 0 : c > 1 ? 1 : c);
const byte = (c: number): number => Math.floor(clamp(c) * 255 + 0.5);

function band(v: number, at: number, w: number): number {
  const d = Math.abs(v - at) / w;
  return d >= 1 ? 0 : 1 - d * d;
}

function gold(x: number, y: number): Color {
  const light = clamp(0.75 - 0.9 * (x + y));
  return { r: mix(0.62, 1, light), g: mix(0.42, 0.86, light), b: mix(0.12, 0.42, light) };
}

function letter(x: number, y: number): boolean {
  const top = y > -0.05 && y < -0.034 && Math.abs(x) < 0.056;
  const legs = y >= -0.034 && y < 0.05 && Math.abs(x) > 0.022 && Math.abs(x) < 0.038;
  return top || legs;
}

function earth(x: number, y: number, r: number, octaves: number): Color {
  if (letter(x, y)) return gold(x * 8, y * 8);
  if (r > 0.112) return gold(x * 3, y * 3);
  const land = fbm(x * 18 + 3, y * 18 + 7, 3, octaves);
  if (land > 0.52) {
    const t = clamp((land - 0.52) * 4);
    return { r: mix(0.36, 0.62, t), g: mix(0.5, 0.52, t), b: mix(0.22, 0.3, t) };
  }
  const depth = clamp((0.52 - land) * 3);
  return { r: mix(0.16, 0.04, depth), g: mix(0.42, 0.18, depth), b: mix(0.6, 0.42, depth) };
}

const radii = [0.21, 0.33, 0.47];
const holes = [0.6, 2.4, -1.9];
const bodies: Color[] = [
  { r: 0.9, g: 0.92, b: 1 },
  { r: 0.86, g: 0.88, b: 0.94 },
  { r: 1, g: 0.86, b: 0.42 },
];

function heavens(x: number, y: number, r: number, octaves: number): Color {
  const mist = fbm(x * 6, y * 6, 11, octaves);
  let c: Color = { r: 0.03 + 0.06 * mist, g: 0.04 + 0.07 * mist, b: 0.1 + 0.12 * mist };
  for (let i = 0; i < 3; i++) {
    const at = radii[i] ?? 0;
    const ring = band(r, at, 0.022);
    if (ring > 0) {
      const flame = fbm(x * 30 + i * 5, y * 30, 21 + i, octaves);
      const heat = clamp(ring * (0.55 + 0.9 * flame));
      c = { r: mix(c.r, 1, heat), g: mix(c.g, 0.32 + 0.5 * heat, heat), b: mix(c.b, 0.05, heat) };
      const hole = holes[i] ?? 0;
      const dx = x - at * Math.cos(hole);
      const dy = y - at * Math.sin(hole);
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 0.03) {
        const glow = clamp(1 - d / 0.03);
        const b = bodies[i] ?? c;
        c = { r: mix(c.r, b.r, glow), g: mix(c.g, b.g, glow), b: mix(c.b, b.b, glow) };
      }
    }
  }
  return c;
}

function apeiron(x: number, y: number, r: number, octaves: number, level: number): Color {
  const turn = 2.6 * Math.log(r);
  const u = x * Math.cos(turn) - y * Math.sin(turn);
  const v = x * Math.sin(turn) + y * Math.cos(turn);
  const q = fbm(u * 4, v * 4, 31, octaves);
  const n = fbm(u * 3 + q * 2, v * 3 + q * 1.5, 41, octaves);
  const t = clamp((n - 0.28) * 2.2);
  let c: Color = { r: mix(0.05, 0.62, t * t), g: mix(0.03, 0.2, t), b: mix(0.14, 0.5, t) };
  const fold = 1 - Math.abs(2 * fbm(u * 24 + q * 3, v * 24, 45, octaves) - 1);
  const thread = clamp((fold - 0.72) * 4) * clamp((r - 0.56) * 2.6);
  c = {
    r: mix(c.r, 0.98, 0.55 * thread),
    g: mix(c.g, 0.55, 0.55 * thread),
    b: mix(c.b, 0.86, 0.55 * thread),
  };
  const dense = clamp((n - 0.62) * 5) * clamp((r - 0.6) * 3);
  c = { r: mix(c.r, 1, dense), g: mix(c.g, 0.78, dense), b: mix(c.b, 0.42, dense) };
  let f = 24;
  for (let k = 0; k <= level; k++) {
    const gx = Math.floor(x * f);
    const gy = Math.floor(y * f);
    if (unit(hash(gx, gy, 97 + k)) > 0.93) {
      const sx = gx + 0.5 + 0.3 * (unit(hash(gx, gy, 7)) - 0.5);
      const sy = gy + 0.5 + 0.3 * (unit(hash(gx, gy, 8)) - 0.5);
      const dx = x * f - sx;
      const dy = y * f - sy;
      const shine = clamp(1 - Math.sqrt(dx * dx + dy * dy) * 6);
      c = { r: mix(c.r, 1, shine), g: mix(c.g, 0.96, shine), b: mix(c.b, 0.9, shine) };
    }
    f *= 2;
  }
  return c;
}

function ocean(x: number, y: number, r: number, octaves: number): Color {
  if (r < 0.946 || r > 0.994) return gold(x * 2, y * 2);
  const v = (r - 0.946) / 0.048;
  const swell = Math.sin(v * 18 + fbm(x * 20, y * 20, 51, octaves) * 6);
  const wave = 0.5 + 0.35 * swell + 0.3 * (fbm(x * 70, y * 70, 61, octaves) - 0.5);
  const crest = clamp((wave - 0.62) * 5);
  return { r: mix(0.04, 0.82, crest), g: mix(0.28, 0.94, crest), b: mix(0.36, 0.96, crest) };
}

function forge(x: number, y: number, octaves: number): Color {
  const n = fbm(x * 3, y * 3, 71, octaves);
  return { r: 0.05 + 0.05 * n, g: 0.04 + 0.035 * n, b: 0.035 + 0.02 * n };
}

function point(x: number, y: number, octaves: number, level: number): Color {
  const r = Math.sqrt(x * x + y * y);
  if (r > 1) return forge(x, y, octaves);
  if (r > 0.94) return ocean(x, y, r, octaves);
  if (r > 0.56) return apeiron(x, y, r, octaves, level);
  if (r > 0.12) return heavens(x, y, r, octaves);
  return earth(x, y, r, octaves);
}

/** One tile of `side` × `side` pixels, as RGBA words, into a new array. */
export function tile(
  side: number,
  x0: number,
  y0: number,
  step: number,
  level: number,
): Uint32Array {
  const pixels = new Uint32Array(side * side);
  const octaves = 5 + level;
  for (let py = 0; py < side; py++) {
    const y = y0 + (py + 0.5) * step;
    for (let px = 0; px < side; px++) {
      const x = x0 + (px + 0.5) * step;
      const c = point(x, y, octaves, level);
      pixels[py * side + px] =
        (byte(c.r) | (byte(c.g) << 8) | (byte(c.b) << 16) | (255 << 24)) >>> 0;
    }
  }
  return pixels;
}
