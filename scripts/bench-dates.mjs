/// <reference lib="esnext.temporal" />
// Decision 0090, dates and time zones: its registered measure. d1 is the
// package dates-peras, a date held as its days, its managed half with the
// zones (z1). bench/dates holds d2 (fields/), a date held as its year, month
// and day, d0 (today.peras), the calendar's arithmetic by hand, and the
// programs: programs.peras and programs-fields.peras, meetings.apeiron,
// programs.ts with `Date`, temporal.ts beside. The managed half of d2 is the
// same text, written as `.apeiron`.
//   1. Right (K1): every day of the years 1 to 9999 as `Date`, months added
//      and zones as `Temporal`, wrong texts refused; the programs all equal.
//   2. Ease (K2): the lines of each program, and the traps of `Date`.
//   3. Bytes (K4), each program alone: owned, module and loader against d0's;
//      managed, a Vite bundle against TypeScript's.
//   4. Memory (K5): the pages of an owned module after D1 and D3.
//   5. Speed (K3), production builds, in Node and in Chromium: TypeScript and
//      d0 each twice (the A/A), the order alternated, --rounds rounds (21) in
//      --runs runs (8), every version loaded again at each, from another one
//      (M061), a bootstrap's 95 % interval (scripts/stats.mjs).
// `Temporal` is behind a flag in Node 24: the script runs itself again with it.
//
// Usage: node scripts/bench-dates.mjs [--check] [--rounds N] [--runs N]
//        --check: fewer dates, one round, Node alone, nothing written.
// Writes bench/dates/results.json and RESULTS.md, unless --check.
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { cpus } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";
import ts from "typescript";
import { build as bundle } from "vite";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

if (!process.execArgv.includes("--harmony-temporal")) {
  const args = ["--harmony-temporal", import.meta.filename, ...process.argv.slice(2)];
  process.exit(spawnSync(process.execPath, args, { stdio: "inherit" }).status ?? 1);
}
const argv = process.argv.slice(2);
const valued = ["--rounds", "--runs"];
for (const [i, a] of argv.entries())
  if (a !== "--check" && !valued.includes(a) && !valued.includes(argv[i - 1] ?? ""))
    throw new Error(`bench-dates: unknown argument ${a}`);
const arg = (/** @type {string} */ name, /** @type {string} */ fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 ? (argv[i + 1] ?? fallback) : fallback;
};
const check = argv.includes("--check");
const ROUNDS = check ? 1 : Number(arg("--rounds", "21"));
const RUNS = check ? 1 : Number(arg("--runs", "8"));
const DAY = 86400000;
const root = join(import.meta.dirname, "..");
const perasc = join(root, "target", "release", "perasc");
const dir = join(root, "bench", "dates");
const work = join(root, "target", "bench-dates");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const read = (/** @type {string} */ name) => readFileSync(join(dir, name), "utf8");

// d1 is the package; its managed half, the same dates, then the zones.
const pack = join(root, "packages", "dates-peras", "src");
const DATES = readFileSync(join(pack, "index.peras"), "utf8");
const managed = readFileSync(join(pack, "index.apeiron"), "utf8");
if (!managed.startsWith(DATES)) throw new Error("the package's two halves hold other dates");
const ZONED = managed.slice(DATES.length);

/** @param {string} cmd @param {string[]} args */
function sh(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: "utf8", cwd: root });
  if (r.error !== undefined) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")}: ${r.stdout}${r.stderr}`);
  return r.stdout;
}

/** The module `text` built in a folder of its own, the package beside it as
 * the text imports it.
 * @param {string} tag @param {string} text @param {".peras" | ".apeiron"} ext
 * @param {string} allocator @param {string} [version] */
