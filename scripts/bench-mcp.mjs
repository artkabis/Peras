// Decision 0057: the queries over MCP, for agents. Three options against
// `perasc serve` (decision 0042, q2), perasc built for release (M029):
//   m0  an agent runs `perasc check --json` through a shell, a process a call;
//   m1  `perasc serve --mcp`, MCP's envelope in perasc's own process;
//   m2  `perasc-mcp`, the same envelope in a binary of its own, asking a
//       `perasc serve` it starts through a pipe.
// m1 and m2 share their envelope (crates/perasc-mcp): they differ only by
// where the answers are made (finding M043).
//
// 1. The same answers: bench/query's fifty queries and ten on a file being
//    typed, through m1 and m2, give the value `perasc serve` gives.
// 2. The protocol: the sequence of the specification (version 2025-06-18),
//    each answer checked against its shape, JSON-RPC's codes included.
// 3. The time of a call: each tool on decision 0042's three files, rounds
//    alternating their order, `perasc serve` and m1 each timed against
//    itself in the same rounds (A/A), three runs; the median of each
//    option over q2's, round by round, with its 95 % interval.
// 4. The cost: the binaries' sizes; the memory of each process once the
//    largest file is opened (`VmRSS` of /proc/<pid>/status).
//
// Usage: node scripts/bench-mcp.mjs [--check] [--rounds N] [--runs N]
//        --check: points 1 and 2 checked, one round of the rest, nothing
//        written.
// Writes bench/mcp/results.json and bench/mcp/RESULTS.md, unless --check.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { createInterface } from "node:readline";
import { bootstrapMedian, median, ratios } from "./stats.mjs";

/**
 * @typedef {{ kind: string, file: string, at?: string, text?: string }} Query
 * @typedef {{ file: string, kind: string, at?: string, replace?: { line: number, text: string } }} Entry
 * @typedef {{ jsonrpc?: string, id?: unknown, result?: Record<string, unknown>, error?: { code: number, message: string } }} Reply
 */

const check = process.argv.includes("--check");
/** @param {string} flag @param {number} fallback */
const number = (flag, fallback) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? Number(process.argv[i + 1]) : fallback;
};
const ROUNDS = check ? 1 : number("--rounds", 21);
const RUNS = check ? 1 : number("--runs", 3);
const root = join(import.meta.dirname, "..");
const bench = join(root, "bench", "query");
const work = join(root, "target", "bench-mcp");
const perasc = join(root, "target", "release", "perasc");
const adapter = join(root, "target", "release", "perasc-mcp");
const VERSION = "2025-06-18";
const TOOL = /** @type {Record<string, string>} */ ({ diagnostics: "check" });

const built = spawnSync("cargo", ["build", "-q", "--release", "-p", "perasc", "-p", "perasc-mcp"], {
  cwd: root,
  stdio: "inherit",
});
if (built.status !== 0) throw new Error("cargo build failed");
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

/**
 * A process speaking a JSON message a line, its answers matched by id.
 * @param {string} cmd @param {string[]} args @param {Record<string, string>} [env]
 */
function process_(cmd, args, env = {}) {
  const child = spawn(cmd, args, {
    cwd: root,
    stdio: ["pipe", "pipe", "inherit"],
    env: { ...process.env, PERASC: perasc, ...env },
  });
  let next = 1;
  /** @type {Map<unknown, (v: Reply) => void>} */
  const waiting = new Map();
  /** @type {Reply[]} */
  const unasked = [];
  createInterface({ input: child.stdout }).on("line", (line) => {
    /** @type {unknown} */
    const read = JSON.parse(line);
    const reply = /** @type {Reply} */ (read);
    const done = waiting.get(reply.id);
    if (done === undefined) unasked.push(reply);
    else {
      waiting.delete(reply.id);
      done(reply);
    }
  });
  return {
    pid: child.pid ?? 0,
    unasked,
    /** @param {Record<string, unknown>} message @returns {Promise<Reply>} */
    send(message) {
      const id = next++;
      return new Promise((resolve) => {
        waiting.set(id, resolve);
        child.stdin.write(`${JSON.stringify({ ...message, id })}\n`);
      });
    },
    /** @param {Record<string, unknown> | string} message */
    write(message) {
      child.stdin.write(`${typeof message === "string" ? message : JSON.stringify(message)}\n`);
    },
    end: () => child.stdin.end(),
  };
}

