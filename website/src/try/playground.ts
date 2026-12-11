// The page "Try Peras" (decision 0072): a source, its diagnostics as
// `perasc` gives them, and the functions it exports run, with nothing
// installed. The compiler runs in a worker; the module built runs in a
// worker of its own, stopped after five seconds.

import type { Built, Option } from "./compilers.ts";

const words = JSON.parse(document.body.dataset.words ?? "{}") as Record<string, string>;
const word = (key: string): string => words[key] ?? key;
const root = document.body.dataset.root ?? "";

/** The examples offered, each a whole module. */
const examples: Record<string, string> = {
  fib: `export fn fib(n: i32): i32 {
  if (n < 2) {
    return n;
  }
  return fib(n - 1) + fib(n - 2);
}

export fn first(): i32 {
  return fib(20);
}
`,
  structures: `struct Point {
  x: f64;
  y: f64;
}

fn length(p: Point): f64 {
  return (p.x * p.x + p.y * p.y).sqrt();
}

export fn diagonal(): f64 {
  return length(Point(3.0, 4.0));
}
`,
  strings: `export fn shout(): String {
  const words = "the limit on the unlimited".split(" ");
  let out = "";
  for (let i = 0; i < words.length; i++) {
    out += words[i].toUpperCase();
    out += "!";
  }
  return out;
}
`,
  error: `export fn half(n: i32): i32 {
  return n / 2.0;
}
`,
};

/** A diagnostic of `perasc --json`, the fields shown. */
interface Diagnostic {
  code: string;
  severity: string;
  message: { text: string };
  labels: {
    primary: boolean;
    range: { start: { line: number; column: number } };
    message?: { text: string };
  }[];
  cause?: { text: string };
  fix?: { message: { text: string } };
}

interface Report {
  files: { diagnostics: Diagnostic[] }[];
}

/** The compiler's worker, and its answers by request. */
class Compiler {
  private readonly worker = new Worker(new URL("./worker.ts", import.meta.url), {
    type: "module",
  });
  private next = 0;
  private readonly waiting = new Map<number, (answer: Answer) => void>();

  constructor() {
    this.worker.addEventListener("message", (event: MessageEvent<Answer>) => {
      this.waiting.get(event.data.id)?.(event.data);
      this.waiting.delete(event.data.id);
    });
  }

  private ask(request: object): Promise<Answer> {
    const id = this.next++;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.worker.postMessage({ id, ...request });
    });
  }

  async load(option: Option, url: string): Promise<number> {
    const answer = await this.ask({ load: option, url });
    if (answer.error !== undefined) throw new Error(answer.error);
    return answer.ms;
  }

  async compile(source: string): Promise<{ built: Built; ms: number }> {
    const answer = await this.ask({ source });
    if (answer.error !== undefined || answer.built === undefined) {
      throw new Error(answer.error ?? "no answer");
    }
    return { built: answer.built, ms: answer.ms };
  }
}

interface Answer {
  id: number;
  ms: number;
  built?: Built;
  error?: string;
}

/** The module's file a compiler of each option is published as. */
const files: Record<Option, string> = { w1: "perasc-web.wasm", w2: "perasc.wasm" };

/** Runs every exported function without parameters of a module built. */
function runExports(built: Built): Promise<[string, string][]> {
  const wasm = URL.createObjectURL(
    new Blob([new Uint8Array(built.wasm)], { type: "application/wasm" }),
  );
  const js = built.js.replace(
    'new URL("./main.wasm", import.meta.url)',
    `new URL(${JSON.stringify(wasm)})`,
  );
  const loader = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
  const runner = `
const show = (v) => typeof v === "string" ? JSON.stringify(v)
  : v !== null && typeof v === "object" && Symbol.iterator in v ? "[" + [...v].map(show).join(", ") + "]"
  : String(v);
const m = await import(${JSON.stringify(loader)});
const out = [];
for (const [name, f] of Object.entries(m)) {
  if (typeof f !== "function" || f.length !== 0 || name.startsWith("__")) continue;
  if (/^class[\\s{]/.test(Function.prototype.toString.call(f))) continue;
  try { out.push([name, show(f())]); } catch (e) { out.push([name, String(e)]); }
}
postMessage(out);`;
  const script = URL.createObjectURL(new Blob([runner], { type: "text/javascript" }));
  const worker = new Worker(script, { type: "module" });
  return new Promise<[string, string][]>((resolve) => {
    const stop = setTimeout(() => {
      resolve([["", word("tryStopped")]]);
    }, 5000);
    worker.addEventListener("message", (event: MessageEvent<[string, string][]>) => {
      clearTimeout(stop);
      resolve(event.data);
    });
    worker.addEventListener("error", (event) => {
      clearTimeout(stop);
      resolve([["", event.message]]);
    });
  }).finally(() => {
    worker.terminate();
    for (const url of [wasm, loader, script]) URL.revokeObjectURL(url);
  });
}