function build(tag, text, ext, allocator, version = "days") {
  const out = join(work, tag);
  mkdirSync(join(out, version), { recursive: true });
  const file = join(out, `m${ext}`);
  const zones = ext === ".peras" ? "" : ZONED;
  const source = version === "days" ? DATES : read(`${version}/index.peras`);
  writeFileSync(join(out, version, `index${ext}`), source + zones);
  if (zones !== "") cpSync(join(pack, "zone.js"), join(out, version, "zone.js"));
  writeFileSync(
    file,
    text
      .replace('"dates-peras"', '"./days/index.peras"')
      .replaceAll('index.peras"', `index${ext}"`),
  );
  sh(perasc, ["build", file, "--out", out, "--color", "never", "--allocator", allocator]);
  if (ext === ".apeiron" && allocator === "tlsf")
    for (const f of [join(out, "m.js"), join(out, version, "index.js")])
      if (existsSync(f) && readFileSync(f, "utf8").includes("$ov("))
        throw new Error("a debug build (M084)");
  return join(out, "m.js");
}
/** @param {string} file @returns {Promise<unknown>} */
const load = (file) => import(pathToFileURL(file).href);
const transpiled = (/** @type {string} */ name) =>
  ts.transpileModule(read(name), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;

// 1. Right.
/** @typedef {{ daysOf(y: number, m: number, d: number): number, numbers(days: number): number, iso(days: number): string, parsed(text: string): number, later(days: number, months: number): number, localIso(text: string): string, stamp(ms: number): string, instant(text: string): number }} Probe */
let seed = 90;
const random = () => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
  return seed / 0x80000000;
};
const between = (/** @type {number} */ a, /** @type {number} */ b) =>
  a + Math.floor(random() * (b - a));
const NOTHING = -2000000000;
const NO_DATE =
  "|2026|2026-2-3|2026-02-30|2026-13-01|2026-00-01|2026-01-00|2026-01-32|2026/01/01|2026-01-01 |2026-01-01T00:00|2026-01-0a|2026-0a-01|1900-02-29|2100-02-29|+999999-01-01|-271822-01-01|+2026-01-01|２026-01-1".split(
    "|",
  );
const NO_INSTANT =
  "|2026-12-23|2026-12-23T09:30|2026-12-23T24:00Z|2026-12-23T09:60Z|2026-12-23T09:30:60Z|2026-12-23T9:30Z|2026-12-23 09:30Z|2026-12-23T09:30:15.2Z|2026-12-23T09:30+0100|2026-12-23T09:30+24:00|2026-12-23T09:30+01:60|2026-12-23T09:30ZZ|2026-02-29T09:30Z|T|2026-12-23T|2026-12-23TZ|2026-12-23Z|2026-12-23T+01:00".split(
    "|",
  );
/** @param {string} what @param {Probe} m @param {number} step */
function calendarRight(what, m, step) {
  /** @param {unknown} got @param {unknown} wanted @param {string} of */
  const same = (got, wanted, of) => {
    if (!Object.is(got, wanted))
      throw new Error(`${what}: ${of} gives ${String(got)}, not ${String(wanted)}`);
  };
  for (let d = -719162; d <= 2932896; d += step) {
    const j = new Date(d * DAY);
    const [y, mo, day] = [j.getUTCFullYear(), j.getUTCMonth() + 1, j.getUTCDate()];
    same(
      m.numbers(d),
      ((y * 100 + mo) * 100 + day) * 10 + (j.getUTCDay() || 7),
      `day ${String(d)}`,
    );
    same(m.daysOf(y, mo, day), d, `${String(y)}-${String(mo)}-${String(day)}`);
    const text = j.toISOString().slice(0, 10);
    same(m.iso(d), text, `the text of ${String(d)}`);
    same(m.parsed(text), d, text);
  }
  const epoch = Temporal.PlainDate.from("1970-01-01");
  for (let i = 0; i < 100000; i += step) {
    const [d, k] = [between(-600000, 2400000), between(-300, 300)];
    const wanted = epoch.add({ days: d }).add({ months: k }).since(epoch).days;
    same(m.later(d, k), wanted, `${String(d)} and ${String(k)} months`);
    const at = between(-8.64e15, 8.64e15);
    const text = new Date(at).toISOString();
    same(m.stamp(at), text, String(at));
    same(m.instant(text), at, text);
  }
  for (const t of [
    "2026-12-23T09:30+01:00",
    "2026-12-23T09:30:15-05:30",
    "1969-12-31T23:59:59.999Z",
  ])
    same(m.instant(t), Date.parse(t), t);
  for (const t of NO_DATE) same(m.parsed(t), NOTHING, `"${t}"`);
  for (const t of NO_INSTANT) same(m.instant(t), NaN, `"${t}"`);
  same(m.localIso("2026-12-23T09:30"), "2026-12-23T09:30:00.000", "a local time");
  same(m.localIso("2026-12-23T09:30Z"), "none", "a local time with a zone");
}
const ZONES =
  "Europe/Paris Europe/London Europe/Dublin Europe/Moscow America/New_York America/Los_Angeles America/St_Johns America/Sao_Paulo America/Caracas Africa/Casablanca Africa/Monrovia Asia/Kolkata Asia/Kathmandu Asia/Tehran Asia/Tokyo Asia/Pyongyang Australia/Lord_Howe Australia/Sydney Pacific/Apia Pacific/Chatham".split(
    " ",
  );