/** `perasc serve`'s client. */
function q2() {
  const p = process_(perasc, ["serve"]);
  return {
    pid: p.pid,
    /** @param {Query} q */
    async ask(q) {
      if (q.text !== undefined) await p.send({ method: "change", file: q.file, text: q.text });
      return (await p.send({ method: "query", file: q.file, kind: q.kind, at: q.at })).result;
    },
    end: p.end,
  };
}

/**
 * An MCP client of `cmd`, initialized.
 * @param {string} cmd @param {string[]} args @param {Record<string, string>} [env]
 */
async function mcp(cmd, args, env = {}) {
  const p = process_(cmd, args, env);
  const init = await p.send({
    jsonrpc: "2.0",
    method: "initialize",
    params: {
      protocolVersion: VERSION,
      capabilities: {},
      clientInfo: { name: "bench-mcp", version: "1" },
    },
  });
  p.write({ jsonrpc: "2.0", method: "notifications/initialized" });
  return {
    pid: p.pid,
    init,
    raw: p,
    /** @param {Query} q */
    async ask(q) {
      const args = {
        file: q.file,
        ...(q.at === undefined ? {} : { at: q.at }),
        ...(q.text === undefined ? {} : { text: q.text }),
      };
      const reply = await p.send({
        jsonrpc: "2.0",
        method: "tools/call",
        params: { name: TOOL[q.kind] ?? q.kind, arguments: args },
      });
      const content = /** @type {{ answer?: unknown } | undefined} */ (
        reply.result?.structuredContent
      );
      if (content !== undefined) return content.answer;
      // Written once, as text (PERAS_PROTO_MCP=text): the value is its JSON.
      const blocks = /** @type {{ text?: string }[] | undefined} */ (reply.result?.content);
      const text = blocks?.[0]?.text ?? "null";
      try {
        /** @type {unknown} */
        const value = JSON.parse(text);
        return value;
      } catch {
        return text;
      }
    },
    end: p.end,
  };
}

const profile = process.argv.includes("--profile");
const third = process.argv.indexOf("--m3");
const m3mode = third > 0 ? (process.argv[third + 1] ?? "") : undefined;
/** The MCP options of this run, each a way to start its server. @type {Record<string, () => ReturnType<typeof mcp>>} */
const servers = profile
  ? {
      m1: () => mcp(perasc, ["serve", "--mcp"]),
      "m1 text": () => mcp(perasc, ["serve", "--mcp"], { PERAS_PROTO_MCP: "text" }),
      "m1 stat": () => mcp(perasc, ["serve", "--mcp"], { PERAS_PROTO_MCP: "stat" }),
      "m1 both": () => mcp(perasc, ["serve", "--mcp"], { PERAS_PROTO_MCP: "both" }),
    }
  : {
      m1: () => mcp(perasc, ["serve", "--mcp"]),
      m2: () => mcp(adapter, []),
      ...(m3mode === undefined
        ? {}
        : { m3: () => mcp(perasc, ["serve", "--mcp"], { PERAS_PROTO_MCP: m3mode }) }),
    };
const NAMES = Object.keys(servers);
/** @param {string} name */
const start = async (name) => {
  const make = servers[name];
  if (make === undefined) throw new Error(`no server ${name}`);
  return make();
};

