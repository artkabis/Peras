// Turns of three-dimensional space: matrices of nine numbers by columns, and
// the shortest way from one turn to another.

export type Vec3 = [number, number, number];
export type Mat3 = number[];

/** Rotation by angles about x, y and z, in that order. */
export function turned(x: number, y: number, z: number): Mat3 {
  const [a, b] = [Math.cos(x), Math.sin(x)];
  const [c, d] = [Math.cos(y), Math.sin(y)];
  const [e, f] = [Math.cos(z), Math.sin(z)];
  return [
    c * e,
    a * f + b * d * e,
    b * f - a * d * e,
    -c * f,
    a * e - b * d * f,
    b * e + a * d * f,
    d,
    -b * c,
    a * c,
  ];
}
/** The small turn that leads from one to another: its axis, as long as its
 * angle. */
export function spun(from: Mat3, to: Mat3): Vec3 {
  const d = times(to, back(from));
  const at = (row: number, column: number): number => d[3 * column + row] ?? 0;
  return [(at(2, 1) - at(1, 2)) / 2, (at(0, 2) - at(2, 0)) / 2, (at(1, 0) - at(0, 1)) / 2];
}
export const times = (a: Mat3, b: Mat3): Mat3 =>
  Array.from({ length: 9 }, (_, i) => {
    const [row, column] = [i % 3, 3 * Math.floor(i / 3)];
    return (
      (a[row] ?? 0) * (b[column] ?? 0) +
      (a[row + 3] ?? 0) * (b[column + 1] ?? 0) +
      (a[row + 6] ?? 0) * (b[column + 2] ?? 0)
    );
  });
export const back = (m: Mat3): Mat3 => [0, 3, 6, 1, 4, 7, 2, 5, 8].map((i) => m[i] ?? 0);
export const scaled = (m: Mat3, by: number): Mat3 => m.map((v) => v * by);
export const applied = (m: Mat3, [x, y, z]: Vec3): Vec3 => [
  (m[0] ?? 0) * x + (m[3] ?? 0) * y + (m[6] ?? 0) * z,
  (m[1] ?? 0) * x + (m[4] ?? 0) * y + (m[7] ?? 0) * z,
  (m[2] ?? 0) * x + (m[5] ?? 0) * y + (m[8] ?? 0) * z,
];
/** The turn that sees along `forward`, with `up` upward. */
export function facing(forward: Vec3, up: Vec3): Mat3 {
  const f = unit(forward);
  const r = unit(cross(up, f));
  const u = cross(f, r);
  return [r[0], u[0], f[0], r[1], u[1], f[1], r[2], u[2], f[2]];
}
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const plus = (a: Vec3, b: Vec3, by = 1): Vec3 => [
  a[0] + b[0] * by,
  a[1] + b[1] * by,
  a[2] + b[2] * by,
];
export function unit(a: Vec3): Vec3 {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

type Quat = [number, number, number, number];
function asQuat(m: Mat3): Quat {
  const [a = 1, b = 0, c = 0, d = 0, e = 1, f = 0, g = 0, h = 0, i = 1] = m;
  const t = a + e + i;
  if (t > 0) {
    const s = 0.5 / Math.sqrt(t + 1);
    return [0.25 / s, (f - h) * s, (g - c) * s, (b - d) * s];
  }
  if (a > e && a > i) {
    const s = 2 * Math.sqrt(1 + a - e - i);
    return [(f - h) / s, 0.25 * s, (d + b) / s, (g + c) / s];
  }
  if (e > i) {
    const s = 2 * Math.sqrt(1 + e - a - i);
    return [(g - c) / s, (d + b) / s, 0.25 * s, (h + f) / s];
  }
  const s = 2 * Math.sqrt(1 + i - a - e);
  return [(b - d) / s, (g + c) / s, (h + f) / s, 0.25 * s];
}
function asMat([w, x, y, z]: Quat): Mat3 {
  return [
    1 - 2 * (y * y + z * z),
    2 * (x * y + w * z),
    2 * (x * z - w * y),
    2 * (x * y - w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z + w * x),
    2 * (x * z + w * y),
    2 * (y * z - w * x),
    1 - 2 * (x * x + y * y),
  ];
}
/** The turn a part `t` of the way from `a` to `b`. */
export function between(a: Mat3, b: Mat3, t: number): Mat3 {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const p = asQuat(a);
  let q = asQuat(b);
  let near = p.reduce((sum, v, i) => sum + v * (q[i] ?? 0), 0);
  if (near < 0) {
    near = -near;
    q = q.map((v) => -v) as Quat;
  }
  const angle = Math.acos(Math.min(1, near));
  const [i, j] =
    angle < 1e-4
      ? [1 - t, t]
      : [Math.sin((1 - t) * angle) / Math.sin(angle), Math.sin(t * angle) / Math.sin(angle)];
  const mixed = p.map((v, k) => v * i + (q[k] ?? 0) * j);
  const long = Math.hypot(...mixed);
  return asMat(mixed.map((v) => v / long) as Quat);
}

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const mixed = (a: Vec3, b: Vec3, t: number): Vec3 => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A value that passes through points along the ring, with no corner. */
export const curve =
  (...points: [number, number][]) =>
  (x: number): number => {
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i] ?? [0, 0];
      const [x0, y0] = points[i - 1] ?? [0, 0];
      if (x <= x1) return mix(y0, y1, smooth(x0, x1, x));
    }
    return points.at(-1)?.[1] ?? 0;
  };