/** @param {{ shown(ms: number, zone: string): string, instant(text: string, zone: string): number }} m */
function zonesRight(m) {
  let asked = 0;
  const [from, to] = [Date.UTC(1900, 0, 1), Date.UTC(2100, 0, 1)];
  for (const zone of check ? ZONES.slice(0, 2) : ZONES) {
    const instants = Array.from({ length: check ? 50 : 5000 }, () => between(from, to));
    // Each change of the clocks, found week by week then to the second: V8's
    // `Temporal` in Node 24 has no `getTimeZoneTransition`.
    const offset = (/** @type {number} */ ms) =>
      Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone).offsetNanoseconds;
    const week = 7 * DAY;
    for (let at = from, now = offset(from); at < to; at += week) {
      const next = offset(at + week);
      if (next === now) continue;
      let [low, high] = [at, at + week];
      while (high - low > 1000) {
        const middle = Math.round((low + high) / 2000) * 1000;
        if (offset(middle) === now) low = middle;
        else high = middle;
      }
      for (const minutes of [-90, -60, -30, -1, 0, 1, 30, 60, 90])
        instants.push(high + minutes * 60000);
      now = next;
    }
    for (const ms of instants) {
      const zoned = Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone);
      const text = zoned.toPlainDateTime().toString({ fractionalSecondDigits: 3 });
      if (m.shown(ms, zone) !== text)
        throw new Error(`${zone}, ${String(ms)}: ${m.shown(ms, zone)}, not ${text}`);
      // The time shown and the one half an hour later, which may not exist.
      for (const local of [zoned.toPlainDateTime(), zoned.toPlainDateTime().add({ minutes: 30 })]) {
        const wanted = local.toZonedDateTime(zone).epochMilliseconds;
        const written = local.toString({ fractionalSecondDigits: 3 });
        if (m.instant(written, zone) !== wanted)
          throw new Error(
            `${zone}, ${written}: ${String(m.instant(written, zone))}, not ${String(wanted)}`,
          );
        asked += 1;
      }
    }
  }
  if (m.shown(0, "Europe/Pariis") !== "none") throw new Error("an unknown zone is not refused");
  return asked;
}
/** @type {Record<string, string>} */
const right = {};
for (const version of ["days", "fields"])
  for (const [mode, allocator, ext] of /** @type {[string, string, ".peras" | ".apeiron"][]} */ ([
    ["debug", "debug", ".peras"],
    ["production", "tlsf", ".peras"],
    ["managed, debug", "debug", ".apeiron"],
    ["managed", "tlsf", ".apeiron"],
  ])) {
    const text = read(version === "days" ? "probe.peras" : "probe-fields.peras");
    const tag = `probe-${version}-${mode.replace(", ", "-")}`;
    const probe = /** @type {Probe} */ (await load(build(tag, text, ext, allocator, version)));
    calendarRight(`${version}, ${mode}`, probe, check ? 997 : 1);
    right[`${version}, ${mode}`] = "the calendar as `Date` and `Temporal`, the wrong texts refused";
  }
