import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { conversation } from "../src/conversation.ts";
import { render } from "../src/markdown.ts";
import { cases } from "../test/cases.ts";

// The two renderers of decision 0052's L3 give the same HTML byte for byte
// (grid line G8): the Peras module built for production by the release
// perasc, against the TypeScript, on the cases written by hand and on 3,000
// messages of the conversation.
const perasc = fileURLToPath(new URL("../../../target/release/perasc", import.meta.url));
const source = fileURLToPath(new URL("../src/markdown.peras", import.meta.url));

describe("the Markdown of the spring of Mnemosyne, in Peras", { timeout: 120_000 }, () => {
  let dir = "";
  let peras: { render: (text: string) => string };

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "mnemosyne-"));
    const built = spawnSync(
      perasc,
      ["build", source, "--out", dir, "--allocator", "tlsf", "--color", "never"],
      { encoding: "utf8" },
    );
    expect(built.status, built.stderr).toBe(0);
    peras = (await import(pathToFileURL(join(dir, "markdown.js")).href)) as typeof peras;
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("gives the HTML the statement gives, at its edges", () => {
    for (const [text, html] of cases) expect(peras.render(text), JSON.stringify(text)).toBe(html);
  });

  it("gives the TypeScript's HTML for every message of the conversation", () => {
    let differ = 0;
    for (const m of conversation(54, 3000))
      if (peras.render(m.text) !== render(m.text)) differ += 1;
    expect(differ).toBe(0);
  });
});