/** The diagnostics of a report, as `perasc` writes them. */
function diagnostics(report: string): string {
  const parsed = JSON.parse(report) as Report;
  const lines: string[] = [];
  for (const d of parsed.files.flatMap((file) => file.diagnostics)) {
    lines.push(`${d.severity}[${d.code}]: ${d.message.text}`);
    for (const label of d.labels) {
      const { line, column } = label.range.start;
      const text = label.message ? `: ${label.message.text}` : "";
      lines.push(`  --> main.peras:${String(line)}:${String(column)}${text}`);
    }
    if (d.cause) lines.push(`  = ${d.cause.text}`);
    if (d.fix) lines.push(`  = fix: ${d.fix.message.text}`);
  }
  return lines.join("\n");
}

/** Builds the page's playground inside `mount`. */
function mountPlayground(mount: HTMLElement, option: Option): void {
  const compiler = new Compiler();
  const loaded = compiler.load(option, `${root}try/${files[option]}`);

  const choose = document.createElement("select");
  choose.setAttribute("aria-label", word("tryExample"));
  for (const name of Object.keys(examples)) choose.append(new Option(name, name));
  const editor = document.createElement("textarea");
  editor.spellcheck = false;
  editor.setAttribute("aria-label", word("trySource"));
  editor.value = examples.fib ?? "";
  const run = document.createElement("button");
  run.type = "button";
  run.textContent = word("tryRun");
  const status = document.createElement("p");
  status.className = "try-status";
  status.textContent = word("tryLoading");
  const report = document.createElement("pre");
  report.className = "try-report";
  const results = document.createElement("pre");
  results.className = "try-results";
  const bar = document.createElement("div");
  bar.className = "try-bar";
  bar.append(choose, run);
  mount.replaceChildren(bar, editor, status, report, results);

  let last: Built | undefined;
  let pending = 0;
  const compile = async (): Promise<void> => {
    const ticket = ++pending;
    try {
      await loaded;
      const { built, ms } = await compiler.compile(editor.value);
      if (ticket !== pending) return;
      last = built;
      // The first result, which the benchmark of decision 0072 times.
      if (performance.getEntriesByName("peras-try-first").length === 0) {
        performance.mark("peras-try-first");
      }
      report.textContent = diagnostics(built.report);
      status.textContent =
        built.wasm.length > 0
          ? `${word("tryBuilt")}: ${String(built.wasm.length)} ${word("tryBytes")}, ${ms.toFixed(0)} ms`
          : word("tryErrors");
      run.disabled = built.wasm.length === 0;
    } catch (error) {
      status.textContent = `${word("tryNoCompiler")} (${String(error)})`;
      run.disabled = true;
    }
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  editor.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => void compile(), 150);
  });
  choose.addEventListener("change", () => {
    editor.value = examples[choose.value] ?? "";
    results.textContent = "";
    void compile();
  });
  run.addEventListener("click", () => {
    if (last === undefined) return;
    void runExports(last).then((out) => {
      results.textContent =
        out.length === 0
          ? word("tryNoExports")
          : out.map(([name, value]) => (name ? `${name}() = ${value}` : value)).join("\n");
    });
  });
  void compile();

  // What the benchmark of decision 0072 drives: the same worker, the same
  // functions, for either option.
  const drivers = new Map<string, { compiler: Compiler; last?: Built }>();
  const driver = (key: string): { compiler: Compiler; last?: Built } => {
    const found = drivers.get(key);
    if (found === undefined) throw new Error(`no compiler ${key}`);
    return found;
  };
  Object.assign(globalThis, {
    perasTry: {
      load: (key: string, other: Option): Promise<number> => {
        const compiler = new Compiler();
        drivers.set(key, { compiler });
        return compiler.load(other, `${root}try/${files[other]}`);
      },
      compile: async (key: string, source: string) => {
        const held = driver(key);
        const { built, ms } = await held.compiler.compile(source);
        held.last = built;
        const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(built.wasm));
        const sha = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0"));
        return { ms, report: built.report, js: built.js, sha: sha.join(""), memory: built.memory };
      },
      time: async (key: string, source: string) => {
        const start = performance.now();
        const { built, ms } = await driver(key).compiler.compile(source);
        return { trip: performance.now() - start, worker: ms, memory: built.memory };
      },
      run: (key: string): Promise<[string, string][]> => {
        const last = driver(key).last;
        return last === undefined ? Promise.resolve([]) : runExports(last);
      },
    },
  });
}

const mount = document.getElementById("peras-try");
const asked = new URLSearchParams(location.search).get("option") ?? mount?.dataset.option;
if (mount) mountPlayground(mount, asked === "w1" ? "w1" : "w2");
