import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";
import { compile, compileManaged, moduleCode } from "../src/index.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

type Loaded = Record<string, unknown> & {
  __perasHeap?: { live(): number; checkLeaks(): void };
};

/** One module compiled as a managed one, then as an owned one, debug and tlsf. */
export class Both {
  private readonly modules: [string, Loaded][] = [];

  /**
   * Compiles the owned module `source` and the managed one it makes, or one of
   * the two alone; `sink` has no meaning in a managed one.
   */
  static async of(source: string, modes: "both" | "owned" | "managed" = "both"): Promise<Both> {
    const both = new Both();
    const dir = await mkdtemp(join(tmpdir(), "peras-both-"));
    try {
      if (modes !== "owned") {
        const copy = join(dir, "both.apeiron");
        await writeFile(copy, (await readFile(source, "utf8")).replaceAll(": sink ", ": "));
        const { js } = await compileManaged(copy, { perasc, allocator: "debug" });
        both.modules.push(["managed", await load(js)]);
      }
      for (const allocator of modes === "managed" ? [] : (["debug", "tlsf"] as const)) {
        const owned = await compile(source, { perasc, allocator });
        both.modules.push([allocator, await load(moduleCode(owned))]);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    return both;
  }

  /** What a function gives, the same in each module, and no block left. */
  answer(name: string, ...args: unknown[]): unknown {
    const given = this.modules.map(([, module]) => {
      const value = (module[name] as (...args: unknown[]) => unknown)(...args);
      return { value, live: module.__perasHeap?.live() ?? 0 };
    });
    for (const [i, { value, live }] of given.entries()) {
      const at = `${name}(${JSON.stringify(args)}) in ${this.modules[i]?.[0] ?? ""}`;
      expect(value, at).toEqual(given[0]?.value);
      expect(live, `${at}, blocks left`).toBe(0);
    }
    return given[0]?.value;
  }
}

/** Imports JavaScript from its text. */
const load = async (code: string): Promise<Loaded> =>
  (await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`)) as Loaded;
