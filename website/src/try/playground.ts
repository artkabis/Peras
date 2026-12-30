// The page "Try Peras" (decision 0072): a source, its diagnostics as
// `perasc` gives them, and the functions it exports run, with nothing
// installed. A program that exports `frame` draws, and is drawn again as it is
// written (idea I137). The compiler runs in a worker; the module built runs in
// a worker of its own, stopped after five seconds.

import type { Built } from "./compilers.ts";
import { pictures, sourceOf, values, type Example } from "./examples.ts";
import { moduleOf } from "./module.ts";
import { draws, Picture, type Told } from "./picture.ts";

const words = JSON.parse(document.body.dataset.words ?? "{}") as Record<string, string>;
const word = (key: string): string => words[key] ?? key;
const root = document.body.dataset.root ?? "";
const lang = document.body.dataset.lang === "fr" ? "fr" : "en";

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

  async load(url: string): Promise<number> {
    const answer = await this.ask({ url });
    if (answer.error !== undefined) throw new Error(answer.error);
    return answer.ms;
  }

  /** Builds `source`; what the compiler says of it is in `lang`. */
  async compile(source: string, lang = "en"): Promise<{ built: Built; ms: number }> {
    const answer = await this.ask({ source, lang });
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

/** The compiler's module, `perasc` for wasm32-wasip1, as the site publishes it. */
const compilerUrl = `${root}try/perasc.wasm`;

/** Runs every exported function without parameters of a module built. */
function runExports(built: Built): Promise<[string, string][]> {
  const { loader, release } = moduleOf(built);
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
    URL.revokeObjectURL(script);
    release();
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
function mountPlayground(mount: HTMLElement): void {
  const compiler = new Compiler();
  const loaded = compiler.load(compilerUrl);
  // One who wants less movement sees one image, and asks for the others.
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const choose = document.createElement("select");
  choose.setAttribute("aria-label", word("tryExample"));
  const offered = new Map<string, Example>();
  for (const [label, list] of [
    ["tryPictures", pictures],
    ["tryValues", values],
  ] as const) {
    const group = document.createElement("optgroup");
    group.label = word(label);
    for (const example of list) {
      offered.set(example.id, example);
      group.append(new Option(example.name[lang], example.id));
    }
    choose.append(group);
  }
  const about = document.createElement("p");
  about.className = "try-about";
  const editor = document.createElement("textarea");
  editor.spellcheck = false;
  editor.setAttribute("aria-label", word("trySource"));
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

  /** What the compiler said, and how the picture goes. */
  let [said, goes] = ["", ""];
  const tell = (): void => {
    status.textContent = said + goes;
  };
  const picture = new Picture((told: Told) => {
    if ("stopped" in told) {
      goes = "";
      results.textContent = told.stopped ?? word("tryStopped");
    } else {
      const ms = told.ms.toLocaleString(lang, { maximumFractionDigits: 1 });
      goes =
        told.rate === null
          ? ""
          : ` · ${told.rate.toFixed(0)} ${word("tryRate")}, ${ms} ms ${word("tryEach")}`;
    }
    tell();
  });
  picture.canvas.className = "try-picture";
  picture.canvas.hidden = true;
  picture.canvas.setAttribute("role", "img");
  mount.replaceChildren(bar, about, picture.canvas, status, report, results, editor);

  let last: Built | undefined;
  let pending = 0;
  const compile = async (): Promise<void> => {
    const ticket = ++pending;
    try {
      await loaded;
      const { built, ms } = await compiler.compile(editor.value, lang);
      if (ticket !== pending) return;
      last = built;
      // The first result, which the benchmark of decision 0072 times.
      if (performance.getEntriesByName("peras-try-first").length === 0) {
        performance.mark("peras-try-first");
      }
      report.textContent = diagnostics(built.report);
      const right = built.wasm.length > 0;
      said = right
        ? `${word("tryBuilt")}${lang === "fr" ? "\u00a0" : ""}: ${String(built.wasm.length)} ${word("tryBytes")}, ${ms.toFixed(0)} ms`
        : word("tryErrors");
      run.disabled = !right;
      // While a program is being written and is not right yet, the picture of
      // the last one that was goes on.
      if (right) {
        [goes, results.textContent] = ["", ""];
        picture.canvas.hidden = !draws(built);
        if (draws(built)) picture.play(built, still);
        else picture.stop();
      }
    } catch (error) {
      said = `${word("tryNoCompiler")} (${String(error)})`;
      run.disabled = true;
    }
    tell();
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  editor.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => void compile(), 150);
  });
  const open = (id: string): void => {
    const example = offered.get(id);
    if (example === undefined) return;
    choose.value = id;
    editor.value = sourceOf(example, lang);
    editor.scrollTop = 0;
    about.textContent = example.about[lang];
    picture.canvas.setAttribute("aria-label", example.name[lang]);
    void compile();
  };
  choose.addEventListener("change", () => {
    open(choose.value);
    // The address leads to the example, to be kept or sent.
    history.replaceState(null, "", `#${choose.value}`);
  });
  run.addEventListener("click", () => {
    if (last === undefined) return;
    results.textContent = "";
    if (draws(last)) {
      picture.play(last);
      return;
    }
    void runExports(last).then((out) => {
      results.textContent =
        out.length === 0
          ? word("tryNoExports")
          : out.map(([name, value]) => (name ? `${name}() = ${value}` : value)).join("\n");
    });
  });
  const asked = location.hash.slice(1);
  open(offered.has(asked) ? asked : (pictures[0]?.id ?? "fib"));

  // What the benchmark of decision 0072 drives: the same worker, the same
  // functions, under a key each.
  const drivers = new Map<string, { compiler: Compiler; last?: Built }>();
  const driver = (key: string): { compiler: Compiler; last?: Built } => {
    const found = drivers.get(key);
    if (found === undefined) throw new Error(`no compiler ${key}`);
    return found;
  };
  Object.assign(globalThis, {
    perasTry: {
      load: (key: string): Promise<number> => {
        const compiler = new Compiler();
        drivers.set(key, { compiler });
        return compiler.load(compilerUrl);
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
if (mount) mountPlayground(mount);
