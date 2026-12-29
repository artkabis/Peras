// The figures the repository has recorded, read from its results files as
// they are written by the benchmarks' scripts: nothing is typed by hand, so
// that a decision which changes a result changes the page.

/** A ratio of times, Peras's over TypeScript's, with its range when known. */
export interface Ratio {
  median: number;
  low?: number;
  high?: number;
}

/** One program measured against TypeScript. */
export interface Measured {
  /** The program, as its results file names it. */
  label: string;
  /** Peras's time over TypeScript's. */
  peras: Ratio;
  /** The TypeScript timed against itself in the same rounds, when given. */
  control?: Ratio;
  /** Where it comes from, a path in the repository. */
  source: string;
  /** The same program at the measure before, when there is one. */
  before?: Ratio;
  /**
   * The TypeScript it is measured against: as it is usually written, or
   * tuned by hand (typed arrays, an expert's code). Usual when not said.
   */
  against?: "usual" | "tuned";
}

const rival = (m: Measured) => `${m.label}/${m.against ?? "usual"}`;

/**
 * The same programs measured in several passes: the median of the passes'
 * medians, its interval from the least to the most that any of them gave.
 */
export function middleOf(passes: readonly (readonly Measured[])[]): Measured[] {
  return (passes.at(-1) ?? []).map((m) => {
    const all = passes.flatMap((p) => p.filter((x) => rival(x) === rival(m)).map((x) => x.peras));
    const medians = all.map((r) => r.median).sort((a, b) => a - b);
    return {
      ...m,
      peras: {
        median: medians[Math.floor((medians.length - 1) / 2)] ?? m.peras.median,
        low: Math.min(...all.map((r) => r.low ?? r.median)),
        high: Math.max(...all.map((r) => r.high ?? r.median)),
      },
    };
  });
}

/**
 * The figures of `now`, each with the one `then` gave for the same program
 * against the same rival as its `before` (idea I123): between the two runs
 * the compiler, the browser and the machine may all have changed.
 */
export function since(now: readonly Measured[], then: readonly Measured[]): Measured[] {
  const old = new Map(then.map((m) => [rival(m), m.peras.median]));
  return now.map((m) => {
    const median = old.get(rival(m));
    const next: Measured = { ...m };
    delete next.before;
    if (median !== undefined) next.before = { median };
    return next;
  });
}

/** Where each toolchain first stops a bug: at compile time, at run time, never, or no bug. */
export type Stop = "compile" | "run" | "silent" | "none";

export interface Bug {
  name: string;
  kind: string;
  typescript: Stop;
  peras: Stop;
}

const number = (s: string): number => Number(s.replaceAll(",", ""));

/** `5.800 (2.945 to 7.082)` as a ratio; a lone number as its median. */
export function ratio(cell: string): Ratio | undefined {
  const m = /^\s*([\d.]+)(?:\s*\(([\d.]+) to ([\d.]+)\))?\s*$/.exec(cell);
  if (m === null) return undefined;
  const median = number(m[1] ?? "");
  if (m[2] === undefined || m[3] === undefined) return { median };
  return { median, low: number(m[2]), high: number(m[3]) };
}

/** The cells of a Markdown table's row, trimmed; `[]` for any other line. */
function cells(line: string): string[] {
  const t = line.trim();
  if (!t.startsWith("|") || !t.endsWith("|")) return [];
  return t
    .slice(1, -1)
    .split("|")
    .map((c) => c.trim());
}

/** The `Machine: …` line of a results file. */
export function machine(text: string): string {
  return /^Machine: (.*)$/m.exec(text)?.[1]?.trim() ?? "";
}

/** Decision 0046's four applications (`bench/next/RESULTS.md`). */
export function applications(text: string): Measured[] {
  const out: Measured[] = [];
  for (const line of text.split("\n")) {
    const c = cells(line);
    if (c.length !== 6 || !/^A\d/.test(c[0] ?? "")) continue;
    const peras = ratio(c[4] ?? "");
    const control = ratio(c[5] ?? "");
    if (peras === undefined) continue;
    out.push({
      label: c[0] ?? "",
      peras,
      ...(control === undefined ? {} : { control }),
      source: "bench/next/RESULTS.md",
    });
  }
  return out;
}

/**
 * Decision 0047's programs (`bench/frame/RESULTS.md`): each program's f3,
 * the option kept, against TypeScript, with f0, the frame before the
 * decision, as `before`, and the TypeScript against itself as the control.
 */
