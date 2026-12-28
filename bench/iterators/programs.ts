// Decision 0094: its programs, as a developer writes them in TypeScript.
interface Row {
  id: number;
  score: number;
  active: boolean;
}

const prices: number[] = [];
const ids: number[] = [];
const few: number[] = [];
const rows: Row[] = [];

export function setup(n: number): number {
  for (let i = 0; i < n; i++) {
    prices.push(((i * 37) % 1001) / 4);
    ids.push((i * 7) % 100003);
  }
  for (let i = 0; i < n / 10; i++) {
    few.push(i % 5000);
    rows.push({ id: i, score: ((i * 37) % 1001) / 4, active: i % 3 !== 0 });
  }
  return prices.length;
}

export function squares(): number {
  return prices.map((x) => x * x).reduce((a, x) => a + x, 0);
}

export function evens(): number {
  return ids
    .filter((x) => x % 2 === 0)
    .map((x) => x * 1.5)
    .reduce((a, x) => a + x, 0);
}

export function maps(): number {
  return prices
    .map((x) => x + 1)
    .map((x) => x * 2)
    .map((x) => x + 3)
    .map((x) => x * 4)
    .map((x) => x + 5)
    .map((x) => x * 6)
    .map((x) => x + 7)
    .reduce((a, x) => a + x, 0);
}

export function filters(): number {
  return prices
    .filter((x) => x > 1)
    .filter((x) => x > 2)
    .filter((x) => x > 3)
    .filter((x) => x > 4)
    .filter((x) => x > 5)
    .filter((x) => x > 6)
    .filter((x) => x > 7).length;
}

export function tags(): number {
  return few.map((x) => "<li>" + x.toString() + "</li>").join("").length;
}

export function named(): number {
  return rows
    .filter((r) => r.active)
    .map((r) => "n" + r.id.toString())
    .join(", ").length;
}

export function kept(): number {
  const dear = prices.filter((x) => x > 100).map((x) => x * 1.2);
  return (dear[dear.length - 1] ?? 0) + dear.length;
}

export function lines(text: string): number {
  const full = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  return full.length + (full[full.length - 1]?.length ?? 0);
}

export function first(): number {
  const found = rows
    .filter((r) => r.active)
    .map((r) => r.id * 2)
    .find((x) => x > (rows.length * 13) / 10);
  return found ?? 0;
}

export function twice(): number {
  const sold = prices.map((x) => x * 1.2).map((x) => x + 3);
  return (sold[sold.length - 1] ?? 0) + sold.length;
}

export function small(): number {
  const window = [3, 1, 4, 1, 5, 9, 2, 6];
  let total = 0;
  for (let r = 0; r < few.length; r++) {
    const least = r % 4;
    total += window
      .filter((x) => x > least)
      .map((x) => x * 2)
      .reduce((a, x) => a + x, 0);
  }
  return total;
}

function even(x: number): boolean {
  return x % 2 === 0;
}

function taxed(x: number): number {
  if (x > 50000) {
    return x * 1.2;
  }
  return x * 1.5;
}

export function called(): number {
  return ids
    .filter((x) => even(x))
    .map((x) => taxed(x))
    .reduce((a, x) => a + x, 0);
}

function stock(): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i < 1000; i++) m.set("k" + i.toString(), i * 0.5);
  return m;
}

export function values(): number {
  const m = stock();
  let total = 0;
  for (let r = 0; r < few.length / 200; r++) {
    for (const v of m.values()) total += v;
  }
  return total;
}

export function keys(): number {
  const m = stock();
  let total = 0;
  for (let r = 0; r < few.length / 1000; r++) {
    total += Array.from(m.keys())
      .filter((k) => k.length > 3)
      .join(",").length;
  }
  return total;
}

export function pairs(): number {
  const m = stock();
  let total = 0;
  for (let r = 0; r < few.length / 200; r++) {
    for (const [k, v] of m) total += v * k.length;
  }
  return total;
}

export function places(): number {
  let total = 0;
  for (const [i, x] of prices.entries()) total += x * (i % 16);
  return total;
}

export function each(): number {
  let total = 0;
  prices.forEach((x, i) => {
    if (x > 200) return;
    total += x * (i % 8);
  });
  return total;
}
