// The land over the collider of examples/infinities, cut as ground.peras cuts
// it, in TypeScript written for speed: flat typed arrays made once, no object
// and no closure in a loop, every number rounded to 32 bits where Peras's is.

const SIDE = 1024;
const ROW = SIDE + 1;
const STEP = 2;
const UNIT = 0.25;
const SEA = 405;
const f = Math.fround;

export interface Cut {
  corners: Float32Array;
  faces: Uint32Array;
}

let picture: Uint8Array = new Uint8Array(0);
let high: Float32Array = new Float32Array(0);
let off: Float32Array = new Float32Array(0);
let names: Int32Array = new Int32Array(0);
let corners: Float32Array = new Float32Array(0);
let faces: Uint32Array = new Uint32Array(0);
let [cornerCount, faceCount] = [0, 0];

function over(x: number, y: number): number {
  return UNIT * picture[Math.min(y, SIDE - 1) * SIDE + Math.min(x, SIDE - 1)]!;
}
function under(x: number, y: number): number {
  const i = Math.min(x >> 2, 254);
  const j = Math.min(y >> 2, 254);
  const u = Math.min((x - 4 * i) / 4, 1);
  const v = Math.min((y - 4 * j) / 4, 1);
  const at = (SIDE + j) * SIDE + i;
  const top = picture[at]! * (1 - u) + picture[at + 1]! * u;
  const low = picture[at + SIDE]! * (1 - u) + picture[at + SIDE + 1]! * u;
  return SEA + UNIT * (top * (1 - v) + low * v);
}
function care(x: number, y: number, px: number, py: number): number {
  const dx = f(x - px);
  const dy = f(y - py);
  return f(1 / f(0.5 + f(f(0.0075) * f(Math.sqrt(f(f(dx * dx) + f(dy * dy)))))));
}
function wrong(m: number, span: number, inner: number, to: number): void {
  const a = high[m - span]!;
  const b = high[m + span]!;
  off[m] = Math.max(f(f(Math.abs(f(f(f(a + b) * 0.5) - high[m]!))) * to), inner);
}
function inside(x: number, y: number): number {
  return x < 0 || y < 0 || x > SIDE || y > SIDE ? 0 : off[y * ROW + x]!;
}
function measured(px: number, py: number): void {
  for (let s = 1; s < SIDE; s *= 2) {
    const half = s >> 1;
    for (let y = 0; y <= SIDE; y += s) {
      const level = (y / s) % 2 === 0;
      const span = level ? s : s * ROW;
      for (let x = level ? s : 0; x <= SIDE; x += 2 * s) {
        let inner = 0;
        if (half > 0)
          inner = Math.max(
            inside(x - half, y - half),
            inside(x + half, y - half),
            inside(x - half, y + half),
            inside(x + half, y + half),
          );
        wrong(y * ROW + x, span, inner, care(x, y, px, py));
      }
    }
    for (let y = s; y < SIDE; y += 2 * s)
      for (let x = s; x < SIDE; x += 2 * s) {
        const m = y * ROW + x;
        const inner = Math.max(off[m - s]!, off[m + s]!, off[m - s * ROW]!, off[m + s * ROW]!);
        const across = ((x - s) / (2 * s)) % 2 === ((y - s) / (2 * s)) % 2;
        wrong(m, across ? s * ROW + s : s * ROW - s, inner, care(x, y, px, py));
      }
  }
}
function named(x: number, y: number): number {
  const at = y * ROW + x;
  const known = names[at]!;
  if (known >= 0) return known;
  const name = cornerCount++;
  names[at] = name;
  corners[4 * name] = x;
  corners[4 * name + 1] = y;
  return name;
}
function cut(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void {
  const mx = (ax + bx) >> 1;
  const my = (ay + by) >> 1;
  if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && off[my * ROW + mx]! > 1) {
    cut(cx, cy, ax, ay, mx, my);
    cut(bx, by, cx, cy, mx, my);
    return;
  }
  const at = 3 * faceCount++;
  faces[at] = named(ax, ay);
  faces[at + 1] = named(bx, by);
  faces[at + 2] = named(cx, cy);
}

export function ground(
  given: Uint8Array,
  east: number,
  north: number,
  toEast: number,
  toNorth: number,
): Cut {
  picture = given;
  high = new Float32Array(ROW * ROW);
  off = new Float32Array(ROW * ROW);
  names = new Int32Array(ROW * ROW).fill(-1);
  corners = new Float32Array(4 * 200_000);
  faces = new Uint32Array(3 * 400_000);
  [cornerCount, faceCount] = [0, 0];
  for (let y = 0; y <= SIDE; y++)
    for (let x = 0; x <= SIDE; x++) high[y * ROW + x] = under(x, y) + over(x, y);
  const half = SIDE / 2;
  measured(half + Math.trunc((toEast - east) / STEP), half - Math.trunc((toNorth - north) / STEP));
  cut(0, 0, SIDE, SIDE, SIDE, 0);
  cut(SIDE, SIDE, 0, 0, 0, SIDE);
  for (let i = 0; i < cornerCount; i++) {
    const x = corners[4 * i]!;
    const y = corners[4 * i + 1]!;
    corners[4 * i] = east + STEP * (x - half);
    corners[4 * i + 1] = north - STEP * (y - half);
    corners[4 * i + 2] = under(x, y);
    corners[4 * i + 3] = over(x, y);
  }
  return { corners: corners.slice(0, 4 * cornerCount), faces: faces.slice(0, 3 * faceCount) };
}
