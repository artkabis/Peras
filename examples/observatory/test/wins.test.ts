import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { END, SOURCES, START, replaceBlock, table, wins, type Files } from "../src/wins.ts";

// The wins the READMEs and the site show are the results files' own: a table
// that no longer says what they say fails here, in `pnpm run check`.
const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), "utf8");
const files = Object.fromEntries(SOURCES.map((s) => [s, read(s)])) as Files;

describe("where Peras wins", () => {
  const list = wins(files);

  it("reads every win, each with its limit and its source", () => {
    expect(list.length).toBe(6);
    for (const w of list) {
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
    expect(replaceBlock(text, table(list, lang, base))).toBe(text);
  });
});
