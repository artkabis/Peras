/* eslint-disable @typescript-eslint/no-non-null-assertion --
   every index is inside its array, and a check would slow what is timed */
// One step of gravity in JavaScript written for speed, typed arrays and plain
// loops: the same arithmetic as universe.peras, to time one beside the other.

function columns(
  re: Float32Array,
  im: Float32Array,
  cosine: Float32Array,
  sine: Float32Array,
  n: number,
  way: number,
): void {
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      for (let x = 0; x < n; x++) {
        const a = i * n + x;
        const b = j * n + x;
        const r = re[a]!;
        const m = im[a]!;
        re[a] = re[b]!;
        im[a] = im[b]!;
        re[b] = r;
        im[b] = m;
      }
    }
    let bit = n >> 1;
    while (bit > 0 && (j & bit) !== 0) {
      j -= bit;
      bit >>= 1;
    }
    j += bit;
  }
  for (let half = 1; half < n; half *= 2) {
    const step = n / (2 * half);
    for (let k = 0; k < half; k++) {
      const c = cosine[k * step]!;
      const s = sine[k * step]! * way;
      for (let i = k; i < n; i += 2 * half) {
        const a = i * n;
        const b = (i + half) * n;
        for (let x = 0; x < n; x++) {
          const br = re[b + x]!;
          const bi = im[b + x]!;
          const tr = br * c - bi * s;
          const ti = br * s + bi * c;
          const ar = re[a + x]!;
          const ai = im[a + x]!;
          re[a + x] = ar + tr;
          im[a + x] = ai + ti;
          re[b + x] = ar - tr;
          im[b + x] = ai - ti;
        }
      }
    }
  }
}

export function fourier(
  re: Float32Array,
  im: Float32Array,
  br: Float32Array,
  bi: Float32Array,
  cosine: Float32Array,
  sine: Float32Array,
  n: number,
  way: number,
): void {
  const plane = n * n;
  for (let z = 0; z < n; z++) {
    const base = z * plane;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        br[x * n + y] = re[base + y * n + x]!;
        bi[x * n + y] = im[base + y * n + x]!;
      }
    columns(br, bi, cosine, sine, n, way);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        re[base + y * n + x] = br[x * n + y]!;
        im[base + y * n + x] = bi[x * n + y]!;
      }
    // A view of the plane itself: no copy, where Peras copies.
    columns(re.subarray(base, base + plane), im.subarray(base, base + plane), cosine, sine, n, way);
  }
  for (let y = 0; y < n; y++) {
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        br[z * n + x] = re[z * plane + y * n + x]!;
        bi[z * n + x] = im[z * plane + y * n + x]!;
      }
    columns(br, bi, cosine, sine, n, way);
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        re[z * plane + y * n + x] = br[z * n + x]!;
        im[z * plane + y * n + x] = bi[z * n + x]!;
      }
  }
}

export function deposit(
  x: Float32Array,
  y: Float32Array,
  z: Float32Array,
  rho: Float32Array,
  im: Float32Array,
  count: number,
  n: number,
): void {
  rho.fill(-1);
  im.fill(0);
  const mean = (n * n * n) / count;
  const mask = n - 1;
  for (let i = 0; i < count; i++) {
    const ix = x[i]! | 0;
    const iy = y[i]! | 0;
    const iz = z[i]! | 0;
    const fx = x[i]! - ix;
    const fy = y[i]! - iy;
    const fz = z[i]! - iz;
    const x0 = ix & mask;
    const x1 = (ix + 1) & mask;
    const y0 = (iy & mask) * n;
    const y1 = ((iy + 1) & mask) * n;
    const z0 = (iz & mask) * n * n;
    const z1 = ((iz + 1) & mask) * n * n;
    const w1 = fz * mean;
    const w0 = mean - w1;
    const a = w0 * (1 - fy);
    const b = w0 * fy;
    const c = w1 * (1 - fy);
    const d = w1 * fy;
    const g = 1 - fx;
    rho[z0 + y0 + x0]! += a * g;
    rho[z0 + y0 + x1]! += a * fx;
    rho[z0 + y1 + x0]! += b * g;
    rho[z0 + y1 + x1]! += b * fx;
    rho[z1 + y0 + x0]! += c * g;
    rho[z1 + y0 + x1]! += c * fx;
    rho[z1 + y1 + x0]! += d * g;
    rho[z1 + y1 + x1]! += d * fx;
  }
}