// 1. The same answers.
/** @type {unknown} */
const parsed = JSON.parse(readFileSync(join(bench, "queries.json"), "utf8"));
const corpus = /** @type {{ queries: Entry[], typing: Entry[] }} */ (parsed);
const program = (/** @type {string} */ f) => join(bench, "programs", f);
/** @type {Query[]} */
const asked = corpus.queries.map((q) => ({
  kind: q.kind,
  file: program(q.file),
  ...(q.at === undefined ? {} : { at: q.at }),
}));
for (const q of corpus.typing) {
  const lines = readFileSync(program(q.file), "utf8").split("\n");
  if (q.replace !== undefined) lines[q.replace.line - 1] = q.replace.text;
  asked.push({
    kind: q.kind,
    file: program(q.file),
    ...(q.at === undefined ? {} : { at: q.at }),
    text: lines.join("\n"),
  });
  // The file as it is again, read from disk, for the queries after.
  asked.push({
    kind: "diagnostics",
    file: program(q.file),
    text: readFileSync(program(q.file), "utf8"),
  });
}
const lines = [
  "# The queries over MCP: the measure",
  "",
  `Generated by \`node scripts/bench-mcp.mjs\`, for [decision 0057](../../docs/en/decisions/0057-mcp.md). ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; perasc built for release; MCP ${VERSION}; ${String(ROUNDS)} rounds, ${String(RUNS)} runs.`,
  "",
  "## 1. The same answers",
  "",
];
/** @type {Record<string, number>} */
const same = {};
{
  const ref = q2();
  /** @type {Record<string, Awaited<ReturnType<typeof mcp>>>} */
  const opts = {};
  for (const name of NAMES) opts[name] = await start(name);
  /** @type {string[]} */
  const wrong = [];
  for (const name of Object.keys(opts)) same[name] = 0;
  for (const q of asked) {
    const want = JSON.stringify(await ref.ask(q));
    for (const [name, o] of Object.entries(opts)) {
      const got = JSON.stringify(await o.ask(q));
      if (got === want) same[name] = (same[name] ?? 0) + 1;
      else
        wrong.push(
          `${name} ${q.kind} ${q.file} ${q.at ?? ""}: ${got.slice(0, 120)} where serve gives ${want.slice(0, 120)}`,
        );
    }
  }
  for (const c of [ref, ...Object.values(opts)]) c.end();
  lines.push(
    `- ${NAMES.map((n) => `${n}: ${String(same[n])} of ${String(asked.length)}`).join("; ")} answers the same as \`perasc serve\`'s.`,
    "",
  );
  if (wrong.length > 0) throw new Error(`different answers:\n${wrong.join("\n")}`);
}

// 2. The protocol.
lines.push(
  "## 2. The protocol",
  "",
  `| Step | ${NAMES.join(" | ")} |`,
  `| --- |${NAMES.map(() => " --- |").join("")}`,
);
{
  /** @type {[string, (c: Awaited<ReturnType<typeof mcp>>) => Promise<boolean>][]} */
  const steps = [
    [
      "`initialize` answers the version asked, the tools capability and the server's name",
      (c) =>
        Promise.resolve(
          c.init.result?.protocolVersion === VERSION &&
            typeof c.init.result.capabilities === "object" &&
            typeof c.init.result.serverInfo === "object",
        ),
    ],
    [
      "`notifications/initialized` gets no answer",
      async (c) => {
        await c.raw.send({ jsonrpc: "2.0", method: "ping" });
        return c.raw.unasked.length === 0;
      },
    ],
    [
      "`ping` answers an empty result",
      async (c) =>
        JSON.stringify((await c.raw.send({ jsonrpc: "2.0", method: "ping" })).result) === "{}",
    ],
    [
      "`tools/list` gives eight tools, each with an object schema",
      async (c) => {
        const tools = /** @type {{ inputSchema: { type: string } }[]} */ (
          (await c.raw.send({ jsonrpc: "2.0", method: "tools/list" })).result?.tools ?? []
        );
        return tools.length === 8 && tools.every((t) => t.inputSchema.type === "object");
      },
    ],
    [
      "`tools/call` answers text and structured content",
      async (c) => {
        const r = (
          await c.raw.send({
            jsonrpc: "2.0",
            method: "tools/call",
            params: { name: "symbols", arguments: { file: program("stats.peras") } },
          })
        ).result;
        return (
          Array.isArray(r?.content) &&
          (typeof r.structuredContent === "object" ||
            typeof (/** @type {{ text?: unknown }[]} */ (r.content)[0]?.text) === "string") &&
          r.isError === false
        );
      },
    ],
    [
      "an unknown method is -32601",
      async (c) => (await c.raw.send({ jsonrpc: "2.0", method: "nothing" })).error?.code === -32601,
    ],
    [
      "an unknown tool is -32602",
      async (c) =>
        (await c.raw.send({ jsonrpc: "2.0", method: "tools/call", params: { name: "nothing" } }))
          .error?.code === -32602,
    ],
    [
      "arguments outside the schema are -32602",
      async (c) =>
        (
          await c.raw.send({
            jsonrpc: "2.0",
            method: "tools/call",
            params: { name: "hover", arguments: { file: program("stats.peras"), at: "ten" } },
          })
        ).error?.code === -32602,
    ],
    [
      "a path outside the folder is a tool's error, not read",
      async (c) =>
        (
          await c.raw.send({
            jsonrpc: "2.0",
            method: "tools/call",
            params: { name: "check", arguments: { file: "/etc/hostname" } },
          })
        ).result?.isError === true,
    ],
    [
      "a line that is not JSON is -32700",
      async (c) => {
        c.raw.write("{oops");
        await c.raw.send({ jsonrpc: "2.0", method: "ping" });
        return c.raw.unasked.some((r) => r.error?.code === -32700);
      },
    ],
  ];
  const clients = [];
  for (const name of NAMES) clients.push(await start(name));
  let failed = 0;
  for (const [what, test] of steps) {
    const marks = [];
    for (const c of clients) {
      const ok = await test(c);
      if (!ok) failed++;
      marks.push(ok ? "passes" : "**fails**");
    }
    lines.push(`| ${what} | ${marks.join(" | ")} |`);
  }
  for (const c of clients) c.end();
  lines.push("");
  if (failed > 0) throw new Error(`${String(failed)} protocol steps fail\n${lines.join("\n")}`);
}

