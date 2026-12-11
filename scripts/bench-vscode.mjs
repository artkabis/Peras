// Decision 0061: an open VS Code extension (packages/vscode-peras). Options:
// A, the extension asks `perasc serve`; B, a language server in Rust,
// crates/perasc-lsp, the extension its client; C, a grammar alone. Every
// figure is taken in a VS Code started by this script, its extension asked
// through VS Code's own commands as a user's editor asks it.
//
// 1. Speed: one keystroke to the error drawn, A, B and A again (the A/A)
//    alternated in one VS Code, on the three largest .peras files of the
//    repository, beside the baseline's `perasc check`; the extension's delay
//    after a keystroke (100 ms as shipped) set to 0, so that the backends
//    are timed, not the delay.
// 2. CPU: core time of the extension host and of the backend while typing a
//    scripted stretch, then at rest; A, B, C, then A again.
// 3. Memory and bytes: resident memory with six files open; the .vsix of A
//    and B, of C, and B's binary.
// 5. Highlighting: on every .peras and .apeiron of the repository, the class
//    the grammar gives each token against the class perasc's lexer gives it,
//    read three ways: P1a, this script's own reading of the grammar, no
//    dependency; P1b, VS Code's TextMate engine; P1c, shiki's JavaScript
//    engine, the site's development dependency.
// 6. Answers: bench/query's fifty, through the extension, with A and with B.
//
// Usage: node scripts/bench-vscode.mjs [--check] [--rounds N] [--seconds S] [--only 5,6]
//        --check: criteria 5 (P1a and P1c) and 6 required, one round of the
//        rest, nothing written in bench/vscode.
// VS Code: VSCODE_BIN, or the version pinned below downloaded into
// target/vscode and checked by its SHA-256. It runs under xvfb-run.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { cpus } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

const check = process.argv.includes("--check");
/** @param {string} name @param {number} fallback */
const option = (name, fallback) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? Number(process.argv[at + 1]) : fallback;
};
const onlyAt = process.argv.indexOf("--only");
/** Whether a criterion runs: every one, or those `--only 5,6` names. @param {number} n */
const runs = (n) => onlyAt < 0 || (process.argv[onlyAt + 1] ?? "").split(",").includes(String(n));
const ROUNDS = check ? 1 : option("--rounds", 21);
const SECONDS = check ? 3 : option("--seconds", 60);
const REST = check ? 1 : 10;
const root = join(import.meta.dirname, "..");
const work = join(root, "target", "bench-vscode");
const extension = join(root, "packages", "vscode-peras");
const perasc = join(root, "target", "release", "perasc");
const lsp = join(root, "target", "release", "perasc-lsp");

const VSCODE_VERSION = "1.150.0";
const VSCODE_SHA256 = "eec9b2fef7f202ea964c29f4ad27a0925f5980e4b9932207a6555cd875661105";

/** Runs a command, its output shown, and stops on failure. @param {string} command @param {string[]} args @param {import("node:child_process").SpawnSyncOptions} [options] */
function run(command, args, options = {}) {
  const r = spawnSync(command, args, { stdio: "inherit", cwd: root, ...options });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${command} ${args.join(" ")}: exit ${String(r.status)}`);
}

/** The step under way, so that a run that stops says where (M055). @param {string} what */
const step = (what) => {
  console.log(`== ${what}`);
};

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });

step("build: perasc, perasc-lsp and the lexer's tokens for release; the extension");
run("cargo", ["build", "--release", "--locked", "-p", "perasc", "-p", "perasc-lsp"]);
run("cargo", ["build", "--release", "--locked", "-p", "perasc-syntax", "--example", "tokens"]);
run("pnpm", ["--filter", "vscode-peras", "run", "build"]);
const vsixAB = join(work, "ab.vsix");
const vsixC = join(work, "c.vsix");
run("node", [join(extension, "pack.mjs"), "--out", vsixAB]);
run("node", [join(extension, "pack.mjs"), "--grammar-only", "--out", vsixC]);

/** VS Code's executable: VSCODE_BIN, or the pinned version, checked. */
function vscode() {
  if (process.env.VSCODE_BIN) return process.env.VSCODE_BIN;
  const dir = join(root, "target", "vscode");
  const bin = join(dir, "VSCode-linux-x64", "code");
  if (existsSync(bin)) return bin;
  step(`download VS Code ${VSCODE_VERSION}`);
  mkdirSync(dir, { recursive: true });
  const archive = join(dir, "code.tar.gz");
  run("curl", [
    "-sSfL",
    "--proto",
    "=https",
    "-o",
    archive,
    `https://update.code.visualstudio.com/${VSCODE_VERSION}/linux-x64/stable`,
  ]);
  const sha = createHash("sha256")
    .update(new Uint8Array(readFileSync(archive)))
    .digest("hex");
  if (sha !== VSCODE_SHA256)
    throw new Error(`VS Code's archive: SHA-256 ${sha}, ${VSCODE_SHA256} expected`);
  run("tar", ["-xzf", archive, "-C", dir]);
  return bin;
}
const code = vscode();