const meetings = build("zones", read("meetings.apeiron"), ".apeiron", "tlsf");
const asked = zonesRight(/** @type {Parameters<typeof zonesRight>[0]} */ (await load(meetings)));
right.zones = `${String(asked)} times of ${String(check ? 2 : ZONES.length)} zones as \`Temporal\`, both ways`;

// 2. Ease: the lines of code of each program.
const PROGRAMS = ["invoices", "calendar", "journal", "subscriptions", "meetings"];
/** The text of a program. @param {string} text @param {string} name */
const program = (text, name) =>
  new RegExp(`export (?:fn|function) ${name}\\([^]*?\\n\\}\\n`).exec(text)?.[0] ?? "";
const linesOf = (/** @type {string} */ text) =>
  text.split("\n").filter((l) => l.trim() !== "" && !l.trim().startsWith("//")).length;
const written = read("programs.ts");
const zoned = written.slice(written.indexOf("// D5"));
const ease = Object.fromEntries(
  PROGRAMS.map((p) => {
    const five = p === "meetings";
    const own = (/** @type {string} */ name) => linesOf(program(read(name), p));
    return [
      p,
      {
        TypeScript: five ? linesOf(zoned) : own("programs.ts"),
        d1: own(five ? "meetings.apeiron" : "programs.peras"),
        d2: own(five ? "meetings.apeiron" : "programs-fields.peras"),
      },
    ];
  }),
);

// 3. Bytes: each program alone.
const packed = (/** @type {string[]} */ files) =>
  files.reduce((n, f) => n + gzipSync(readFileSync(f), { level: 9 }).length, 0);
/** The program alone, with what it imports and calls. @param {string} file @param {string} name */
function alone(file, name) {
  const text = read(file);
  const body = program(text, name);
  const imports = [...text.matchAll(/^import \{ ([^}]*) \} from ("[^"]*");\n/gm)].map((m) => {
    const used = (m[1] ?? "").split(", ").filter((n) => new RegExp(`\\b${n}\\b`).test(body));
    return used.length === 0 ? "" : `import { ${used.join(", ")} } from ${m[2] ?? ""};\n`;
  });
  return `${imports.join("")}${body}`;
}
/** @param {string} entry @param {string} tag */
async function bundled(entry, tag) {
  const out = join(work, `bundle-${tag}`);
  await bundle({
    root,
    configFile: false,
    logLevel: "silent",
    build: {
      outDir: out,
      emptyOutDir: true,
      lib: { entry, formats: ["es"], fileName: "bundle" },
      rolldownOptions: { output: { minify: true } },
    },
  });
  return packed(readdirSync(out).map((f) => join(out, f)));
}
/** @type {Record<string, Record<string, number>>} */
const bytes = {};
for (const p of PROGRAMS) {
  /** @type {Record<string, number>} */
  const row = {};
  const tsFile = join(work, `alone-${p}.ts`);
  const day = "const DAY = 86400000;\n";
  writeFileSync(tsFile, p === "meetings" ? day + zoned : day + program(written, p));
  row.TypeScript = await bundled(tsFile, `ts-${p}`);
  const owned = (/** @type {string} */ js) => packed([js, js.replace(".js", ".wasm")]);
  if (p === "meetings") {
    const js = build("alone-meetings", alone("meetings.apeiron", p), ".apeiron", "tlsf");
    row["managed d1"] = await bundled(js, "m1-meetings");
  } else {
    // d0's helpers stay: the compiler leaves out those no export calls.
    const helpers = PROGRAMS.reduce(
      (t, other) => (other === p ? t : t.replace(program(t, other), "")),
      read("today.peras"),
    );
    row["owned d0"] = owned(build(`alone-d0-${p}`, helpers, ".peras", "tlsf"));
    for (const [d, version, file] of [
      ["d1", "days", "programs.peras"],
      ["d2", "fields", "programs-fields.peras"],
    ]) {
      const text = alone(file ?? "", p);
      row[`owned ${d ?? ""}`] = owned(
        build(`alone-${d ?? ""}-${p}`, text, ".peras", "tlsf", version),
      );
      const js = build(`alone-m${d ?? ""}-${p}`, text, ".apeiron", "tlsf", version);
      row[`managed ${d ?? ""}`] = await bundled(js, `m-${d ?? ""}-${p}`);
    }
  }
  bytes[p] = row;
}

