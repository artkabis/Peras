import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { compileManaged } from "../src/index.ts";

// JSON in a managed module (decision 0038): a value written is the value read
// back, whatever its type. A map's keys came back as texts, `get(1)` finding
// nothing (finding F465).
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const source = fileURLToPath(new URL("fixtures/json/read.apeiron", import.meta.url));

let module: Record<string, (...args: unknown[]) => unknown> = {};
const call = (name: string, ...args: unknown[]): unknown => module[name]?.(...args);

beforeAll(async () => {
  const { js } = await compileManaged(source, { perasc });
  const url = `data:text/javascript;base64,${Buffer.from(js).toString("base64")}`;
  module = (await import(url)) as typeof module;
});

/** The text of a `Counts`, one of its maps replaced. */
const counts = (given: object = {}): string =>
  JSON.stringify({
    whole: { "-3": "x", 12: "y" },
    small: { 255: 3 },
    wide: { 7: 1, "-9007199254740991": 2 },
    either: { true: 1, false: 2 },
    named: Object.fromEntries([
      ["__proto__", 5],
      ["b", 1],
    ]),
    ...given,
  });

describe("JSON read and written by a managed module", () => {
  it("gives a map its keys, each of its type", () => {
    expect(call("counts", counts())).toBe("x 3 1 1 5");
    expect(JSON.parse(String(call("again", counts())))).toEqual(JSON.parse(counts()));
    expect(call("again", counts())).toContain('"__proto__":5');
  });

  it("refuses a key its type cannot hold, and says which", () => {
    const refused = (given: object): unknown => call("counts", counts(given));
    const whole = "whole key: expected an integer from -2147483648 to 2147483647, found";
    expect(refused({ whole: { "1.5": "x" } })).toBe(`${whole} "1.5"`);
    expect(refused({ whole: { "012": "x" } })).toBe(`${whole} "012"`);
    expect(refused({ whole: { "": "x" } })).toBe(`${whole} ""`);
    expect(refused({ whole: { 3000000000: "x" } })).toBe(`${whole} 3000000000`);
    expect(refused({ small: { 256: 1 } })).toBe(
      "small key: expected an integer from 0 to 255, found 256",
    );
    expect(refused({ either: { 1: 1 } })).toBe('either key: expected true or false, found "1"');
    expect(refused({ wide: { "9007199254740993": 1 } })).toMatch(/^wide key: expected an integer/);
  });

  it("reads back variants, pairs, results and sets", () => {
    const text = JSON.stringify({
      shapes: ["Dot", { Circle: [2.5] }, { Box: [1, 2] }],
      pair: [3, "three"],
      tried: { Err: ["no"] },
      tags: ["a", "b"],
    });
    expect(call("seen", text)).toBe(text);
    expect(call("seen", text.replace('"Dot"', '"Line"'))).toBe(
      'shapes[0]: expected one of Dot, Circle, Box, found "Line"',
    );
  });

  it("reads a generic type as the instance the call is expected to give", () => {
    expect(call("page", '{"items":["Dot",{"Circle":[1]}],"next":7}')).toBe(9);
    expect(call("page", '{"items":["Dot"]}')).toBe(101);
    expect(call("page", '{"items":[1]}')).toBeLessThan(0);
  });

  it("writes numbers as JavaScript does", () => {
    expect(call("numbers", 0.1 + 0.2, 12n)).toBe('{"x":0.30000000000000004,"n":12}');
    expect(call("numbers", NaN, 1n)).toBe('{"x":null,"n":1}');
  });
});