// 3. The time of a call, on decision 0042's three files.
const largest = readFileSync(
  join(root, "bench", "parallel", "as-written", "pond-bands.peras"),
  "utf8",
);
const items = (/** @type {string} */ text) =>
  text.split(/\n(?=(?:export )?fn |struct |enum |let |const )/);
const names = [...largest.matchAll(/^(?:export )?(?:fn|struct|enum|const|let) (\w+)/gm)].map(
  (m) => m[1] ?? "",
);
const renamed = (/** @type {number} */ k) =>
  names.reduce((t, n) => t.replace(new RegExp(`\\b${n}\\b`, "g"), `${n}_${String(k)}`), largest);
let small = "";
for (const item of items(largest)) {
  if (small.split("\n").length >= 50) break;
  small += `${item}\n`;
}
let huge = largest;
for (let k = 1; huge.split("\n").length < 5000; k++) huge += `\n${renamed(k)}`;
const files = [
  { path: join(work, "small.peras"), text: small },
  { path: join(work, "largest.peras"), text: largest },
  { path: join(work, "huge.peras"), text: huge },
];
for (const f of files) writeFileSync(f.path, f.text);
/** @param {string} text */
function position(text) {
  const ls = text.split("\n");
  const i = ls.findIndex((l) => /^\s+(let|const) \w/.test(l));
  const col = (ls[i] ?? "").search(/(?<=(let|const) )\w/);
  return `${String(i + 1)}:${String(col + 1)}`;
}
const KINDS = [
  "diagnostics",
  "hover",
  "definition",
  "references",
  "symbols",
  "completion",
  "format",
];
const OPTIONS = [
  "serve",
  "serve again",
  ...NAMES.flatMap((n) => (n === "m1" ? ["m1", "m1 again"] : [n])),
  ...(profile ? [] : ["m0"]),
];
/** @type {Record<string, Record<string, Record<string, number[]>>>} run → option → file:kind → ms */
const times = {};
/** @type {Record<string, number>} */
const memory = {};
for (let run = 0; run < RUNS; run++) {
  /** @type {Record<string, { ask: (q: Query) => Promise<unknown>, end: () => void, pid: number }>} */
  const live = { serve: q2(), "serve again": q2() };
  for (const name of NAMES) live[name] = await start(name);
  live["m1 again"] = await start("m1");
  // Opened once, as an editor or an agent would; then every query answers from it.
  for (const o of Object.values(live))
    for (const f of files) await o.ask({ kind: "symbols", file: f.path });
  if (run === 0)
    for (const [name, o] of Object.entries(live)) {
      const status = readFileSync(`/proc/${String(o.pid)}/status`, "utf8");
      memory[name] = Number(/VmRSS:\s+(\d+)/.exec(status)?.[1] ?? "0") * 1024;
    }
  /** @type {Record<string, Record<string, number[]>>} */
  const t = Object.fromEntries(OPTIONS.map((o) => [o, {}]));
  times[String(run)] = t;
  for (let round = 0; round < ROUNDS; round++) {
    const order = round % 2 === 0 ? OPTIONS : [...OPTIONS].reverse();
    for (const o of order) {
      for (const [fi, f] of files.entries()) {
        for (const kind of KINDS) {
          if (o === "m0" && kind !== "diagnostics") continue;
          const key = `${String(fi)}:${kind}`;
          const q = {
            kind,
            file: f.path,
            ...(["hover", "definition", "references", "completion"].includes(kind)
              ? { at: position(f.text) }
              : {}),
          };
          const t0 = performance.now();
          if (o === "m0") spawnSync(perasc, ["check", f.path, "--json"], { cwd: root });
          else await live[o]?.ask(q);
          const ms = performance.now() - t0;
          const slot = t[o] ?? {};
          (slot[key] ??= []).push(ms);
        }
      }
    }
  }
  for (const o of Object.values(live)) o.end();
}