// The files every criterion reads, copied out of the repository: the
// keystrokes change them.
const files = execFileSync("git", ["ls-files", "*.peras", "*.apeiron"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\n")
  .filter((f) => f.length > 0);
const programs = join(work, "programs");
cpSync(join(root, "bench", "query", "programs"), programs, { recursive: true });
const largest = files
  .filter((f) => f.endsWith(".peras"))
  .sort((a, b) => statSync(join(root, b)).size - statSync(join(root, a)).size)
  .slice(0, 3);
const typed = join(work, "typed");
mkdirSync(typed);
const typedFiles = largest.map((f, i) => {
  const to = join(typed, `${String(i + 1)}-${basename(f)}`);
  cpSync(join(root, f), to);
  return to;
});

/**
 * Starts VS Code on `folder` with the extension, runs `task` in it, and gives
 * back what it found.
 * @param {string} name @param {Record<string, unknown>} task @param {Record<string, unknown>} [settings]
 * @returns {Record<string, unknown>}
 */
function inVscode(name, task, settings = {}) {
  const dir = join(work, `vscode-${name}`);
  mkdirSync(join(dir, "user", "User"), { recursive: true });
  writeFileSync(
    join(dir, "user", "User", "settings.json"),
    JSON.stringify({
      "peras.perasc": perasc,
      "peras.lsp": lsp,
      "peras.delay": 0,
      "peras.optimize": false,
      "peras.showWelcome": false,
      "telemetry.telemetryLevel": "off",
      "update.mode": "none",
      "extensions.autoUpdate": false,
      "workbench.startupEditor": "none",
      "security.workspace.trust.enabled": false,
      ...settings,
    }),
  );
  const taskFile = join(dir, "task.json");
  const out = join(dir, "out.json");
  writeFileSync(taskFile, JSON.stringify(task));
  const r = spawnSync(
    "xvfb-run",
    [
      "-a",
      code,
      "--no-sandbox",
      "--disable-gpu",
      "--disable-extensions",
      "--user-data-dir",
      join(dir, "user"),
      "--extensions-dir",
      join(dir, "extensions"),
      `--extensionDevelopmentPath=${extension}`,
      `--extensionTestsPath=${join(extension, "dist", "bench.cjs")}`,
      programs,
    ],
    {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PERAS_BENCH: taskFile, PERAS_BENCH_OUT: out },
      timeout: 30 * 60 * 1000,
    },
  );
  if (r.error) throw r.error;
  if (!existsSync(out))
    throw new Error(
      `VS Code (${name}) wrote nothing, exit ${String(r.status)}:\n${(r.stdout + r.stderr).slice(-4000)}`,
    );
  /** @type {unknown} */
  const parsed = JSON.parse(readFileSync(out, "utf8"));
  return /** @type {Record<string, unknown>} */ (parsed);
}

// ---------- 6. The answers ----------

/**
 * @typedef {{ name?: string, what?: string, type?: string, file?: string, at?: string | string[],
 *   symbols?: { name: string, what: string, line: number }[], includes?: string[], names?: string[],
 *   codes?: string[], unchanged?: boolean }} Answer
 * @typedef {{ file: string, kind: string, at?: string, expect: Answer }} Entry
 */
/** @type {unknown} */
const parsedQueries = JSON.parse(
  readFileSync(join(root, "bench", "query", "queries.json"), "utf8"),
);
const queries = /** @type {{ queries: Entry[] }} */ (parsedQueries).queries;

/** Whether an answer is the one expected, as bench-query.mjs judges it. @param {Entry} q @param {unknown} answer */
function right(q, answer) {
  const e = q.expect;
  if (answer === null || answer === undefined) return false;
  const a = /** @type {Answer} */ (answer);
  switch (q.kind) {
    case "hover":
      return a.name === e.name && a.what === e.what && a.type === e.type;
    case "definition":
      return basename(a.file ?? "") === e.file && a.at === e.at;
    case "references":
      return JSON.stringify(a.at) === JSON.stringify(e.at);
    case "symbols":
      return (
        a.symbols?.length === e.symbols?.length &&
        (e.symbols ?? []).every((x, i) => {
          const y = a.symbols?.[i];
          return y?.name === x.name && y.what === x.what && y.line === x.line;
        })
      );
    case "completion":
      return (e.includes ?? []).every((n) => (a.names ?? []).includes(n));
    case "diagnostics":
      return JSON.stringify(a.codes) === JSON.stringify(e.codes);
    case "format":
      return a.unchanged === e.unchanged;
  }
  return false;
}

const asked = queries.map((q) => ({
  kind: q.kind,
  file: join(programs, q.file),
  ...(q.at === undefined ? {} : { at: q.at }),
}));
/** @type {Record<string, { right: number, wrong: string[] }>} */
const answers = {};
for (const backend of runs(6) ? ["serve", "lsp"] : []) {
  step(`6. answers through the extension, backend ${backend}`);
  const found = /** @type {unknown[]} */ (
    inVscode(`answers-${backend}`, { answers: asked }, { "peras.backend": backend }).answers
  );
  const wrong = queries.flatMap((q, i) =>
    right(q, found[i]) ? [] : [`${q.file} ${q.kind} ${q.at ?? ""}: ${JSON.stringify(found[i])}`],
  );
  answers[backend] = { right: queries.length - wrong.length, wrong };
}

// ---------- 5. Highlighting ----------

/** The class perasc's lexer gives a kind of token. @param {string} kind */
function lexerClass(kind) {
  if (kind === "Ident") return "name";
  if (kind === "Int" || kind === "Float") return "number";
  if (kind === "String" || kind.startsWith("Template")) return "string";
  if (kind === "True" || kind === "False") return "constant";
  if (/^(LParen|RParen|LBrace|RBrace|LBracket|RBracket|Comma|Semicolon|Colon|Dot|At)$/.test(kind))
    return "punctuation";
  if (
    /^(Question|FatArrow|Eq|EqEq|Bang|BangEq|Lt|LtEq|Gt|GtEq|Plus|PlusEq|PlusPlus|Minus|MinusEq|MinusMinus|Star|StarEq|Slash|SlashEq|Percent|PercentEq|Amp|AmpAmp|Pipe|PipePipe|Caret|Tilde)$/.test(
      kind,
    )
  )
    return "operator";
  return "keyword";
}

/** Whether a grammar's scopes, innermost last, agree with a lexer's class. @param {string} scopes @param {string} expected */
function agrees(scopes, expected) {
  // Code embedded in a string (a template's `${…}`) starts afresh, as VS
  // Code reads `meta.embedded`.
  const all = scopes.split(" ");
  const reset = all.findLastIndex((x) => x.startsWith("meta.embedded"));
  const s = all
    .slice(reset + 1)
    .filter((x) => x.length > 0 && !x.startsWith("source.") && !x.startsWith("meta."));
  const has = (/** @type {string} */ prefix) => s.some((x) => x.startsWith(prefix));
  switch (expected) {
    case "comment":
      return has("comment");
    case "string":
      return has("string");
    case "number":
      return has("constant.numeric");
    case "constant":
      return has("constant.language");
    case "operator":
      return has("keyword.operator");
    case "keyword":
      return (has("keyword") && !has("keyword.operator")) || has("storage");
    case "name":
      return s.every((x) => x.startsWith("entity.name") || x.startsWith("support.type"));
    case "punctuation":
      return s.length === 0 || s.every((x) => x.startsWith("punctuation"));
  }
  return false;
}

step("5. the lexer's tokens of every .peras and .apeiron");
/** @type {Map<string, [number, number, string][]>} the expected class of each token and comment, offsets in UTF-16 units */
const expected = new Map();
{
  const lines = execFileSync(join(root, "target", "release", "examples", "tokens"), files, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 1 << 28,
  }).split("\n");
  for (const line of lines) {
    if (line.length === 0) continue;
    /** @type {unknown} */
    const parsedLine = JSON.parse(line);
    const dumped = /** @type {{ file: string, tokens: [string, number, number][] }} */ (parsedLine);
    const bytes = readFileSync(join(root, dumped.file));
    /** UTF-16 offset of a byte offset. @param {number} b */
    const units = (b) => bytes.subarray(0, b).toString("utf8").length;
    /** @type {[number, number, string][]} */
    const classes = [];
    let previous = 0;
    for (const [kind, start, end] of dumped.tokens) {
      // A gap holding more than blanks is a comment.
      const gap = bytes.subarray(previous, start).toString("utf8");
      const first = gap.search(/\S/);
      if (first >= 0) {
        const at = units(previous) + gap.slice(0, first).length;
        classes.push([at, at + 1, "comment"]);
      }
      previous = end;
      if (kind === "Error") continue;
      classes.push([units(start), units(end), lexerClass(kind)]);
    }
    const tail = bytes.subarray(previous).toString("utf8");
    const last = tail.search(/\S/);
    if (last >= 0) {
      const at = units(previous) + tail.slice(0, last).length;
      classes.push([at, at + 1, "comment"]);
    }
    expected.set(dumped.file, classes);
  }
}

