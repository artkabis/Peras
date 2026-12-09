// Decision 0068, phase 1: the replay. Each option's hooks are run on the
// moments of bench/lessons/moments.json and on a session's record (Claude
// Code's transcript, given by --record and never committed: it holds the
// owner's words), and measured on recall, noise, bytes and time.
//
// Usage: node scripts/bench-lessons.mjs --record <transcript.jsonl> [--out <dir>]
//        node scripts/bench-lessons.mjs --check   (the moments alone, no time)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { Buffer } from "node:buffer";
import { join } from "node:path";
import * as k2 from "./lessons/hook-k2.mjs";
import * as k3 from "./lessons/hook-k3.mjs";
import * as k3d from "./lessons/hook-k3d.mjs";

const root = join(import.meta.dirname, "..");
/** @param {string} name */
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const record = arg("--record");
const out = arg("--out");
const check = process.argv.includes("--check");

const moments = k3.readMoments();
const claude = readFileSync(join(root, "CLAUDE.md"), "utf8");
/** @type {Record<string, string>} */
const skills = Object.fromEntries(
  readdirSync(join(root, ".claude/skills")).map((s) => [
    s,
    readFileSync(join(root, ".claude/skills", s, "SKILL.md"), "utf8"),
  ]),
);
/** @param {string} text @param {string} id */
const has = (text, id) => new RegExp(`\\b${id}\\b`).test(text);

// k0: the lesson in CLAUDE.md, or in a skill CLAUDE.md names for that work,
// taken as loaded (the most k0 can give).
/** @type {Record<string, string[]>} */
const skillFor = {
  commit: ["peras-commit"],
  push: ["peras-commit"],
  checks: ["peras-commit"],
  claim: ["peras-commit", "peras-measure"],
  protocol: ["peras-decision", "peras-measure"],
  verdict: ["peras-decision", "peras-measure"],
  estimate: ["peras-decision", "peras-measure"],
  finding: ["peras-decision"],
  measure: ["peras-measure"],
  profile: ["peras-measure", "peras-compiler"],
  floor: ["peras-measure", "peras-compiler"],
  test: ["peras-compiler"],
  script: ["peras-compiler"],
};

/** @param {number[]} xs */
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? 0 : (s[Math.floor((s.length - 1) / 2)] ?? 0);
};
/** @param {number[]} xs @param {number} p */
const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? 0;
};

// Recall and noise at the moments.
/** @type {Record<string, { hit: boolean, shown: number | null }[]>} */
const at = {
  k0: [],
  "k0 (CLAUDE.md alone)": [],
  k2: [],
  "k3 (3 lines)": [],
  "k3 (every line)": [],
  k3d: [],
};
const push = (/** @type {string} */ k, /** @type {{ hit: boolean, shown: number | null }} */ x) =>
  at[k]?.push(x);
for (const m of moments) {
  const inSkill = (skillFor[m.moment] ?? []).some((s) => has(skills[s] ?? "", m.id));
  push("k0", { hit: has(claude, m.id) || inSkill, shown: null });
  push("k0 (CLAUDE.md alone)", { hit: has(claude, m.id), shown: null });
  const two = k2.show(m.prompt).map((r) => r.id);
  push("k2", { hit: two.includes(m.id), shown: two.length });
  const text = m.action.text;
  const three = k3.show(m.action.tool, text, 3).lines.map((l) => l.id);
  push("k3 (3 lines)", { hit: three.includes(m.id), shown: three.length });
  const all = k3.show(m.action.tool, text, 0).lines.map((l) => l.id);
  push("k3 (every line)", { hit: all.includes(m.id), shown: all.length });
  const d = k3d.show(m.action.tool, text, new Set()).line;
  push("k3d", { hit: d !== null && has(d, m.id), shown: d === null ? 0 : 1 });
}
const recall = Object.fromEntries(
  Object.entries(at).map(([k, xs]) => [
    k,
    {
      recall: xs.filter((x) => x.hit).length / xs.length,
      noiseMedian: xs.some((x) => x.shown === null)
        ? null
        : median(xs.map((x) => (x.shown ?? 0) - (x.hit ? 1 : 0))),
    },
  ]),
);
const k3dRecall = recall.k3d?.recall ?? 0;

