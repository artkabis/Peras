import { describe, expect, it } from "vitest";
import { pictures, sourceOf, values } from "../src/try/examples.ts";

const COMMENT = /^ *\/\/.*$/gm;
/** The comments of a source, those on lines that follow each other as one. */
const blocks = (source: string): string[] =>
  source.match(/^ *\/\/.*(?:\n *\/\/.*)*/gm)?.map((block) => block.trim()) ?? [];

describe("the examples of the page Try Peras", () => {
  it("gives a French reader the same program, its comments in French", () => {
    for (const example of pictures) {
      const [en, fr] = [sourceOf(example, "en"), sourceOf(example, "fr")];
      const code = (source: string): string => source.replace(COMMENT, "").replace(/\n+/g, "\n");
      expect(code(fr), example.id).toBe(code(en));
      expect(example.french?.length, example.id).toBe(blocks(en).length);
      expect(blocks(fr).length, example.id).toBe(blocks(en).length);
      for (const [i, block] of blocks(fr).entries()) {
        expect(block, example.id).not.toBe(blocks(en)[i]);
        expect(block.replace(/^\/\/ ?/, "").trim(), example.id).not.toBe("");
      }
      for (const line of fr.split("\n")) expect(line.length, line).toBeLessThanOrEqual(100);
    }
  });

  it("names each once, and tells it in both languages", () => {
    const all = [...pictures, ...values];
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
    for (const { id, name, about, source } of all) {
      expect(id).toMatch(/^[a-z]+$/);
      for (const said of [name, about]) {
        expect(said.en, id).not.toBe("");
        expect(said.fr, id).not.toBe("");
      }
      expect(about.en, id).not.toBe(about.fr);
      expect(source.endsWith("}\n"), id).toBe(true);
    }
  });
});