lines.push(
  "## 3. The time of a call",
  "",
  "Each option over `perasc serve`, round by round, the median of the ratios (95 % interval), the three runs pooled; the medians in ms beneath. m0, a process a call, answers `check` only.",
  "",
);
const fileNames = files.map((f) => `${String(f.text.split("\n").length)} lines`);
/** @param {string} o @param {string} key */
const pooled = (o, key) => Object.values(times).flatMap((r) => r[o]?.[key] ?? []);
/** @param {{ median: number, low: number, high: number }} c */
const ci = (c) => `${c.median.toFixed(3)} (${c.low.toFixed(3)} to ${c.high.toFixed(3)})`;
/** @type {Record<string, unknown>} */
const figures = {};
for (const [fi, fname] of fileNames.entries()) {
  lines.push(
    `### ${fname}`,
    "",
    `| Tool | ${OPTIONS.slice(1).join(" | ")} | serve, ms |`,
    `| --- |${OPTIONS.slice(1)
      .map(() => " --- |")
      .join("")} ---: |`,
  );
  for (const kind of KINDS) {
    const key = `${String(fi)}:${kind}`;
    const base = pooled("serve", key);
    const cells = OPTIONS.slice(1).map((o) => {
      const xs = pooled(o, key);
      if (xs.length === 0) return "–";
      const r = bootstrapMedian(ratios(xs, base));
      figures[`${fname} ${kind} ${o}`] = { ratio: r, ms: median(xs) };
      return `${ci(r)}<br>${median(xs).toFixed(2)} ms`;
    });
    lines.push(`| ${TOOL[kind] ?? kind} | ${cells.join(" | ")} | ${median(base).toFixed(2)} |`);
  }
  lines.push("");
}
// The noise: each run's A/A, its largest half-width.
const halfWidths = Object.values(times).map((r) => {
  const key = "1:hover";
  return bootstrapMedian(ratios(r["serve again"]?.[key] ?? [], r.serve?.[key] ?? [])).halfWidth;
});
lines.push(
  `The noise, \`perasc serve\` against itself on the ${fileNames[1] ?? ""} file's hover, the largest half-width of the ${String(RUNS)} runs: ${Math.max(...halfWidths).toFixed(3)}.`,
  "",
);