if (check) {
  if (k3dRecall < 0.9) throw new Error(`k3d's recall fell to ${String(k3dRecall)}`);
  process.stdout.write(
    `lessons: ${String(moments.length)} moments, k3d's recall ${k3dRecall.toFixed(3)}\n`,
  );
  process.exit(0);
}

/**
 * @typedef {{ kind: "summary" } | { kind: "call" }
 *   | { kind: "prompt", text: string, weight: number }
 *   | { kind: "tool", tool: string, text: string, weight: number }
 *   | { kind: "out", size: number, command: string, weight: number }} Event
 * @typedef {{ type?: string, id?: string, name?: string, tool_use_id?: string, content?: unknown,
 *   input?: { command?: string, file_path?: string } }} Block
 * @typedef {{ type?: string, subtype?: string, isCompactSummary?: boolean,
 *   message?: { content?: string | Block[], usage?: Record<string, number> } }} Line
 */
// The record: prompts, tool calls, outputs, model calls and summaries, in order.
/** @type {Event[]} */
const events = [];
let contextTokens = 0;
if (record) {
  /** @type {Map<string, Block>} */
  const names = new Map();
  for (const raw of readFileSync(record, "utf8").split("\n")) {
    /** @type {Line} */
    let e;
    try {
      e = /** @type {Line} */ (k3.parseJson(raw));
    } catch {
      continue;
    }
    if (e.isCompactSummary === true || (e.type === "system" && e.subtype === "compact_boundary")) {
      events.push({ kind: "summary" });
      continue;
    }
    const msg = e.message ?? {};
    if (e.type === "assistant" && msg.usage) {
      const u = msg.usage;
      contextTokens +=
        (u.input_tokens ?? 0) +
        (u.cache_read_input_tokens ?? 0) +
        (u.cache_creation_input_tokens ?? 0);
      events.push({ kind: "call" });
    }
    if (e.type === "user" && typeof msg.content === "string" && !msg.content.startsWith("<")) {
      events.push({ kind: "prompt", text: msg.content, weight: 0 });
    }
    for (const b of Array.isArray(msg.content) ? msg.content : []) {
      if (b.type === "tool_use" && b.id !== undefined) {
        names.set(b.id, b);
        const name = b.name ?? "";
        const text = name === "Bash" ? b.input?.command : b.input?.file_path;
        if (["Bash", "Write", "Edit"].includes(name))
          events.push({
            kind: "tool",
            tool: name,
            text: (text ?? "").replace(`${root}/`, ""),
            weight: 0,
          });
      }
      const use = b.tool_use_id === undefined ? undefined : names.get(b.tool_use_id);
      if (b.type === "tool_result" && use?.name === "Bash") {
        const c = b.content;
        const size = typeof c === "string" ? c.length : JSON.stringify(c).length;
        events.push({ kind: "out", size, command: use.input?.command ?? "", weight: 0 });
      }
    }
  }
}
// Each event's weight: the model calls that follow it before the next summary.
let after = 0;
for (let i = events.length - 1; i >= 0; i--) {
  const e = events[i];
  if (e === undefined) continue;
  if (e.kind === "summary") after = 0;
  else if (e.kind === "call") after++;
  else e.weight = after;
}
const calls = events.filter((e) => e.kind === "call").length;
/** @param {{ bytes: number, weight: number }[]} list */
const added = (list) => {
  const total = list.reduce((a, x) => a + x.bytes, 0);
  return {
    hookCalls: list.length,
    silentShare: list.filter((x) => x.bytes === 0).length / Math.max(1, list.length),
    bytesTotal: total,
    bytesPerModelCall: total / Math.max(1, calls),
    bytesMax: Math.max(0, ...list.map((x) => x.bytes)),
    weighedTokens: list.reduce((a, x) => a + (x.bytes * x.weight) / 4, 0),
  };
};
const prompts = events.flatMap((e) => (e.kind === "prompt" ? [e] : []));
const tools = events.flatMap((e) => (e.kind === "tool" ? [e] : []));
const k2rec = prompts.map((e) => {
  const lines = k2.show(e.text);
  const bytes = lines.length === 0 ? 0 : 31 + lines.map((l) => l.line).join(" | ").length;
  return { bytes, weight: e.weight };
});
const k3rec = tools.map((e) => {
  const { at: m, lines } = k3.show(e.tool, e.text, 3);
  const bytes =
    lines.length === 0 ? 0 : 22 + String(m).length + lines.map((l) => l.line).join(" | ").length;
  return { at: m, bytes, weight: e.weight };
});
/** @type {{ bytes: number, weight: number }[]} */
const k3dRec = [];
/** @type {Set<string>} */
let seen = new Set();
for (const e of events) {
  if (e.kind === "summary") seen = /** @type {Set<string>} */ (new Set());
  if (e.kind !== "tool") continue;
  const { line } = k3d.show(e.tool, e.text, seen);
  k3dRec.push({ bytes: line === null ? 0 : Buffer.byteLength(line), weight: e.weight });
}

