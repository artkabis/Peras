// Decision 0085: the three generators, each the reference its port in Peras
// is checked against, and the programs R1 to R3.

export interface Generator {
  bits(): number;
  next(): number;
  below(n: number): number;
}

abstract class Base implements Generator {
  abstract bits(): number;
  next(): number {
    return this.bits() / 4294967296;
  }
  below(n: number): number {
    return Math.trunc(this.next() * n);
  }
}

// g1: mulberry32, 32 bits of state.
export class Mulberry32 extends Base {
  a: number;
  constructor(seed: number) {
    super();
    this.a = seed | 0;
  }
  bits(): number {
    this.a = (this.a + 0x6d2b79f5) | 0;
    let t = Math.imul(this.a ^ (this.a >>> 15), this.a | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }
}

// g2: sfc32, 128 bits, one word of them a counter.
export class Sfc32 extends Base {
  a = 0;
  b: number;
  c = 0;
  counter = 1;
  constructor(seed: number) {
    super();
    this.b = seed | 0;
    for (let i = 0; i < 15; i++) this.bits();
  }
  bits(): number {
    const t = (((this.a + this.b) | 0) + this.counter) | 0;
    this.counter = (this.counter + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (((this.c << 21) | (this.c >>> 11)) + t) | 0;
    return t >>> 0;
  }
}

// g3: xoshiro128**, 128 bits, its state filled from the seed by splitmix32.
export class Xoshiro128 extends Base {
  a: number;
  b: number;
  c: number;
  d: number;
  constructor(seed: number) {
    super();
    const word = (k: number): number => {
      let z = (seed + Math.imul(k, 0x9e3779b9)) | 0;
      z = Math.imul(z ^ (z >>> 16), 0x21f0aaad);
      z = Math.imul(z ^ (z >>> 15), 0x735a2d97);
      return z ^ (z >>> 15);
    };
    this.a = word(1);
    this.b = word(2);
    this.c = word(3);
    this.d = word(4);
  }
  bits(): number {
    const x = Math.imul(this.b, 5);
    const out = Math.imul((x << 7) | (x >>> 25), 9) >>> 0;
    const t = this.b << 9;
    this.c ^= this.a;
    this.d ^= this.b;
    this.b ^= this.c;
    this.a ^= this.d;
    this.c ^= t;
    this.d = (this.d << 11) | (this.d >>> 21);
    return out;
  }
}

// R1: draws summed.
export function sum(r: Generator, n: number): number {
  let s = 0;
  for (let i = 0; i < n; i++) s += r.next();
  return s;
}

// R2: a shuffle; what it gives is a digest of the order.
export function shuffle(r: Generator, n: number): number {
  const xs = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = r.below(i + 1);
    const x = xs[i] ?? 0;
    xs[i] = xs[j] ?? 0;
    xs[j] = x;
  }
  let digest = 0;
  for (const x of xs) digest = (Math.imul(digest, 31) + x) | 0;
  return digest;
}

// R3: pi, by the points that fall in the circle.
export function pi(r: Generator, n: number): number {
  let inside = 0;
  for (let i = 0; i < n; i++) {
    const x = r.next();
    const y = r.next();
    if (x * x + y * y < 1) inside++;
  }
  return (4 * inside) / n;
}
