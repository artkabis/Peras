import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// What has the name of a method of JavaScript gives JavaScript's answer, in an
// owned module, on both allocators, and in a managed one, on the values the
// programs drawn at random never drew: NaN, -0, an empty text, a character of
// two UTF-16 units (findings F443 to F447, method M118). Where Peras differs on
// purpose, `differs` says what it gives, and the page "Coming from TypeScript"
// says why.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const source = fileURLToPath(new URL("fixtures/javascript/same.peras", import.meta.url));

type Module = Record<string, (...args: unknown[]) => unknown>;

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}\n`;
  return (await import(
    `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as Module;
}

const TEXTS = [
  "",
  " ",
  "a",
  "abc",
  "Hello World",
  "a,b,,c",
  ",",
  "aaa",
  " \t\n a \r\n",
  "12.5",
  "a$b",
  "\0",
  "日本語",
  "é",
  "👍 ok",
];
/** The characters of a text, as `split("")` gives them in Peras. */
const characters = (s: string): string[] => Array.from(s);
const ASCII = TEXTS.filter((s) => characters(s).every((c) => c < "\x7f"));
const FLOATS = [
  0,
  -0,
  1,
  -1,
  0.5,
  -0.5,
  1.5,
  2.5,
  -2.5,
  1.005,
  0.1 + 0.2,
  1e21,
  1e-7,
  123456789.125,
  5e-324,
  1.7976931348623157e308,
  0.49999999999999994,
  4503599627370495.5,
  NaN,
  Infinity,
  -Infinity,
];
const INTEGERS = [0, 1, -1, 2, 5, -5, 31, 32, 127, 128, 255, -129, 65536, 2147483647, -2147483648];
const LISTS = [
  [],
  [0, -0],
  [-0, 0],
  [NaN, 1],
  [1, NaN, -1],
  [Infinity, -Infinity, 0],
  [3, 1, 2, 10, 9],
];
const WORDS = [[], ["b", "a", "C", "z"], ["10", "9", "1"], ["", " ", "a", "a"], ["é", "e", "f"]];

/** Every pair of a value of `a` and one of `b`. */
const cross = (a: readonly unknown[], b: readonly unknown[]): unknown[][] =>
  a.flatMap((x) => b.map((y) => [x, y]));
const one = (a: readonly unknown[]): unknown[][] => a.map((x) => [x]);

