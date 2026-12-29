import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Both } from "./both.ts";
import { named, PLACES, program, TYPES } from "./places.ts";

// Every type of value at every place a value can go, 40 by 53, in both modes.
// What `perasc check` accepts builds, gives in an owned module what the
// managed one gives, and leaves no block behind; what it refuses is the table
// below, by its code. Written after an enumeration that holds a text, returned
// from a variable, stopped the compiler, and a function that captured a shared
// value read it once released (findings F457 and F458): each had its tests, at
// other places.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

const NUMBERS = ["i32", "i64", "u8", "f64", "bool"];
const PLAIN = [...NUMBERS, "Plain", "Point", "Option<i32>"];
const FUNCTION = "(i32) => i32";
const SHARED = ["Rc<Named>", "Rc<String>", "Rc<Array<String>>"];
const all = TYPES.map(([type]) => type);
const options = all.filter((type) => type.startsWith("Option<"));

/** What a place refuses, by its code: in an owned module, and in a managed one. */
const REFUSED: Record<string, Record<string, readonly string[]>> = {
  // A number is copied as it is; a shared value and a function are held once more.
  "copied E0215": both([...NUMBERS, ...SHARED, FUNCTION]),
  "compared E0221": both([FUNCTION]),
  // Compared by what they hold, not yet (E0900): maps, sets, shared values, and
  // arrays of what holds a text or an array beside a tag.
  "compared E0900": {
    peras: [
      ...["Array<Held>", "Array<Option<String>>", `Array<${FUNCTION}>`, "Array<Rc<Named>>"],
      ...all.filter((type) => /^(Map|Set)</.test(type)),
      ...["Option<Rc<Named>>", "Handler", "(Held, Rc<Named>, i32)", ...SHARED],
    ],
  },
  // A function has no text in JSON.
  "written as JSON E0215": both([`Array<${FUNCTION}>`, "Handler", FUNCTION]),
  // An owned module's JSON: no map, set, result, shared value nor variant that
  // holds values, not yet (decision 0067).
  "written as JSON E0900": {
    peras: [
      ...["Held", "Deep", "Array<Held>", "Option<Held>", "Result<i32, String>"],
      ...["Array<Rc<Named>>", "Option<Rc<Named>>", "(Held, Rc<Named>, i32)", ...SHARED],
      ...all.filter((type) => /^(Map|Set)</.test(type)),
    ],
  },
  // A whole new value in place of one that holds memory (finding F121).
  "a field set through `inout` E0900": { peras: all.filter((type) => !PLAIN.includes(type)) },
  "given to JavaScript E0238": both([`Array<${FUNCTION}>`, "Handler", FUNCTION]),
  "given to JavaScript E0900": {
    peras: [
      "Array<Rc<Named>>",
      "Map<i32, Rc<Named>>",
      "Option<Rc<Named>>",
      "(Held, Rc<Named>, i32)",
      ...SHARED,
    ],
  },
  // After `v.isNone()`, `v.unwrapOr` still asks the option it was.
  "narrowed E0210": both(["Option<i32>", "Option<String>"]),
  // In JavaScript, `Some(None)` and `None` are both `undefined`.
  ...Object.fromEntries(
    [
      ...[
        "popped",
        "a queue",
        "taken from a map",
        "a map's fallback",
        "an option",
        "an option's fallback",
      ],
      ...["narrowed", "passed on by `?`", "found"],
    ].map((place) => [
      `${place} E0900`,
      {
        apeiron: options.filter(
          (t) => place !== "narrowed" || !["Option<i32>", "Option<String>"].includes(t),
        ),
      },
    ]),
  ),
};

function both(types: readonly string[]): Record<string, readonly string[]> {
  return { peras: types, apeiron: types };
}

const places = Object.keys(PLACES);
let dir = "";

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "peras-places-"));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

interface File {
  path: string;
  diagnostics: { code: string }[];
}

/** The first code of each file, of many given at once; none for one that checks. */
async function check(files: string[]): Promise<Map<string, string>> {
  const said = await new Promise<string>((resolve) => {
    execFile(perasc, ["check", "--json", ...files], { maxBuffer: 1 << 28 }, (_, out) => {
      resolve(out);
    });
  });
  const codes = new Map<string, string>();
  for (const { path, diagnostics } of (JSON.parse(said) as { files: File[] }).files) {
    const found = diagnostics
      .map((d) => d.code)
      .filter((code) => code !== "E0200" && code !== "E0201");
    if (diagnostics.length > 0) codes.set(path, found[0] ?? diagnostics[0]?.code ?? "");
  }
  return codes;
}

describe("a value of every type, at every place", () => {
  /** What each mode refuses, `peras|a tuple|i32`. */
  const refused = new Set<string>();

  it("is refused where the table says, with its code", async () => {
    const at = new Map<string, [mode: string, place: string, type: string]>();
    for (const mode of ["peras", "apeiron"]) {
      for (const type of all) {
        for (const place of places) {
          const file = join(dir, `${String(at.size)}.${mode}`);
          at.set(file, [mode, place, type]);
          const text = program(type, [place]);
          await writeFile(file, mode === "peras" ? text : text.replaceAll(": sink ", ": "));
        }
      }
    }
    const files = [...at.keys()];
    const parts = await Promise.all(
      [0, 1, 2, 3].map((part) => check(files.filter((_, i) => i % 4 === part))),
    );
    const found: Record<string, Record<string, string[]>> = {};
    for (const [file, code] of parts.flatMap((part) => [...part])) {
      const [mode, place, type] = at.get(file) ?? ["", "", ""];
      refused.add(`${mode}|${place}|${type}`);
      ((found[`${place} ${code}`] ??= {})[mode] ??= []).push(type);
    }
    const sorted = (table: Record<string, Record<string, readonly string[]>>): unknown =>
      Object.entries(table)
        .flatMap(([at, modes]) =>
          Object.entries(modes).map(([mode, types]) => [at, mode, [...types].sort()]),
        )
        .sort((a, b) => (String(a) < String(b) ? -1 : 1));
    expect(sorted(found)).toEqual(sorted(REFUSED));
  });

  it.each(all)("%s: builds, runs alike and leaves nothing", async (type) => {
    const takes = (mode: string, place: string): boolean =>
      !refused.has(`${mode}|${place}|${type}`);
    const groups = { both: [], owned: [], managed: [] } as Record<string, string[]>;
    for (const place of places) {
      const [owned, managed] = [takes("peras", place), takes("apeiron", place)];
      if (owned && managed) groups.both?.push(place);
      else if (owned) groups.owned?.push(place);
      else if (managed) groups.managed?.push(place);
    }
    expect(groups.both?.length).toBeGreaterThan(35);
    for (const modes of ["both", "owned", "managed"] as const) {
      const some = groups[modes] ?? [];
      if (some.length === 0) continue;
      const file = join(dir, `${String(all.indexOf(type))}-${modes}.peras`);
      await writeFile(file, program(type, some));
      const modules = await Both.of(file, modes);
      for (const n of [0, 1, 2, 3, 4, 7]) {
        modules.answer("helpers", n);
        for (const place of some) {
          const given = modules.answer(named(place), n);
          if (place === "written as JSON") expect(given).toBe(n);
        }
      }
    }
  });
});
