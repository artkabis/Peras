// Decision 0088, P1 to P5, as a TypeScript developer writes them.
const prices: number[] = [];
const ids: number[] = [];
const left: number[] = [];
const right: number[] = [];

export function setup(n: number): number {
  for (let i = 0; i < n; i++) {
    prices.push(((i * 37) % 1001) / 4);
    ids.push(i + 1 < n ? i + 1 : i);
  }
  for (let i = 0; i < 40000; i++) {
    left.push(i % 7);
    right.push(i % 11);
  }
  return prices.length;
}

export function weighted(n: number): number {
  const out = prices.map((x, i) => x * ((i % 16) + 1));
  return (out[n - 1] ?? 0) + out.length;
}

export function fixed(n: number): number {
  return ids.findIndex((x, i) => x === i) + n;
}

export function third(n: number): number {
  const kept = ids.filter((x, i) => i % 3 === 0 && x < n);
  return kept[kept.length - 1] ?? 0;
}

export function zeros(n: number): number {
  const grid = new Array<number>(n).fill(0);
  grid[1] = 5;
  return (grid[n - 1] ?? 0) + grid[1] + grid.length;
}

export function flags(n: number): number {
  const prime = new Array<boolean>(n).fill(true);
  prime[1] = false;
  return prime[n - 1] ? prime.length : 0;
}

export function squares(n: number): number {
  const table = Array.from({ length: n }, (_, i) => ((i % 1000) * (i % 1000)) % 97);
  return (table[n - 1] ?? 0) + table.length;
}

export function names(n: number): number {
  const all = Array.from({ length: n / 10 }, (_, i) => `k${String(i)}`);
  return (all[all.length - 1] ?? "").length + all.length;
}

export function small(n: number): number {
  let sum = 0;
  for (let k = 0; k < n / 10; k++) {
    const row = new Array<number>(16).fill(0);
    row[k % 16] = k % 9;
    sum += (row[k % 5] ?? 0) + row.length;
  }
  return sum;
}

export function product(n: number): number {
  let trace = 0;
  for (let i = 0; i < 200; i++) {
    for (let j = 0; j < 200; j++) {
      let cell = 0;
      for (let k = 0; k < 200; k++) {
        cell += (left[i * 200 + k] ?? 0) * (right[k * 200 + j] ?? 0);
      }
      trace += cell;
    }
  }
  return trace + n;
}

export function triangle(n: number): number {
  let sum = 0;
  for (let i = 0; i < 1400; i++) {
    for (let j = i; j < 1400; j++) {
      sum = (sum + i * j) % 65521;
    }
  }
  return sum + n;
}