export function frames(text: string): Measured[] {
  const out: Measured[] = [];
  let label = "";
  let rows: Record<string, number> = {};
  const flush = () => {
    const f3 = rows.f3;
    const f0 = rows.f0;
    const again = rows["ts again"];
    if (label !== "" && f3 !== undefined) {
      out.push({
        label,
        peras: { median: f3 },
        ...(f0 === undefined ? {} : { before: { median: f0 } }),
        ...(again === undefined ? {} : { control: { median: again } }),
        source: "bench/frame/RESULTS.md",
      });
    }
  };
  for (const line of text.split("\n")) {
    const heading = /^###\s+(.*)$/.exec(line);
    if (heading !== null) {
      flush();
      label = heading[1]?.trim() ?? "";
      rows = {};
      continue;
    }
    const c = cells(line);
    // Version, same result, lines, time / f0, time / TypeScript, memory, bytes.
    if (c.length !== 7) continue;
    const r = ratio(c[4] ?? "");
    if (r !== undefined) rows[c[0] ?? ""] = r.median;
  }
  flush();
  return out;
}

function stop(cell: string): Stop {
  if (cell.startsWith("✓")) return "compile";
  if (cell.startsWith("◐")) return "run";
  if (cell.startsWith("✗")) return "silent";
  return "none";
}

/** Decision 0011's bugs of web applications (`bench/web-bugs/RESULTS.md`). */
export function bugs(text: string): Bug[] {
  const out: Bug[] = [];
  for (const line of text.split("\n")) {
    const c = cells(line);
    const m = /^(w\d+)-([\w-]+) \(([\w ]+)\)$/.exec(c[0] ?? "");
    if (c.length !== 3 || m === null) continue;
    out.push({
      // `w06-id-above-2-53`: a power of two as it is written, 2⁵³.
      name: `${m[1] ?? ""} ${(m[2] ?? "").replaceAll("-", " ")}`.replace(
        /\b2 (\d+)$/,
        (_, e: string) => `2${e.replace(/\d/g, (d) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(d)] ?? d)}`,
      ),
      kind: m[3] ?? "",
      typescript: stop(c[1] ?? ""),
      peras: stop(c[2] ?? ""),
    });
  }
  return out;
}

/** How many bugs each toolchain stops where. */
export function tally(list: readonly Bug[], who: "typescript" | "peras"): Record<Stop, number> {
  const t: Record<Stop, number> = { compile: 0, run: 0, silent: 0, none: 0 };
  for (const b of list) t[b[who]] += 1;
  return t;
}

/** `4.04 [4.00, 4.08]`: a speed-up, Peras's against TypeScript's, as a ratio of times. */
function speedup(cell: string): Ratio | undefined {
  const m = /([\d.]+)\s*\[([\d.]+),\s*([\d.]+)\]/.exec(cell);
  if (m === null) return undefined;
  // A speed-up of x is a time of 1 / x; its interval turns over.
  return {
    median: 1 / number(m[1] ?? ""),
    low: 1 / number(m[3] ?? ""),
    high: 1 / number(m[2] ?? ""),
  };
}

/**
 * Decision 0015's stream (`bench/stream/RESULTS.md`): its hypotheses H1 and
 * H2 give Peras's speed-up at 100,000 rows, the second of their two values,
 * against TypeScript as usually written and as optimized by hand.
 */
export function stream(text: string): Measured[] {
  const out: Measured[] = [];
  for (const line of text.split("\n")) {
    const c = cells(line);
    const against = c[0] === "H1" ? "usual" : c[0] === "H2" ? "tuned" : undefined;
    if (against === undefined || c.length !== 4) continue;
    const r = speedup((c[2] ?? "").split(";")[1] ?? "");
    if (r === undefined) continue;
    out.push({
      label: `stream, 100,000 rows`,
      against,
      peras: r,
      source: "bench/stream/RESULTS.md",
    });
  }
  return out;
}

/** The candle (`bench/candle/RESULTS.md`): the processor time of the garden's zoom. */
export function candle(text: string): Measured[] {
  const times: Record<string, number> = {};
  for (const line of text.split("\n")) {
    const c = cells(line);
    const m = /^([ABC])\./.exec(c[0] ?? "");
    const t = /([\d.]+) ms/.exec(c[1] ?? "");
    if (m !== null && t !== null) times[m[1] ?? ""] = number(t[1] ?? "");
  }
  const { A, B, C } = times;
  if (A === undefined || B === undefined || C === undefined) return [];
  return [
    {
      label: "the garden's zoom, processor time",
      against: "usual",
      peras: { median: C / A },
      source: "bench/candle/RESULTS.md",
    },
    {
      label: "the garden's zoom, processor time",
      against: "tuned",
      peras: { median: C / B },
      source: "bench/candle/RESULTS.md",
    },
  ];
}