/**
 * The mismatches of an engine's pieces with the lexer: at the first and the
 * last unit of each token, the scopes there must agree with its class.
 * @param {Map<string, [number, number, string][]>} pieces
 */
function mismatches(pieces) {
  /** @type {string[]} */
  const wrong = [];
  let tokens = 0;
  for (const [file, classes] of expected) {
    const found = pieces.get(file) ?? [];
    const text = readFileSync(join(root, file), "utf8");
    let i = 0;
    /** @param {number} at */
    const scopesAt = (at) => {
      while (i > 0 && (found[i]?.[0] ?? 0) > at) i--;
      while (i < found.length && (found[i]?.[1] ?? 0) <= at) i++;
      const piece = found[i];
      return piece && piece[0] <= at && at < piece[1] ? piece[2] : "";
    };
    for (const [start, end, cls] of classes) {
      tokens++;
      for (const at of start === end - 1 ? [start] : [start, end - 1]) {
        const scopes = scopesAt(at);
        if (!agrees(scopes, cls)) {
          const line = text.slice(0, at).split("\n").length;
          wrong.push(
            `${file}:${String(line)} ${JSON.stringify(text.slice(start, end))} ${cls}, grammar "${scopes}"`,
          );
          break;
        }
      }
    }
  }
  return { tokens, wrong };
}