// JavaScript's own, on the same arguments.
const same: [string, (...args: never[]) => unknown, unknown[][]][] = [
  ["upper", (s: string) => s.toUpperCase(), one(ASCII)],
  ["lower", (s: string) => s.toLowerCase(), one(ASCII)],
  ["trimmed", (s: string) => s.trim(), one(TEXTS)],
  ["characters", characters, one(TEXTS)],
  ["parts", (s: string) => s.split(","), one(TEXTS)],
  [
    "replaced",
    (s: string, from: string, to: string) => s.replace(from, () => to),
    TEXTS.flatMap((s) => cross(["", "a", "b,"], ["", "-", "$&"]).map((a) => [s, ...a])),
  ],
  [
    "replacedAll",
    (s: string, from: string, to: string) =>
      from === ""
        ? to +
          characters(s)
            .map((c) => c + to)
            .join("")
        : s.replaceAll(from, () => to),
    TEXTS.flatMap((s) => cross(["", "a", "b,"], ["", "-", "$&"]).map((a) => [s, ...a])),
  ],
  [
    "found",
    (s: string, part: string) => [s.includes(part), s.startsWith(part), s.endsWith(part)],
    cross(TEXTS, ["", "a", "é", "c"]),
  ],
  ["repeated", (s: string, n: number) => s.repeat(n), cross(TEXTS, [0, 1, 3])],
  ["encoded", (s: string) => encodeURIComponent(s), one(TEXTS)],
  ["joined", (xs: string[]) => xs.join("-"), one(WORDS)],
  ["sortedTexts", (xs: string[]) => [...xs].sort(), one(WORDS)],
  ["length", (s: string) => s.length, one(ASCII)],
  ["place", (s: string, part: string) => s.indexOf(part), cross(ASCII, ["", "a", "b", "c"])],
  [
    "sliced",
    (s: string, start: number, end: number) => s.slice(start, end),
    ASCII.flatMap((s) => cross([0, 1, -2, 9], [0, 2, -1, 9]).map((a) => [s, ...a])),
  ],
  [
    "padded",
    (s: string, width: number, fill: string) => s.padStart(width, fill),
    ASCII.flatMap((s) => cross([-1, 0, 5], ["", "0", "ab"]).map((a) => [s, ...a])),
  ],
  [
    "rounded",
    (x: number) => [
      Math.round(x),
      Math.floor(x),
      Math.ceil(x),
      Math.trunc(x),
      Math.sign(x),
      Math.abs(x),
      Math.sqrt(x),
      Math.cbrt(x),
    ],
    one(FLOATS),
  ],
  [
    "functions",
    (x: number) => [
      Math.sin(x),
      Math.cos(x),
      Math.tan(x),
      Math.asin(x),
      Math.acos(x),
      Math.atan(x),
      Math.sinh(x),
      Math.cosh(x),
      Math.tanh(x),
      Math.asinh(x),
      Math.acosh(x),
      Math.atanh(x),
      Math.exp(x),
      Math.expm1(x),
      Math.log(x),
      Math.log1p(x),
      Math.log2(x),
      Math.log10(x),
    ],
    one(FLOATS),
  ],
  [
    "pairs",
    (x: number, y: number) => [
      Math.min(x, y),
      Math.max(x, y),
      Math.pow(x, y),
      Math.atan2(x, y),
      x % y,
      x / y,
    ],
    cross(FLOATS, FLOATS),
  ],
  [
    "written",
    (x: number) => [
      Math.min(x, 0),
      Math.max(x, 0),
      Math.min(x, -0),
      Math.max(x, 1),
      Math.min(Math.max(x, 0), 1),
    ],
    one(FLOATS),
  ],
  ["texts", (x: number) => [String(x), String(x), x.toFixed(2), x.toFixed(0)], one(FLOATS)],
  [
    "compared",
    (x: number, y: number) => [
      x === y,
      x !== y,
      x < y,
      x <= y,
      Number.isNaN(x),
      Number.isFinite(x),
    ],
    cross(FLOATS, FLOATS),
  ],
  ["sorted", (xs: number[]) => [...new Float64Array(xs).sort()], one(LISTS)],
  ["holds", (xs: number[], x: number) => xs.includes(x), cross(LISTS, [0, -0, 1, NaN, 7])],
  ["placeOf", (xs: number[], x: number) => xs.indexOf(x), cross(LISTS, [0, -0, 1, NaN, 7])],
  ["extremes", (xs: number[]) => [Math.min(...xs), Math.max(...xs)], one(LISTS)],
  [
    "capped",
    (xs: number[], most: number) => xs.map((x) => Math.min(x, most)),
    cross(LISTS, [0, -0, 2, NaN]),
  ],
  ["alike", (xs: number[]) => xs.every((x) => Object.is(x, x) && !Number.isNaN(x)), one(LISTS)],
  [
    "shifts",
    (a: number, n: number) => [a << n, a >> n, ~a, a & n, a | n, a ^ n],
    cross(INTEGERS, INTEGERS),
  ],
  ["unsignedShift", (a: number, n: number) => a >>> n, cross(INTEGERS, INTEGERS)],
  // An integer has no -0, and `/` keeps the whole part.
  [
    "divided",
    (a: number, b: number) => [Math.trunc(a / b) + 0, (a % b) + 0],
    cross(
      INTEGERS.filter((a) => a !== -2147483648),
      INTEGERS.filter((b) => b !== 0),
    ),
  ],
  ["multiplied", (a: number, b: number) => Math.imul(a, b), cross(INTEGERS, INTEGERS)],
  [
    "narrowed",
    (a: number) => [(a << 24) >> 24, a & 0xff, (a << 16) >> 16, a & 0xffff],
    one(INTEGERS),
  ],
  [
    "counted",
    (words: string[]) => {
      const counts = new Map<string, number>();
      for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
      counts.delete("a");
      counts.set("a", 0);
      return [...counts].map(([word, count]) => `${word}:${String(count)}`);
    },
    one(WORDS),
  ],
];

