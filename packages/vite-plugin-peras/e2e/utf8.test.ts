import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// Decision 0086: a text's bytes are TextEncoder's and the text of bytes a
// fatal TextDecoder's, in an owned module on both allocators and in a managed
// one.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const source = join(root, "bench", "utf8", "round.peras");

interface Module {
  bytes(text: string): number[];
  back(xs: number[]): string | undefined;
  __perasHeap?: { live(): number };
}

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const text = `${code}\n// load ${String(loads)}\n`;
  return (await import(
    `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`
  )) as Module;
}

const texts = ["", "abc", "Éloïse 🌊", "🦉", "a\u0000b", "\ufeffdébut", "\u07ff\u0800\uffff"];
const broken = [
  [0x80],
  [0xc3],
  [0xc0, 0x80],
  [0xe2, 0x82],
  [0xe0, 0x80, 0x80],
  [0xed, 0xa0, 0x80],
  [0xf4, 0x90, 0x80, 0x80],
  [0xff],
  [0x61, 0xe9, 0x62],
];

function check(m: Module): void {
  for (const text of texts) {
    const bytes = [...new TextEncoder().encode(text)];
    expect([...m.bytes(text)], JSON.stringify(text)).toEqual(bytes);
    expect(m.back(bytes)).toBe(text);
  }
  for (const xs of broken) expect(m.back(xs), xs.join()).toBeUndefined();
}

describe("a text and its bytes", () => {
  for (const allocator of ["debug", "tlsf"] as const) {
    it(`go and come back in an owned module, on ${allocator}`, async () => {
      const m = await importCode(moduleCode(await compile(source, { perasc, allocator })));
      check(m);
      expect(m.__perasHeap?.live()).toBe(0);
    });
  }

  it("go and come back in a managed module", async () => {
    const dir = await mkdtemp(join(tmpdir(), "peras-utf8-"));
    try {
      const copy = join(dir, "round.apeiron");
      await writeFile(copy, await readFile(source, "utf8"));
      check(await importCode((await compileManaged(copy, { perasc })).js));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