/** @type {unknown} */
const parsedGrammar = JSON.parse(
  readFileSync(join(root, "website", "src", "peras.tmLanguage.json"), "utf8"),
);
const grammar =
  /** @type {{ name: string, scopeName: string, patterns: Rule[], repository: Record<string, Rule> }} */ (
    parsedGrammar
  );
/** @typedef {{ name?: string, contentName?: string, match?: string, begin?: string, end?: string, include?: string, patterns?: Rule[] }} Rule */

/**
 * P1a: the grammar read by this script, the TextMate rules it uses (match,
 * begin and end, include, patterns) and the regular expressions common to
 * Oniguruma and JavaScript; line by line, as TextMate reads.
 * @param {string} text
 * @returns {[number, number, string][]}
 */
function tokenizeP1a(text) {
  /** @param {Rule[]} rules @returns {Rule[]} */
  const flat = (rules) =>
    rules.flatMap((r) => {
      if (r.include === "$self") return flat(grammar.patterns);
      if (r.include) {
        const target = grammar.repository[r.include.slice(1)];
        if (!target) throw new Error(`grammar: no ${r.include}`);
        return target.match || target.begin ? [target] : flat(target.patterns ?? []);
      }
      return [r];
    });
  const top = flat(grammar.patterns);
  /** @type {Map<string, RegExp>} */
  const compiled = new Map();
  /** @param {string} source */
  const re = (source) => {
    let found = compiled.get(source);
    if (!found) {
      found = new RegExp(source, "g");
      compiled.set(source, found);
    }
    return found;
  };
  /** @type {[number, number, string][]} */
  const out = [];
  /** @type {{ rule: Rule, end: RegExp }[]} */
  const stack = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    let pos = 0;
    while (pos <= line.length) {
      const inside = stack[stack.length - 1];
      /** @param {Rule} r */
      const names = (r) => [r.name ?? "", r.contentName ?? ""];
      const scope = [grammar.scopeName, ...stack.flatMap((s) => names(s.rule))]
        .filter((x) => x.length > 0)
        .join(" ");
      /** @type {{ index: number, length: number, rule?: Rule, end?: boolean } | undefined} */
      let best;
      if (inside) {
        inside.end.lastIndex = pos;
        const m = inside.end.exec(line);
        if (m) best = { index: m.index, length: m[0].length, end: true };
      }
      for (const r of inside ? flat(inside.rule.patterns ?? []) : top) {
        const regex = re(r.match ?? r.begin ?? "");
        regex.lastIndex = pos;
        const m = regex.exec(line);
        if (m && (!best || m.index < best.index))
          best = { index: m.index, length: m[0].length, rule: r };
      }
      if (!best) {
        if (pos < line.length) out.push([offset + pos, offset + line.length, scope]);
        break;
      }
      if (best.index > pos) out.push([offset + pos, offset + best.index, scope]);
      const from = offset + best.index;
      const to = from + best.length;
      if (best.end && inside) {
        // The end of a rule is in its name, not its content's.
        const outside = [grammar.scopeName, ...stack.slice(0, -1).flatMap((x) => names(x.rule))];
        out.push([
          from,
          to,
          [...outside, inside.rule.name ?? ""].filter((x) => x.length > 0).join(" "),
        ]);
        stack.pop();
      } else if (best.rule?.begin && best.rule.end) {
        out.push([from, to, `${scope} ${best.rule.name ?? ""}`.trim()]);
        stack.push({ rule: best.rule, end: new RegExp(best.rule.end, "g") });
      } else {
        out.push([from, to, `${scope} ${best.rule?.name ?? ""}`.trim()]);
      }
      pos = best.index + Math.max(best.length, 1);
      if (best.length === 0 && best.index >= line.length) break;
    }
    offset += line.length + 1;
  }
  return out.filter(([a, b]) => b > a);
}