// 4 and 5. The versions timed, and what each program is given.
for (const n of ["ts", "ts-again"]) writeFileSync(join(work, `${n}.js`), transpiled("programs.ts"));
writeFileSync(join(work, "temporal.js"), transpiled("temporal.ts"));
writeFileSync(join(work, "package.json"), '{ "type": "module" }\n');
const inWork = (/** @type {string} */ file) => file.slice(work.length + 1);
const [d0, d1, d2] = [read("today.peras"), read("programs.peras"), read("programs-fields.peras")];
/** @type {[string, string][]} */
const versions = [
  ["TypeScript", "ts.js"],
  ["TypeScript′", "ts-again.js"],
  ["owned d0", inWork(build("d0", d0, ".peras", "tlsf"))],
  ["owned d0′", inWork(build("d0-again", d0, ".peras", "tlsf"))],
  ["owned d1", inWork(build("d1", d1, ".peras", "tlsf"))],
  ["owned d2", inWork(build("d2", d2, ".peras", "tlsf", "fields"))],
  ["managed d1", inWork(build("m1", d1, ".apeiron", "tlsf"))],
  ["managed d2", inWork(build("m2", d2, ".apeiron", "tlsf", "fields"))],
  ["zones z1", inWork(meetings)],
  ["Temporal", "temporal.js"],
];
const COUNT = check ? 1000 : 100000;
const ledger = Array.from({ length: COUNT }, (_, i) => {
  const date = new Date(DAY * (20000 + ((i * 7) % 700))).toISOString().slice(0, 10);
  return `${date},${String(((i * 37) % 5000) / 100)}`;
}).join("\n");
/** Each program, its arguments, how many times a round calls it.
 * @type {[string, (string | number)[], number][]} */
const programs = [
  ["invoices", [ledger, "2026-01-15"], 1],
  ["calendar", [400], check ? 1 : 20],
  ["journal", [COUNT], 1],
  ["subscriptions", [COUNT], 1],
  ["meetings", [COUNT / 10], 1],
];

/** @type {Record<string, Record<string, number>>} */
const pages = {};
for (const [name, file] of versions.filter(([n]) => n.startsWith("owned"))) {
  /** @typedef {Record<string, (...args: unknown[]) => unknown> & { __perasHeap: { live(): number, array(kind: string, n: number): { view(): Uint8Array } } }} Owned */
  const m = /** @type {Owned} */ (await load(join(work, file)));
  const live = m.__perasHeap.live();
  for (const [p, args] of programs) m[p]?.(...args);
  if (m.__perasHeap.live() !== live) throw new Error(`${name}: a block is left`);
  pages[name] = { "after D1 to D4": m.__perasHeap.array("u8", 1).view().buffer.byteLength / 65536 };
}

/** Times every version of every program; runs in Node and, as it is, in a page.
 * @param {{ base: string, versions: [string, string][], programs: [string, (string | number)[], number][], RUNS: number, ROUNDS: number }} given */
