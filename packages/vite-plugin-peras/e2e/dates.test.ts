import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { compile, moduleCode } from "../src/index.ts";

// Decision 0090: `dates-peras`, imported by its name in an owned module, and
// its managed half beside the page, count the calendar as `Date` does and
// refuse what does not exist; the zones are the engine's. The whole calendar
// is asked by `scripts/bench-dates.mjs`.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");
const pack = join(root, "packages", "dates-peras");
const DAY = 86400000;

const program = `import { PlainDate, instantToIso, parseInstant } from "dates-peras";

export fn after(text: String, days: i32, months: i32): String {
  const date = PlainDate.parse(text);
  if (date.isNone()) return "none";
  return date.addDays(days).addMonths(months).toIso();
}

export fn weekday(days: i32): i32 {
  return PlainDate.fromEpochDays(days).weekday();
}

export fn written(ms: f64): String {
  return instantToIso(ms);
}

export fn read(text: String): f64 {
  return parseInstant(text).unwrapOr(-1.0);
}
`;
const zones = `
export fn clock(ms: f64, zone: String): String {
  const local = inZone(ms, zone);
  if (local.isNone()) return "none";
  return local.toIso();
}

export fn instant(text: String, zone: String): f64 {
  const local = PlainDateTime.parse(text);
  if (local.isNone()) return -1.0;
  return fromZone(local, zone).unwrapOr(-1.0);
}
`;

interface Dates {
  after(text: string, days: number, months: number): string;
  weekday(days: number): number;
  written(ms: number): string;
  read(text: string): number;
}
interface Zones extends Dates {
  clock(ms: number, zone: string): string;
  instant(text: string, zone: string): number;
}

function counts(m: Dates): void {
  for (let day = -800000; day < 800000; day += 9973) {
    const date = new Date(day * DAY + 12345678);
    expect(m.weekday(day)).toBe(date.getUTCDay() || 7);
    expect(m.written(date.getTime())).toBe(date.toISOString());
    expect(m.read(date.toISOString())).toBe(date.getTime());
  }
  expect(m.after("2026-12-24", 30, 0)).toBe("2027-01-23");
  expect(m.after("2026-01-31", 0, 1)).toBe("2026-02-28");
  expect(m.after("2024-01-31", 0, 1)).toBe("2024-02-29");
  expect(m.after("2026-01-31", 0, -11)).toBe("2025-02-28");
  for (const text of ["2026-02-30", "2026-00-10", "2026-1-1", "2026-12-24T09:30", ""])
    expect(m.after(text, 0, 0)).toBe("none");
  // Without an offset, a text is no instant.
  expect(m.read("2026-12-24T09:30")).toBe(-1);
  expect(m.read("2026-12-24T09:30+01:00")).toBe(Date.UTC(2026, 11, 24, 8, 30));
  expect(m.read("2026-12-24T09:30+24:00")).toBe(-1);
}

async function inFolder(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "peras-dates-"));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

describe("dates-peras", () => {
  it("holds the same dates in its two halves", async () => {
    const owned = await readFile(join(pack, "src", "index.peras"), "utf8");
    const managed = await readFile(join(pack, "src", "index.apeiron"), "utf8");
    expect(managed.startsWith(owned)).toBe(true);
  });

  for (const allocator of ["debug", "tlsf"] as const) {
    it(`counts as Date, imported by its name, on ${allocator}`, async () => {
      await inFolder(async (dir) => {
        await cp(pack, join(dir, "node_modules", "dates-peras"), { recursive: true });
        const file = join(dir, "program.peras");
        await writeFile(file, program);
        const code = `${moduleCode(await compile(file, { perasc, allocator }))}\n// ${allocator}\n`;
        counts(
          (await import(
            `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
          )) as Dates,
        );
      });
    });

    it(`counts and reads the zones in a managed module, on ${allocator}`, async () => {
      await inFolder(async (dir) => {
        await cp(join(pack, "src"), join(dir, "dates"), { recursive: true });
        await writeFile(join(dir, "package.json"), '{ "type": "module" }');
        const file = join(dir, "program.apeiron");
        const names = "PlainDate, PlainDateTime, fromZone, inZone, instantToIso, parseInstant";
        await writeFile(
          file,
          program.replace(/^import .*$/m, `import { ${names} } from "./dates/index.apeiron";`) +
            zones,
        );
        await promisify(execFile)(perasc, ["build", file, "--out", dir, "--allocator", allocator]);
        const m = (await import(pathToFileURL(join(dir, "program.js")).href)) as Zones;
        counts(m);
        const summer = Date.UTC(2026, 6, 14, 10);
        expect(m.clock(summer, "Europe/Paris")).toBe("2026-07-14T12:00:00.000");
        expect(m.clock(summer, "Asia/Kolkata")).toBe("2026-07-14T15:30:00.000");
        expect(m.clock(summer, "Europe/Pariis")).toBe("none");
        expect(m.instant("2026-07-14T12:00", "Europe/Paris")).toBe(summer);
        // 02:30 does not exist on 29 March, and comes twice on 25 October.
        const [skipped, twice] = [Date.UTC(2026, 2, 29, 1, 30), Date.UTC(2026, 9, 25, 0, 30)];
        expect(m.instant("2026-03-29T02:30", "Europe/Paris")).toBe(skipped);
        expect(m.instant("2026-10-25T02:30", "Europe/Paris")).toBe(twice);
      });
    });
  }
});