const t0 = performance.now();
const none = { tokens: 0, wrong: /** @type {string[]} */ ([]) };
const p1a = !runs(5)
  ? none
  : mismatches(new Map(files.map((f) => [f, tokenizeP1a(readFileSync(join(root, f), "utf8"))])));
const p1aTime = performance.now() - t0;

step("5. P1c: shiki's JavaScript engine");
/** @type {{ tokens: number, wrong: string[] }} */
let p1c = none;
let p1cTime = 0;
if (runs(5)) {
  const require = createRequire(join(root, "website", "package.json"));
  /** @type {unknown} */
  const coreModule = await import(pathToFileURL(require.resolve("shiki/core")).href);
  /** @type {unknown} */
  const engineModule = await import(pathToFileURL(require.resolve("shiki/engine/javascript")).href);
  const core =
    /** @type {{ createHighlighterCore: (o: unknown) => Promise<{ codeToTokens: (code: string, o: unknown) => { tokens: { content: string, offset: number, explanation?: { content: string, scopes: { scopeName: string }[] }[] }[][] } }> }} */ (
      coreModule
    );
  const engine = /** @type {{ createJavaScriptRegexEngine: () => unknown }} */ (engineModule);
  const start = performance.now();
  const highlighter = await core.createHighlighterCore({
    langs: [{ ...grammar, name: "peras" }],
    themes: [{ name: "plain", settings: [] }],
    engine: engine.createJavaScriptRegexEngine(),
  });
  /** @type {Map<string, [number, number, string][]>} */
  const pieces = new Map();
  for (const f of files) {
    const text = readFileSync(join(root, f), "utf8");
    /** @type {[number, number, string][]} */
    const out = [];
    for (const line of highlighter.codeToTokens(text, {
      lang: "peras",
      theme: "plain",
      includeExplanation: true,
    }).tokens)
      for (const token of line) {
        let at = token.offset;
        for (const part of token.explanation ?? []) {
          out.push([at, at + part.content.length, part.scopes.map((s) => s.scopeName).join(" ")]);
          at += part.content.length;
        }
      }
    pieces.set(f, out);
  }
  p1c = mismatches(pieces);
  p1cTime = performance.now() - start;
}

