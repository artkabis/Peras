import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  END,
  SOURCES,
  START,
  before,
  dates,
  days,
  load,
  replaceBlock,
  table,
} from "../src/wins.ts";

// The wins the READMEs and the site show are the results files' own: a table
// that no longer says what they say fails here, in `pnpm run check`.
const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");
const { now, then } = load(read);

describe("where Peras wins", () => {
  it("reads every win, each with its limit and its source", () => {
    expect(now.length).toBe(6);
    expect(then.length).toBe(6);
    for (const w of now) {
      expect(w.limit.en.length).toBeGreaterThan(20);
      expect(w.limit.fr.length).toBeGreaterThan(20);
      for (const s of w.sources) expect(SOURCES).toContain(s);
    }
  });

  it.each([
    ["README.md", "en", ""],
    ["README.fr.md", "fr", ""],
    ["docs/en/why.md", "en", "../../"],
    ["docs/fr/why.md", "fr", "../../"],
  ] as const)("%s says what the results say", (path, lang, base) => {
    const text = read(path);
    expect(text).toContain(START);
    expect(text).toContain(END);
    expect(replaceBlock(text, table(now, then, dates(read), lang, base))).toBe(text);
  });

  it("sets beside each headline the range of its passes and the figure of November", () => {
    const [w] = then;
    if (w === undefined) throw new Error("no win");
    const was = w.numbers[0]?.mid ?? 0;
    const moved = { ...w, numbers: [{ mid: 9.9, low: 8, high: 10 }] };
    expect(before(moved, then, "en")).toBe(
      ` (8.0 to 10.0 over the passes; ${was.toFixed(1)} in November)`,
    );
    const steady = { ...w, numbers: [{ mid: 9.9, low: 9.8, high: 10 }] };
    expect(before(steady, then, "en")).toBe(` (${was.toFixed(1)} in November)`);
    expect(before(w, then, "fr")).toBe(" (de même en novembre)");
  });

  it("says the days a measure ran", () => {
    const one = ["2026-12-29T10:00:00Z", "2026-12-29T12:00:00Z"];
    expect(days(one, "en")).toBe("on 29 December 2026");
    expect(days([...one, "2026-12-30T01:00:00Z"], "fr")).toBe(
      "du 29 décembre 2026 au 30 décembre 2026",
    );
  });
});