// k5: a cap on each shell output, the checks never cut. As registered, a cut
// output is read again when one of the session's next three commands names a
// path of the cut one; the worst case takes every cut to be read again.
const outs = events.flatMap((e) => (e.kind === "out" ? [e] : []));
const weighed = outs.reduce((a, e) => a + e.size * e.weight, 0);
/** @param {string} c */
const pathsOf = (c) => c.match(/[\w.-]*\/[\w./-]+/g) ?? [];
const k5 = [2000, 4000, 8000].map((budget) => {
  let saved = 0;
  let reread = 0;
  let worst = 0;
  let again = 0;
  let cut = 0;
  outs.forEach((e, i) => {
    if (e.command.includes("scripts/checks") || e.size <= budget) return;
    cut++;
    saved += (e.size - budget) * e.weight;
    worst += budget * e.weight;
    const paths = new Set(pathsOf(e.command));
    if (outs.slice(i + 1, i + 4).some((n) => pathsOf(n.command).some((x) => paths.has(x)))) {
      again++;
      reread += budget * e.weight;
    }
  });
  return {
    budget,
    cut,
    again,
    savedShare: saved / weighed,
    netShare: (saved - reread) / weighed,
    netShareWorst: (saved - worst) / weighed,
  };
});

// Time: each hook started as Claude Code starts it, twice 100 times, each in
// a session of its own so that k3d shows its line every time.
const tmp = mkdtempSync(join(tmpdir(), "lessons-"));
/** @param {string} file @param {Record<string, unknown>} input */
const time = (file, input) => {
  const runs = [];
  for (let pass = 0; pass < 2; pass++) {
    const ms = [];
    for (let i = 0; i < 100; i++) {
      const t = process.hrtime.bigint();
      execFileSync(process.execPath, [join(root, "scripts", "lessons", file)], {
        input: JSON.stringify({ ...input, session_id: `bench-${String(pass)}-${String(i)}` }),
        cwd: root,
        env: { ...process.env, TMPDIR: tmp, CLAUDE_PROJECT_DIR: root },
      });
      ms.push(Number(process.hrtime.bigint() - t) / 1e6);
    }
    runs.push({ median: median(ms), p95: pct(ms, 0.95) });
  }
  return runs;
};
const commit = { tool_name: "Bash", tool_input: { command: "git commit -s -q -m 'x'" } };
const times = {
  k2: time("hook-k2.mjs", { prompt: "Ok, lance la mesure des options dans Chromium" }),
  k3: time("hook-k3.mjs", commit),
  k3d: time("hook-k3d.mjs", commit),
};

const result = {
  date: new Date().toISOString().slice(0, 10),
  node: process.version,
  moments: moments.length,
  recall,
  record: record
    ? {
        modelCalls: calls,
        summaries: events.filter((e) => e.kind === "summary").length,
        contextTokens,
        shellOutputs: outs.length,
        shellWeighedTokens: weighed / 4,
        k2: added(k2rec),
        k3: {
          ...added(k3rec),
          byMoment: Object.fromEntries(
            Object.keys(k3.covers).map((k) => [k, k3rec.filter((x) => x.at === k).length]),
          ),
        },
        k3d: added(k3dRec),
        k5,
      }
    : null,
  times,
  bytesAlways: {
    "CLAUDE.md": Buffer.byteLength(claude),
    skills: Object.fromEntries(Object.entries(skills).map(([k, v]) => [k, Buffer.byteLength(v)])),
  },
};
const text = JSON.stringify(result, null, 1);
if (out) writeFileSync(join(out, "results.json"), `${text}\n`);
process.stdout.write(`${text}\n`);