step("5. P1b: VS Code's TextMate engine");
const p1bStart = performance.now();
// P1b takes VS Code minutes to read every file: measured, not checked.
const captured = /** @type {{ file: string, tokens: [number, number, string][] }[]} */ (
  !runs(5) || check
    ? []
    : inVscode(
        "highlight",
        { highlight: files.map((f) => join(root, f)) },
        { "peras.backend": "none" },
      ).highlight
);
const p1b =
  captured.length === 0
    ? none
    : mismatches(new Map(captured.map((c) => [c.file.slice(root.length + 1), c.tokens])));
const p1bTime = performance.now() - p1bStart;

// ---------- 1, 2, 3. Speed, CPU, memory ----------

step(`1. a keystroke to the error drawn, ${String(ROUNDS)} rounds on ${largest.join(", ")}`);
const typing = /** @type {Record<string, Record<string, number[]>>} */ (
  !runs(1)
    ? {}
    : inVscode("typing", { typing: { files: typedFiles, rounds: ROUNDS, perasc } }).typing
);

step(`2. CPU: ${String(SECONDS)} s typed, ${String(REST)} s at rest, for A, B, C and A again`);
const cpu =
  /** @type {{ option: string, keystrokes: number, wall: number, typing: { host: number, backend: number }, rest: { host: number, backend: number } }[]} */ (
    !runs(2)
      ? []
      : inVscode("cpu", {
          cpu: {
            file: typedFiles[0],
            seconds: SECONDS,
            rest: REST,
            options: ["serve", "lsp", "none", "serve again"],
          },
        }).cpu
  );

step("3. memory with six files open");
const six = [
  "stats.peras",
  "report.peras",
  ...files.filter((f) => f.endsWith(".peras")).slice(0, 4),
].map((f) => (f.includes("/") ? join(root, f) : join(programs, f)));
const memory = /** @type {{ option: string, host: number, backend: number }[]} */ (
  !runs(3)
    ? []
    : inVscode("memory", {
        memory: { files: six, options: ["serve", "lsp", "none", "serve again"] },
      }).memory
);

// ---------- The report ----------

/** @param {number[]} xs */
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
};
/**
 * The median of the ratios round by round, with its 95 % interval by the
 * order statistics of the binomial (as scripts/ab-data.mjs gives it).
 * @param {number[]} a @param {number[]} b
 */
function ratio(a, b) {
  const r = a.map((x, i) => x / (b[i] ?? x)).sort((x, y) => x - y);
  const n = r.length;
  const k = Math.max(0, Math.floor(n / 2 - 0.98 * Math.sqrt(n)));
  return { median: median(r), low: r[k] ?? 0, high: r[n - 1 - k] ?? 0 };
}
const f2 = (/** @type {number} */ x) => x.toFixed(2);
const f3 = (/** @type {number} */ x) => x.toFixed(3);
const kib = (/** @type {number} */ x) => `${(x / 1024).toFixed(0)} KiB`;
const mib = (/** @type {number} */ x) => `${(x / 1048576).toFixed(1)} MiB`;