// The second protocol (2026-12-01): against m0, and the time added in ms.
/** @param {number[]} a @param {number[]} b */
const minus = (a, b) => a.map((x, i) => x - (b[i] ?? Number.NaN));
/** @param {{ median: number, low: number, high: number }} c @param {number} d */
const ms3 = (c, d = 3) => `${c.median.toFixed(d)} (${c.low.toFixed(d)} to ${c.high.toFixed(d)})`;
/** @type {Record<string, { kept: boolean, why: string[] }>} */
const verdict = Object.fromEntries(
  NAMES.map((n) => [n, { kept: same[n] === asked.length, why: /** @type {string[]} */ ([]) }]),
);
lines.push(
  "## 3b. The second protocol's figures",
  "",
  "On `check`, each option's time over m0's (an agent's shell), round by round (95 %):",
  "",
  `| File | ${NAMES.map((n) => `${n} / m0`).join(" | ")} |`,
  `| --- |${NAMES.map(() => " --- |").join("")}`,
);
// A profile has no m0: the table is left empty.
for (const [fi, fname] of profile ? [] : fileNames.entries()) {
  const key = `${String(fi)}:diagnostics`;
  const cells = NAMES.map((o) => {
    const r = bootstrapMedian(ratios(pooled(o, key), pooled("m0", key)));
    figures[`${fname} check ${o} / m0`] = r;
    if (!(r.high < 1)) {
      const v = verdict[o];
      if (v) {
        v.kept = false;
        v.why.push(`not faster than m0 on ${fname}`);
      }
    }
    return ms3(r);
  });
  lines.push(`| ${fname} | ${cells.join(" | ")} |`);
}
lines.push(
  "",
  "The time each option adds to `perasc serve`'s, in ms, round by round (95 %), beside the noise, `perasc serve` against itself:",
  "",
);
for (const [fi, fname] of fileNames.entries()) {
  lines.push(
    `### ${fname}, added ms`,
    "",
    `| Tool | noise | ${NAMES.join(" | ")} |`,
    `| --- | --- |${NAMES.map(() => " --- |").join("")}`,
  );
  for (const kind of KINDS) {
    const key = `${String(fi)}:${kind}`;
    const base = pooled("serve", key);
    const noise = bootstrapMedian(minus(pooled("serve again", key), base));
    const cells = NAMES.map((o) => {
      const d = bootstrapMedian(minus(pooled(o, key), base));
      figures[`${fname} ${kind} ${o} added ms`] = d;
      if (d.high > Math.max(1, noise.high)) {
        const v = verdict[o];
        if (v) {
          v.kept = false;
          v.why.push(`adds up to ${d.high.toFixed(3)} ms to ${TOOL[kind] ?? kind} on ${fname}`);
        }
      }
      return ms3(d);
    });
    lines.push(`| ${TOOL[kind] ?? kind} | ${ms3(noise)} | ${cells.join(" | ")} |`);
  }
  lines.push("");
}
const hover = (/** @type {string} */ o) =>
  bootstrapMedian(minus(pooled(o, "1:hover"), pooled("serve", "1:hover")));
lines.push(
  `By criteria 1 to 3: ${NAMES.map((n) => `${n} ${verdict[n]?.kept === true ? "kept" : `not kept (${verdict[n]?.why.join("; ") ?? ""})`}`).join("; ")}. A hover on the ${fileNames[1] ?? ""} file: ${NAMES.map((n) => `${n} adds ${ms3(hover(n))} ms`).join(", ")}. Criterion 4 is read from \`check-regression\`.`,
  "",
  "## 4. The cost",
  "",
  `- \`perasc\`: ${String(statSync(perasc).size)} bytes; \`perasc-mcp\`: ${String(statSync(adapter).size)} bytes.`,
  `- Memory once the three files are opened (VmRSS): ${Object.entries(memory)
    .map(([k, v]) => `${k} ${(v / 1048576).toFixed(1)} MiB`)
    .join(", ")}; m2's figure is the adapter's alone, its \`perasc serve\` beside it.`,
  "",
);
console.log(lines.join("\n"));
if (!check) {
  const out = join(
    root,
    "bench",
    "mcp",
    profile ? "profile" : m3mode === undefined ? "" : "third-run",
  );
  mkdirSync(out, { recursive: true });
  writeFileSync(
    join(out, "results.json"),
    `${JSON.stringify({ same, figures, memory, halfWidths, verdict, rounds: ROUNDS, runs: RUNS }, null, 2)}\n`,
  );
  writeFileSync(join(out, "RESULTS.md"), `${lines.join("\n")}\n`);
}