/** The demo (`bench/demo/RESULTS.md`): 1,500,000 particles, a frame's median time. */
export function demo(text: string): Measured[] {
  const frame: Record<string, number> = {};
  for (const line of text.split("\n")) {
    const c = cells(line);
    const t = /^([\d.]+) ms/.exec(c[2] ?? "");
    if (t === null) continue;
    const who = (c[0] ?? "").startsWith("Peras")
      ? "peras"
      : (c[0] ?? "").includes("immutable")
        ? "usual"
        : "tuned";
    frame[who] = number(t[1] ?? "");
  }
  const p = frame.peras;
  if (p === undefined || frame.usual === undefined || frame.tuned === undefined) return [];
  return [
    {
      label: "1,500,000 particles, a frame",
      against: "usual",
      peras: { median: p / frame.usual },
      source: "bench/demo/RESULTS.md",
    },
    {
      label: "1,500,000 particles, a frame",
      against: "tuned",
      peras: { median: p / frame.tuned },
      source: "bench/demo/RESULTS.md",
    },
  ];
}

/**
 * The kernels in Chromium (`bench/browser/RESULTS.md`): each kernel's Peras
 * with no copy against the fastest JavaScript, its median time.
 */
export function kernels(text: string): Measured[] {
  const out: Measured[] = [];
  let kernel = "";
  for (const line of text.split("\n")) {
    const c = cells(line);
    if (c.length !== 8) continue;
    if ((c[0] ?? "") !== "") kernel = c[0] ?? "";
    if (!(c[2] ?? "").startsWith("Peras") || (c[2] ?? "").includes("copied")) continue;
    const x = Number(c[7]);
    if (!Number.isFinite(x) || x <= 0 || kernel === "Kernel") continue;
    out.push({
      label: `kernel: ${kernel}`,
      against: "tuned",
      peras: { median: 1 / x },
      source: "bench/browser/RESULTS.md",
    });
  }
  return out;
}

/**
 * P2 on several cores (bench/frame/PARALLEL.md, finding F228): Peras with
 * `parallel for` against TypeScript on one thread, as it is usually written,
 * and against TypeScript split between workers by hand, tuned.
 */
export function cores(text: string): Measured[] {
  const rows: Record<string, string[]> = {};
  for (const line of text.split("\n")) {
    const c = cells(line);
    // Version, threads, ms a frame, / TypeScript, / its workers, CPU / wall.
    if (c.length === 6) rows[c[0] ?? ""] = c;
  }
  const par = rows["Peras, parallel for"];
  if (par === undefined) return [];
  const source = "bench/frame/PARALLEL.md";
  const usual = ratio(par[3] ?? "");
  const tuned = ratio(par[4] ?? "");
  const again = ratio(rows["TypeScript again"]?.[3] ?? "");
  const out: Measured[] = [];
  if (usual !== undefined) {
    out.push({
      label: "P2, parallel for · F228",
      peras: usual,
      ...(again === undefined ? {} : { control: again }),
      source,
    });
  }
  if (tuned !== undefined) {
    out.push({
      label: "P2, parallel for, against workers · F228",
      peras: tuned,
      source,
      against: "tuned",
    });
  }
  return out;
}

/** The data at scale (bench/data/RESULTS.md, decision 0014): its verdicts' figures. */
export interface Data {
  /** Plain Peras's speed over plain TypeScript's at 4,000,000 rows. */
  speed: number;
  /** Optimized TypeScript's speed over plain Peras's at 4,000,000 rows. */
  behindTuned: number;
  /** Plain Peras's peak memory over plain TypeScript's. */
  memory: number;
  /** Plain Peras's bytes shipped over plain TypeScript's. */
  bytes: number;
}

export function data(text: string): Data | undefined {
  const speed = /C at [\d.]+ times A's speed at 1,000,000 rows, ([\d.]+) at 4,000,000/.exec(text);
  const tuned = /C at [\d.]+ times B's speed at 1,000,000 rows, ([\d.]+) at 4,000,000/.exec(text);
  const memory = /C's peak memory ([\d.]+) times A's/.exec(text);
  const bytes = /C ships \d+ bytes, ([\d.]+) times A's/.exec(text);
  if (speed === null || tuned === null || memory === null || bytes === null) return undefined;
  return {
    speed: Number(speed[1]),
    behindTuned: 1 / Number(tuned[1]),
    memory: Number(memory[1]),
    bytes: Number(bytes[1]),
  };
}