const report = [
  `Machine: ${cpus()[0]?.model ?? "unknown"}, ${String(cpus().length)} cores; Node ${process.version}; VS Code ${VSCODE_VERSION} under xvfb-run; ${String(ROUNDS)} rounds; perasc and perasc-lsp built for release.`,
  "",
  "### 6. The answers through the extension",
  "",
  ...Object.entries(answers).map(
    ([b, a]) =>
      `- ${b === "serve" ? "A, perasc serve" : "B, perasc-lsp"}: ${String(a.right)} of ${String(queries.length)} right.`,
  ),
  "",
  "### 5. Highlighting: the grammar's class against the lexer's",
  "",
  "| Reading | Tokens | Mismatches | Time | Needs |",
  "| --- | --: | --: | --: | --- |",
  `| P1a, this script | ${String(p1a.tokens)} | ${String(p1a.wrong.length)} | ${(p1aTime / 1000).toFixed(1)} s | nothing |`,
  captured.length === 0
    ? "| P1b, VS Code | not run with --check | | | VS Code downloaded |"
    : `| P1b, VS Code | ${String(p1b.tokens)} | ${String(p1b.wrong.length)} | ${(p1bTime / 1000).toFixed(1)} s | VS Code downloaded |`,
  `| P1c, shiki's JavaScript engine | ${String(p1c.tokens)} | ${String(p1c.wrong.length)} | ${(p1cTime / 1000).toFixed(1)} s | shiki |`,
  "",
  ...(p1a.wrong.length + p1b.wrong.length + p1c.wrong.length > 0
    ? [
        "Mismatches, the first ten of each:",
        "",
        ...[
          { n: "P1a", r: p1a },
          { n: "P1b", r: p1b },
          { n: "P1c", r: p1c },
        ].flatMap(({ n, r }) => r.wrong.slice(0, 10).map((w) => `- ${n}: \`${w}\``)),
        "",
      ]
    : []),
  "### 1. A keystroke to the error drawn",
  "",
  "| File | A, serve | B, perasc-lsp | A again | perasc check | B/A | A again/A (A/A) | A/check |",
  "| --- | --: | --: | --: | --: | --: | --: | --: |",
  ...Object.entries(typing).map(([file, t]) => {
    const a = t.serve ?? [];
    const b = t.lsp ?? [];
    const aa = t["serve again"] ?? [];
    const c = t["perasc check"] ?? [];
    const ba = ratio(b, a);
    const aaa = ratio(aa, a);
    const ac = ratio(a, c);
    return `| ${file} | ${f2(median(a))} ms | ${f2(median(b))} ms | ${f2(median(aa))} ms | ${f2(median(c))} ms | ${f3(ba.median)} (${f3(ba.low)}–${f3(ba.high)}) | ${f3(aaa.median)} (${f3(aaa.low)}–${f3(aaa.high)}) | ${f3(ac.median)} (${f3(ac.low)}–${f3(ac.high)}) |`;
  }),
  "",
  `### 2. CPU: ${String(SECONDS)} s typed, then ${String(REST)} s at rest`,
  "",
  "| Option | Keystrokes | Typing: host | Typing: backend | Rest: host | Rest: backend |",
  "| --- | --: | --: | --: | --: | --: |",
  ...cpu.map(
    (c) =>
      `| ${c.option} | ${String(c.keystrokes)} | ${String(c.typing.host)} ms | ${String(c.typing.backend)} ms | ${String(c.rest.host)} ms | ${String(c.rest.backend)} ms |`,
  ),
  "",
  "### 3. Memory with six files open, and bytes",
  "",
  "| Option | Extension host | Backend | Together |",
  "| --- | --: | --: | --: |",
  ...memory.map(
    (m) => `| ${m.option} | ${mib(m.host)} | ${mib(m.backend)} | ${mib(m.host + m.backend)} |`,
  ),
  "",
  `- The .vsix of A and B: ${kib(statSync(vsixAB).size)} (${String(statSync(vsixAB).size)} bytes); of C, the grammar alone: ${kib(statSync(vsixC).size)} (${String(statSync(vsixC).size)} bytes).`,
  `- B's binary, perasc-lsp, beside perasc: ${kib(statSync(lsp).size)} (${String(statSync(lsp).size)} bytes); perasc: ${kib(statSync(perasc).size)}.`,
];
console.log(report.join("\n"));

const failed = [
  ...Object.entries(answers).flatMap(([b, a]) =>
    a.right === queries.length ? [] : [`${b}: ${a.wrong.join("; ")}`],
  ),
  ...(p1a.wrong.length > 0 ? [`P1a: ${String(p1a.wrong.length)} mismatches`] : []),
  ...(p1c.wrong.length > 0 ? [`P1c: ${String(p1c.wrong.length)} mismatches`] : []),
];
if (check) {
  if (failed.length > 0) throw new Error(`bench-vscode: ${failed.join("\n")}`);
} else {
  const out = join(root, "bench", "vscode");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "CURRENT.md"), `${report.join("\n")}\n`);
  writeFileSync(
    join(out, "results.json"),
    `${JSON.stringify({ machine: cpus()[0]?.model, vscode: VSCODE_VERSION, rounds: ROUNDS, seconds: SECONDS, answers, highlight: { p1a, p1b, p1c, p1aTime, p1bTime, p1cTime }, typing, cpu, memory, bytes: { ab: statSync(vsixAB).size, c: statSync(vsixC).size, lsp: statSync(lsp).size, perasc: statSync(perasc).size } }, null, 2)}\n`,
  );
}