// Where Peras does not give JavaScript's answer, the one it gives, in both
// modes: letters and blanks are ASCII's, a text put in is taken as it is and
// goes between characters, never inside one, and `hypot` is the root of the sum
// of the squares.
const differs: [string, unknown[], unknown, unknown][] = [
  ["upper", ["é"], "é", "É"],
  ["lower", ["É"], "É", "é"],
  ["trimmed", ["\u00a0x\u00a0"], "\u00a0x\u00a0", "x"],
  ["characters", ["👍"], ["👍"], ["\ud83d", "\udc4d"]],
  ["replaced", ["a", "a", "$&$&"], "$&$&", "aa"],
  ["replacedAll", ["👍", "", "-"], "-👍-", "-\ud83d-\udc4d-"],
  // Where JavaScript throws, an answer: `repeat` of less than nothing, and half
  // an emoji.
  ["repeated", ["a", -1], "", "RangeError"],
  ["encoded", ["\ud83d"], "%EF%BF%BD", "URIError"],
  ["far", [0.5, 3], 3.0413812651491097, 3.0413812651491092],
  ["far", [1e200, 1e200], Infinity, 1.414213562373095e200],
];
// By bytes in an owned module, by UTF-16 units, as JavaScript, in a managed one.
const byBytes: [string, unknown[], unknown, unknown][] = [
  ["length", ["é"], 2, 1],
  ["place", ["éa", "a"], 2, 1],
  ["sliced", ["éa", 0, 2], "é", "éa"],
  ["padded", ["é", 3, "-"], "-é", "--é"],
];

/** Every answer that is not the one wanted, `Object.is` telling -0 from 0. */
function check(m: Module, managed: boolean): void {
  const wrong: string[] = [];
  const text = (x: unknown): string =>
    JSON.stringify(x, (_, v: unknown) =>
      typeof v === "number" ? (Object.is(v, -0) ? "-0" : String(v)) : v,
    );
  const compare = (name: string, args: unknown[], want: unknown): void => {
    const got = text(m[name]?.(...structuredClone(args)));
    if (got !== text(want)) wrong.push(`${name}${text(args)}: ${got}, not ${text(want)}`);
  };
  for (const [name, js, calls] of same) {
    for (const args of calls) compare(name, args, js(...(structuredClone(args) as never[])));
  }
  for (const [name, args, want] of differs) compare(name, args, want);
  for (const [name, args, bytes, units] of byBytes) compare(name, args, managed ? units : bytes);
  expect(wrong).toEqual([]);
}

describe("the methods JavaScript has too", () => {
  for (const allocator of ["debug", "tlsf"] as const) {
    it(`give JavaScript's answers in an owned module, on ${allocator}`, async () => {
      check(await importCode(moduleCode(await compile(source, { perasc, allocator }))), false);
    });

    it(`give JavaScript's answers in a managed module, on ${allocator}`, async () => {
      const dir = await mkdtemp(join(tmpdir(), "peras-javascript-"));
      try {
        const copy = join(dir, "same.apeiron");
        await writeFile(copy, await readFile(source, "utf8"));
        check(await importCode((await compileManaged(copy, { perasc, allocator })).js), true);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  }

  it("differ from JavaScript's where the page says so", () => {
    // What this table calls JavaScript's answer is asked of JavaScript.
    expect("é".toUpperCase()).toBe("É");
    expect("\u00a0x\u00a0".trim()).toBe("x");
    expect("a".replace("a", "$&$&")).toBe("aa");
    expect(Math.hypot(0.5, 3)).toBe(3.0413812651491092);
    expect(() => "a".repeat(-1)).toThrow(RangeError);
    expect(() => encodeURIComponent("\ud83d")).toThrow(URIError);
    for (const [name, args, given, javascript] of differs) {
      expect(given, `${name}(${JSON.stringify(args)})`).not.toEqual(javascript);
    }
  });
});
