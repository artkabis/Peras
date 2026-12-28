import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

// A name keeps the value it was given: the element of a loop once the loop
// replaces it (finding F409), a part a `match` gives once its arm replaces
// what it matched (F410), as JavaScript's do. `None` is written as often as
// needed (F411), and the start of a `reduce`, `0`, takes the type it is summed
// with (F406).
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

const source = `
struct Holder {
  name: Option<String>,
  other: Option<String>,
}

enum Shape {
  Word(String, i32),
  Words(Array<String>),
}

struct Row {
  name: String,
  tags: Array<String>,
}

struct Table {
  rows: Array<Row>,
  names: Array<String>,
}

fn add(a: f64, b: f64): f64 {
  return a + b;
}

export fn inside(): String {
  let t = Table([Row("a", ["x"]), Row("b", ["y"])], ["", ""]);
  for (const [i, r] of t.rows.entries()) {
    t.rows[0].tags[0] = "z";
    t.rows[1].name = "c";
    t.names[i] = r.name + r.tags[0];
  }
  return t.names.join(",");
}

export fn texts(names: Array<String>): String {
  let xs = names.copy();
  let out = "";
  for (const s of xs) {
    xs[0] = "zzz";
    out += s + ",";
  }
  return out;
}

export fn trimmed(names: Array<String>): String {
  let xs = names.copy();
  for (const [i, x] of xs.entries()) {
    xs[i] = x + "!";
  }
  let out = "";
  xs.forEach((x, i) => {
    xs[i] = "<" + x + ">";
    out += x;
  });
  for (const x of xs) {
    for (let k = 0; k < 2; k++) {
      out += x;
      xs[k] = "k";
    }
  }
  return out + xs.join("");
}

export fn rows(n: i32): i32 {
  let rs = [[n], [2, 3]];
  let t = 0;
  for (const r of rs) {
    rs[0] = [7, 7, 7];
    t = t * 100 + r.length;
  }
  return t;
}

export fn arm(t: String): String {
  let o: Option<String> = Some(t.copy());
  let out = "";
  match (o) {
    Some(s) => {
      o = Some("new");
      out = s + "!";
    },
    None => {},
  }
  return out;
}

export fn both(t: String): String {
  let o: Option<Array<String>> = Some([t.copy()]);
  match (o) {
    Some(s) => {
      o = None;
      return s.join(",") + o.isNone().toString();
    },
    None => {},
  }
  return "";
}

export fn fields(t: String): String {
  let h = Holder(Some(t.copy()), Some("o"));
  let out = "";
  match (h.name) {
    Some(s) => {
      h.other = None;
      out += s;
      h = Holder(None, None);
      out += s;
    },
    None => {},
  }
  return out + h.name.isNone().toString();
}

export fn shapes(t: String): String {
  let s = Shape.Word(t.copy(), 3);
  let out = "";
  for (let i = 0; i < 2; i++) {
    match (s) {
      Word(w, n) => {
        out += w + n.toString();
        s = Shape.Words([w.copy(), "x"]);
        out += w + n.toString();
      },
      Words(ws) => {
        for (let k = 0; k < 2; k++) {
          out += ws.join("+");
          s = Shape.Word("last", 9);
        }
      },
    }
  }
  match (s) {
    Word(w, _) => {
      out += w;
      s = Shape.Words([]);
    },
    Words(_) => {},
  }
  return out;
}

export fn sums(xs: Array<f64>, ns: Array<i32>, words: Array<String>): Array<f64> {
  return [
    xs.reduce((s, x) => s + x, 0),
    xs.reduce((s, x) => Math.max(s, x), 0),
    xs.reduce(add, 0),
    ns.reduce((s, n) => s + n, 0).toF64(),
    words.reduce((s, w) => s + w.length, 0).toF64(),
    xs.reduce((s, x) => s + x * 2, 1) / 2,
  ];
}
`;

interface Module {
  inside(): string;
  texts(names: string[]): string;
  trimmed(names: string[]): string;
  rows(n: number): number;
  arm(t: string): string;
  both(t: string): string;
  fields(t: string): string;
  shapes(t: string): string;
  sums(xs: number[], ns: number[], words: string[]): number[];
  __perasHeap?: { live(): number };
}

let loads = 0;

/** Imports JavaScript from its text, a new instance each time. */
async function importCode(code: string): Promise<Module> {
  loads += 1;
  const base64 = Buffer.from(code).toString("base64");
  return (await import(`data:text/javascript;base64,${base64}#kept-${String(loads)}`)) as Module;
}

function check(m: Module): void {
  const before = m.__perasHeap?.live();
  // A field of the element is changed: the name and the array share it.
  expect(m.inside()).toBe("az,cy");
  expect(m.texts(["a", "b", "c"])).toBe("a,b,c,");
  expect(m.trimmed([" a", "b"])).toBe(" a!b!< a!>< a!>kkkk");
  expect(m.rows(5)).toBe(102);
  expect(m.arm("abc")).toBe("abc!");
  expect(m.both("abc")).toBe("abctrue");
  expect(m.fields("abc")).toBe("abcabctrue");
  expect(m.shapes("abc")).toBe("abc3abc3abc+xabc+xlast");
  expect([...m.sums([1.5, 2, 0.5], [1, 2, 3], ["ab", "c"])]).toEqual([4, 2, 4, 6, 3, 4.5]);
  expect(m.__perasHeap?.live()).toBe(before);
}

describe("a name keeps the value it was given", () => {
  it("in loops and matches, in both modes and on both allocators", async () => {
    const dir = await mkdtemp(join(tmpdir(), "peras-kept-"));
    try {
      const file = join(dir, "kept.peras");
      const managed = join(dir, "kept.apeiron");
      await writeFile(file, source);
      await writeFile(managed, source);
      for (const allocator of ["debug", "tlsf"] as const) {
        check(await importCode(moduleCode(await compile(file, { perasc, allocator }))));
        check(await importCode((await compileManaged(managed, { perasc, allocator })).js));
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
