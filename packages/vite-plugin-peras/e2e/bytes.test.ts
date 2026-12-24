import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// Decision 0087: bytes only read are the encoder's own in a managed module;
// every other use gives there what it gives in an owned one. And
// `encodeURIComponent` is the engine's in every mode.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

const source = `
struct Held { bytes: Array<u8> }
fn length(xs: Array<u8>): i32 { return xs.length; }
fn given(text: String): Array<u8> { const b = text.toUtf8(); return b; }
fn shown(xs: Array<u8>): String { return xs.map((x) => x.toI32() + 300).map((x) => \`\${x}\`).join(","); }
export fn uses(text: String): Array<String> {
  let pushed = text.toUtf8();
  pushed.push(33);
  let written = text.toUtf8();
  if (written.length > 0) written[0] = 78;
  const lent = text.toUtf8();
  const from = text.toUtf8();
  const named = from;
  const field = text.toUtf8();
  const held = Held(field);
  const whole = text.toUtf8();
  let copied = whole.copy();
  copied.push(7);
  const cut = text.toUtf8();
  let part = cut.slice(0, 2);
  part.push(111);
  let back = given(text);
  back.push(9);
  const read = text.toUtf8();
  let sum = 0;
  for (const b of read) sum += b.toI32();
  for (let i = 0; i < read.length; i++) sum = sum * 3 % 1000003 + read[i].toI32();
  const at = (i: i32) => read[i].toI32();
  if (read.length > 0) sum += at(0);
  return [
    shown(pushed), shown(written), \`\${length(lent)}\`, shown(named), shown(held.bytes),
    shown(copied), shown(part), shown(back),
    \`\${sum} \${read.includes(110)} \${read.indexOf(169)} \${read.toText().unwrapOr("?")}\`,
  ];
}
export fn encoded(text: String): String { return encodeURIComponent(text); }
export fn method(text: String): String { return \`<\${text.encodeURIComponent()}>\`; }
`;

interface Module {
  uses(text: string): string[];
  encoded(text: string): string;
  method(text: string): string;
  __perasHeap?: { live(): number };
}

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode<T>(code: string): Promise<T> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}`;
  return (await import(
    /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as T;
}

/** The source built in the three ways. */
async function modules<T>(text: string): Promise<[string, T][]> {
  const dir = await mkdtemp(join(tmpdir(), "peras-bytes-"));
  try {
    const file = join(dir, "m.peras");
    const managed = join(dir, "m.apeiron");
    await writeFile(file, text);
    await writeFile(managed, text);
    const out: [string, T][] = [];
    for (const allocator of ["debug", "tlsf"] as const) {
      const code = moduleCode(await compile(file, { perasc, allocator }));
      out.push([allocator, await importCode<T>(code)]);
    }
    out.push(["managed", await importCode<T>((await compileManaged(managed, { perasc })).js)]);
    return out;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const texts = [
  "",
  "né",
  "a/b c?d=é&f",
  "🌊 ✨",
  "-_.!~*'()",
  '%"<>#\\^`{|}\n\0\u007f\u0080',
  "x".repeat(999),
];

describe("bytes read, and percent-encoding", () => {
  it("give the same whatever the program does with them", async () => {
    const [first, ...others] = await modules<Module>(source);
    for (const text of texts) {
      const want = first?.[1].uses(text);
      expect(want?.[0]).toBe([...new TextEncoder().encode(text), 33].map((b) => b + 300).join());
      for (const [mode, m] of others) expect(m.uses(text), `${mode} ${text}`).toEqual(want);
    }
  });

  it("encode as the engine does, half a pair as U+FFFD", async () => {
    for (const [mode, m] of await modules<Module>(source)) {
      for (const text of [...texts, "\ud83c", "a\udf0ab"]) {
        const want = encodeURIComponent(text.toWellFormed());
        expect(m.encoded(text), `${mode} ${JSON.stringify(text)}`).toBe(want);
        expect(m.method(text)).toBe(`<${want}>`);
      }
      if (m.__perasHeap) expect(m.__perasHeap.live(), mode).toBe(0);
    }
  });

  it("leave the name to a program that has its own", async () => {
    const own = `fn encodeURIComponent(n: i32): i32 { return n + 1; }
export fn f(n: i32): i32 { return encodeURIComponent(n); }`;
    for (const [mode, m] of await modules<{ f(n: number): number }>(own))
      expect(m.f(4), mode).toBe(5);
  });
});