export function potential(re: Float32Array, im: Float32Array, n: number, a: number): void {
  const factor = (-1.5 * 0.3111) / a / (n * n * n);
  const s2 = new Float64Array(n);
  for (let i = 0; i < n; i++) s2[i] = (2 * Math.sin((Math.PI * i) / n)) ** 2;
  let at = 0;
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++) {
      const zy = s2[z]! + s2[y]!;
      for (let x = 0; x < n; x++) {
        const g = at > 0 ? factor / (zy + s2[x]!) : 0;
        re[at]! *= g;
        im[at]! *= g;
        at++;
      }
    }
}

export function pull(
  phi: Float32Array,
  gx: Float32Array,
  gy: Float32Array,
  gz: Float32Array,
  n: number,
): void {
  const mask = n - 1;
  for (let z = 0; z < n; z++) {
    const z0 = z * n * n;
    const zp = ((z + 1) & mask) * n * n;
    const zm = ((z - 1) & mask) * n * n;
    for (let y = 0; y < n; y++) {
      const y0 = y * n;
      const yp = ((y + 1) & mask) * n;
      const ym = ((y - 1) & mask) * n;
      for (let x = 0; x < n; x++) {
        const at = z0 + y0 + x;
        gx[at] = 0.5 * (phi[z0 + y0 + ((x - 1) & mask)]! - phi[z0 + y0 + ((x + 1) & mask)]!);
        gy[at] = 0.5 * (phi[z0 + ym + x]! - phi[z0 + yp + x]!);
        gz[at] = 0.5 * (phi[zm + y0 + x]! - phi[zp + y0 + x]!);
      }
    }
  }
}

export function move(
  x: Float32Array,
  y: Float32Array,
  z: Float32Array,
  px: Float32Array,
  py: Float32Array,
  pz: Float32Array,
  gx: Float32Array,
  gy: Float32Array,
  gz: Float32Array,
  count: number,
  n: number,
  kick: number,
  drift: number,
): void {
  const mask = n - 1;
  const wrap = (v: number): number => (v < 0 ? v + n : v >= n ? v - n : v);
  for (let i = 0; i < count; i++) {
    const ix = x[i]! | 0;
    const iy = y[i]! | 0;
    const iz = z[i]! | 0;
    const fx = x[i]! - ix;
    const fy = y[i]! - iy;
    const fz = z[i]! - iz;
    const x0 = ix & mask;
    const x1 = (ix + 1) & mask;
    const y0 = (iy & mask) * n;
    const y1 = ((iy + 1) & mask) * n;
    const z0 = (iz & mask) * n * n;
    const z1 = ((iz + 1) & mask) * n * n;
    const g = 1 - fx;
    const a = (1 - fz) * (1 - fy);
    const b = (1 - fz) * fy;
    const c = fz * (1 - fy);
    const d = fz * fy;
    const w0 = a * g;
    const w1 = a * fx;
    const w2 = b * g;
    const w3 = b * fx;
    const w4 = c * g;
    const w5 = c * fx;
    const w6 = d * g;
    const w7 = d * fx;
    const i0 = z0 + y0;
    const i1 = z0 + y1;
    const i2 = z1 + y0;
    const i3 = z1 + y1;
    px[i]! +=
      kick *
      (gx[i0 + x0]! * w0 +
        gx[i0 + x1]! * w1 +
        gx[i1 + x0]! * w2 +
        gx[i1 + x1]! * w3 +
        gx[i2 + x0]! * w4 +
        gx[i2 + x1]! * w5 +
        gx[i3 + x0]! * w6 +
        gx[i3 + x1]! * w7);
    py[i]! +=
      kick *
      (gy[i0 + x0]! * w0 +
        gy[i0 + x1]! * w1 +
        gy[i1 + x0]! * w2 +
        gy[i1 + x1]! * w3 +
        gy[i2 + x0]! * w4 +
        gy[i2 + x1]! * w5 +
        gy[i3 + x0]! * w6 +
        gy[i3 + x1]! * w7);
    pz[i]! +=
      kick *
      (gz[i0 + x0]! * w0 +
        gz[i0 + x1]! * w1 +
        gz[i1 + x0]! * w2 +
        gz[i1 + x1]! * w3 +
        gz[i2 + x0]! * w4 +
        gz[i2 + x1]! * w5 +
        gz[i3 + x0]! * w6 +
        gz[i3 + x1]! * w7);
    x[i] = wrap(x[i]! + px[i]! * drift);
    y[i] = wrap(y[i]! + py[i]! * drift);
    z[i] = wrap(z[i]! + pz[i]! * drift);
  }
}
