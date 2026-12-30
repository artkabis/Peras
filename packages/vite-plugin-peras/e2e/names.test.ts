import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Finding F400: a name Peras takes and JavaScript does not, or one the
// generated code reads as a global, gave a file no browser could load.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
/** Names JavaScript keeps in a module without reserving them. */
const words = ["arguments", "eval"];
/** Globals the code generated for a module may read. */
const globals =
  "fetch Map Math Object Promise RangeError Set setTimeout Symbol TextEncoder TypeError Uint8Array undefined URL WebAssembly".split(
    " ",
  );
const names = [...words, ...globals];
/** Functions of these names, then parameters: one cannot hide the other. */
const sources = {
  functions: (name: string) => `export fn ${name}(x: i32): i32 {
  return x + 1;
}
`,
  parameters: (name: string) => `export fn with_${name}(${name}: i32): i32 {
  return ${name} + 2;
}

export fn of_${name}(${name}: Array<i32>, text: String): i32 {
  return ${name}.length + text.split(",").length;
}
`,
};

type Calls = Record<string, (...args: unknown[]) => unknown>;

let folder = "";
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "peras-names-"));
});
afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

/** A module of one function or two a name, built, and its declarations. */
async function load(
  what: keyof typeof sources,
  mode: string,
  allocator: string,
): Promise<{ m: Calls; dts: string }> {
  const file = join(folder, `${what}.${mode}`);
  const out = join(folder, `${mode}-${allocator}`);
  await writeFile(file, names.map(sources[what]).join("\n"));
  await promisify(execFile)(perasc, ["build", file, "--out", out, "--allocator", allocator]);
  const m = (await import(pathToFileURL(join(out, `${what}.js`)).href)) as Calls;
  return { m, dts: await readFile(join(out, `${what}.d.ts`), "utf8") };
}

/** What TypeScript finds wrong in the syntax of declarations. */
function wrong(dts: string): string[] {
  const options = { reportDiagnostics: true, fileName: "names.ts" };
  const { diagnostics = [] } = ts.transpileModule(dts, options);
  return diagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, " "));
}

it("is named as Peras writes it by an error of a debug build", async () => {
  for (const mode of ["peras", "apeiron"]) {
    const { m } = await load("parameters", mode, "debug");
    expect(() => m.with_eval?.(0.5)).toThrow("`eval` is 0.5, which `i32` cannot hold");
  }
});

// Decision 0096: the words are TypeScript's own list, so that none is forgotten.
it("refuses for a name every word TypeScript reserves, but for a field or a method", async () => {
  const { FirstReservedWord, LastReservedWord, FirstFutureReservedWord, LastFutureReservedWord } =
    ts.SyntaxKind;
  const reserved = Object.values(ts.SyntaxKind)
    .filter((kind) => typeof kind === "number")
    .filter(
      (kind) =>
        (kind >= FirstReservedWord && kind <= LastReservedWord) ||
        (kind >= FirstFutureReservedWord && kind <= LastFutureReservedWord),
    )
    .flatMap((kind) => ts.tokenToString(kind) ?? []);
  expect(new Set(reserved)).toContain("yield");
  const said = async (name: string, source: string): Promise<string> => {
    const file = join(folder, `${name}.peras`);
    await writeFile(file, source);
    return promisify(execFile)(perasc, ["check", file, "--lang", "en"]).then(
      () => "",
      (error: unknown) => (error as { stderr: string }).stderr,
    );
  };
  for (const word of new Set(reserved)) {
    expect(await said("named", `fn ${word}(): void {}\n`), word).toContain("error[E0102]");
    const field = `struct S {\n  ${word}: i32;\n}\n\nimpl S {\n  fn ${word}_(self): i32 {\n    return self.${word};\n  }\n}\n`;
    expect(await said("field", field), word).toBe("");
  }
});

describe.each(["peras", "apeiron"])("names in a .%s module that JavaScript keeps", (mode) => {
  it.each(["debug", "tlsf"])("name its functions, on %s", async (allocator) => {
    const { m, dts } = await load("functions", mode, allocator);
    expect(names.map((name) => m[name]?.(1))).toEqual(names.map(() => 2));
    expect(wrong(dts)).toEqual([]);
  });

  it.each(["debug", "tlsf"])("name its parameters, on %s", async (allocator) => {
    const { m, dts } = await load("parameters", mode, allocator);
    expect(names.map((name) => m[`with_${name}`]?.(1))).toEqual(names.map(() => 3));
    expect(names.map((name) => m[`of_${name}`]?.([1, 2], "a,b"))).toEqual(names.map(() => 4));
    expect(wrong(dts)).toEqual([]);
  });
});