async function measure({ base, versions, programs, RUNS, ROUNDS }) {
  /** @type {Record<string, Record<string, number[]>>} */
  const times = {};
  for (let run = 0; run < RUNS; run++) {
    /** @type {Record<string, Record<string, (...args: unknown[]) => unknown>>} */
    const timed = {};
    for (let i = 0; i < versions.length; i++) {
      const [name, file] = versions[(i + run * 3) % versions.length] ?? ["", ""];
      /** @type {unknown} */
      const loaded = await import(`${base}${file}?run=${String(run)}`);
      timed[name] = /** @type {(typeof timed)[string]} */ (loaded);
    }
    for (const [p, args, calls] of programs) {
      const here = versions.map(([n]) => n).filter((n) => timed[n]?.[p] !== undefined);
      const t = (times[p] ??= Object.fromEntries(here.map((n) => [n, []])));
      const wanted = timed.TypeScript?.[p]?.(...args);
      for (const n of here) {
        const got = timed[n]?.[p]?.(...args);
        if (got !== wanted)
          throw new Error(`${n}: ${p} gives ${String(got)}, not ${String(wanted)}`);
      }
      for (let round = -2; round < ROUNDS; round++) {
        const turn = ((round + 2 + run * 5) * 3) % here.length;
        const order = here.map((_, i) => here[(i + turn) % here.length] ?? "");
        if (round % 2 === 1) order.reverse();
        for (const n of order) {
          const call = timed[n]?.[p];
          const from = performance.now();
          for (let k = 0; k < calls; k++) call?.(...args);
          const ms = performance.now() - from;
          if (round >= 0) t[n]?.push(ms);
        }
      }
    }
  }
  return times;
}
const given = { versions, programs, RUNS, ROUNDS };
/** @type {Record<string, Record<string, Record<string, number[]>>>} */
const engines = {};
engines[`Node ${process.versions.node}`] = await measure({
  base: pathToFileURL(`${work}/`).href,
  ...given,
});
if (!check) {
  /** @type {Record<string, string>} */
  const types = { js: "text/javascript", wasm: "application/wasm", html: "text/html" };
  // Isolated, so that the page's clock counts by 5 µs.
  const headers = {
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-embedder-policy": "require-corp",
  };
  writeFileSync(join(work, "index.html"), "<!doctype html><title>dates</title>");
  const server = createServer((req, res) => {
    const path = join(work, new URL(req.url ?? "/", "http://x").pathname);
    try {
      const body = readFileSync(path);
      const type = types[path.split(".").at(-1) ?? ""] ?? "text/plain";
      res.writeHead(200, { "content-type": type, ...headers }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done) => {
    server.listen(0, "127.0.0.1", () => {
      done(undefined);
    });
  });
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("no port");
  const executablePath = process.env.PERAS_CHROMIUM;
  const browser = await chromium.launch(executablePath === undefined ? {} : { executablePath });
  const page = await browser.newPage();
  const base = `http://127.0.0.1:${String(address.port)}/`;
  await page.goto(`${base}index.html`);
  engines[`Chromium ${browser.version()}`] = await page.evaluate(measure, { base, ...given });
  await browser.close();
  server.close();
}

const PAIRS = /** @type {[string, string][]} */ ([
  ["TypeScript′", "TypeScript"],
  ["owned d0′", "owned d0"],
  ["owned d1", "owned d0"],
  ["owned d2", "owned d0"],
  ["owned d1", "TypeScript"],
  ["owned d2", "TypeScript"],
  ["managed d1", "TypeScript"],
  ["managed d2", "TypeScript"],
  ["owned d2", "owned d1"],
  ["managed d2", "managed d1"],
  ["zones z1", "TypeScript"],
  ["Temporal", "TypeScript"],
]);
/** @param {Record<string, Record<string, number[]>>} times @param {string} p @param {string} a @param {string} b */
const ratio = (times, p, a, b) => {
  const [x, y] = [times[p]?.[a], times[p]?.[b]];
  return x === undefined || y === undefined ? undefined : bootstrapMedian(ratios(x, y));
};
const f3 = (/** @type {number} */ v) => v.toFixed(3);
const line = (/** @type {string[]} */ cells) => `| ${cells.join(" | ")} |`;
const head = [
  line(["", ...PROGRAMS.map((p, i) => `D${String(i + 1)}, ${p}`)]),
  `| --- | ${PROGRAMS.map(() => "--:").join(" | ")} |`,
];
/** @param {Record<string, Record<string, number>>} table */
const rows = (table) => {
  const names = [...new Set(PROGRAMS.flatMap((p) => Object.keys(table[p] ?? {})))];
  return names.map((n) => line([n, ...PROGRAMS.map((p) => String(table[p]?.[n] ?? "–"))]));
};
/** @type {Record<string, unknown>} */
const speed = {};
const report = [
  "# Decision 0090: dates and time zones",
  "",
  `Generated by \`node scripts/bench-dates.mjs\`${check ? " --check" : ""}; ${cpus()[0]?.model ?? "?"}, ${String(cpus().length)} cores; commit \`${sh("git", ["rev-parse", "--short", "HEAD"]).trim()}\`; ${String(RUNS)} runs of ${String(ROUNDS)} rounds; production builds.`,
  "",
  "d0 is the calendar's arithmetic by hand; d1 a date held as its days, d2 as its year, month and day; z1 the zones asked of the engine. TypeScript uses `Date` and `Intl`; `Temporal` is beside and decides nothing.",
  "",
  "## Right",
  "",
  ...Object.entries(right).map(([k, v]) => `- ${k}: ${v}`),
  "",
  "## Ease: lines of code",
  "",
  ...head,
  ...rows(ease),
  "",
  "## Bytes of each program alone, compressed",
  "",
  "Owned: the module and its loader. Managed and TypeScript: a Vite bundle.",
  "",
  ...head,
  ...rows(bytes),
  "",
  "## Memory: pages of 64 KiB",
  "",
  ...Object.entries(pages).map(
    ([k, v]) => `- ${k}: ${Object.entries(v).join("; ").replaceAll(",", ", ")}`,
  ),
  "",
];
for (const [engine, times] of Object.entries(engines)) {
  const here = Object.fromEntries(
    PAIRS.map(([a, b]) => [
      `${a} / ${b}`,
      Object.fromEntries(PROGRAMS.map((p) => [p, ratio(times, p, a, b)])),
    ]),
  );
  speed[engine] = here;
  report.push(
    `## Speed in ${engine}: ratios of times, 95 % intervals`,
    "",
    ...head,
    ...Object.entries(here).map(([k, v]) =>
      line([
        k,
        ...PROGRAMS.map((p) => {
          const r = v[p];
          return r === undefined ? "–" : `${f3(r.median)} (${f3(r.low)} to ${f3(r.high)})`;
        }),
      ]),
    ),
    "",
    `## Median times in ${engine}, ms`,
    "",
    ...head,
    ...versions.map(([n]) =>
      line([
        n,
        ...PROGRAMS.map((p) => {
          const t = times[p]?.[n];
          return t === undefined ? "–" : median(t).toFixed(2);
        }),
      ]),
    ),
    "",
  );
}
console.log(report.join("\n"));
if (!check) {
  writeFileSync(join(dir, "RESULTS.md"), report.join("\n"));
  const all = { machine: cpus()[0]?.model, right, ease, bytes, pages, speed, times: engines };
  const rounded = JSON.stringify(all, (_, v) =>
    typeof v === "number" ? Math.round(v * 1e4) / 1e4 : /** @type {unknown} */ (v),
  );
  writeFileSync(join(dir, "results.json"), `${rounded}\n`);
  sh("pnpm", ["exec", "prettier", "--write", join(dir, "RESULTS.md"), join(dir, "results.json")]);
}
