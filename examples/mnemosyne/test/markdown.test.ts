import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { conversation } from "../src/conversation.ts";
import { render } from "../src/markdown.ts";
import { cases } from "./cases.ts";

describe("the Markdown of the spring of Mnemosyne, in TypeScript", () => {
  it("gives the HTML the statement gives, at its edges", () => {
    for (const [text, html] of cases) expect(render(text), JSON.stringify(text)).toBe(html);
  });

  it("is given the same conversation by the same seed", () => {
    const digest = createHash("sha256")
      .update(JSON.stringify(conversation(54, 200)))
      .digest("hex");
    expect(digest).toBe(DIGEST);
  });
});

const DIGEST = "9552f8a3a439f7fe1f54b4fa5a05c3e1e633df3cb1676cb51b3c72ec7f0a2ee7";
