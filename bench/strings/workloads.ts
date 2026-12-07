// Decision 0065: the workloads X1 to X5 in TypeScript, the same work as
// workloads.peras, written for speed as a TypeScript user would.

const routes = new Map<string, number>([
  ["alpha-centauri", 1],
  ["betelgeuse", 2],
  ["cassiopeia-a", 3],
  ["deneb-algedi", 4],
  ["epsilon-eridani", 5],
  ["fomalhaut-b", 6],
  ["gliese-581-g", 7],
  ["hadar-proxima", 8],
  ["étoile-polaire", 9],
  ["véga-de-la-lyre", 10],
  ["bételgeuse-rouge", 11],
  ["aldébaran", 12],
  ["procyon-éclat", 13],
  ["régulus-du-lion", 14],
  ["antarès-écarlate", 15],
  ["fomalhaut-austral", 16],
]);

// X1, keys dispatched.
export function route(key: string): number {
  return routes.get(key) ?? 0;
}

// X2, lines parsed: strict integers, as Peras's parseI32.
const integer = /^[+-]?[0-9]+$/;
const strict = (field: string | undefined): number =>
  field !== undefined && integer.test(field) ? Number(field) | 0 : 0;

export function parse(line: string): number {
  const fields = line.split(",");
  return Math.imul(strict(fields[3]), strict(fields[4]));
}

// X3, labels given back.
export function label(i: number): string {
  return "item-" + "x".repeat(3 + (i % 25));
}

export function labelFr(i: number): string {
  return "étiquette-" + "é".repeat(i % 12);
}

// X4, ASCII letters in capitals, other characters unchanged.
const lower = /[a-z]+/g;
export function shout(text: string): string {
  return text.replace(lower, (s) => s.toUpperCase());
}

// X5, many strings; a length in UTF-8 bytes, as Peras's.
const utf8 = (s: string): number => {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00) {
      n += 4;
      i += 1;
    } else n += 3;
  }
  return n;
};

export function one(key: string): number {
  return utf8(key);
}

export function many(keys: string[]): number {
  let total = 0;
  for (const key of keys) total += utf8(key);
  return total;
}

export function joined(text: string): number {
  let total = 0;
  for (const key of text.split("\n")) total += utf8(key);
  return total;
}
