// What the home page knows of the repository: the figures of the results
// files, the bugs and what the compiler says of them today, the version, the
// phases done, and every page of the documentation. Read when the page is
// built, so that it cannot say what is no longer so.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { bugs, tally, type Bug, type Stop } from "../../examples/observatory/src/recorded.ts";
import { races, type Race } from "../../examples/observatory/src/races.ts";
import { load, type Spread } from "../../examples/observatory/src/wins.ts";
import { sections, type Lang } from "../nav.ts";

export const home = dirname(fileURLToPath(import.meta.url));
export const root = join(home, "..", "..");
/** The compiler that says the refusals: the one `cargo build --release -p perasc` gives. */
export const perasc = process.env.PERASC ?? join(root, "target", "release", "perasc");

const read = (path: string): string => readFileSync(join(root, path), "utf8");

/** What the compiler says of a program it refuses. */
export interface Refusal {
  code: string;
  /** The error in a few words. */
  said: string;
  /** Where: the line, and its columns, both from 1; the last column is not in it. */
  line: number;
  from: number;
  to: number;
  label: string;
  why: string;
  fix: string;
}

export interface Shown {
  file: string;
  source: string;
  refusal: Refusal;
  typescript: Stop;
}

export interface Entry {
  path: string;
  title: string;
}

export interface Facts {
  races: Race[];
  /** The dashboard's memory at its peak and its bytes, over TypeScript's. */
  memory: Spread;
  bytes: Spread;
  /** How many bugs each stops where, of all. */
  bugs: { all: number; typescript: Record<Stop, number>; peras: Record<Stop, number> };
  shown: Map<string, Shown>;
  version: string;
  phases: number;
  published: boolean;
  /** The documentation's pages, by section, as the site's menu orders them. */
  sections: { title: string; pages: Entry[] }[];
  decisions: Entry[];
  errors: Entry[];
  titles: Map<string, string>;
}

/** The JSON of `perasc check --json`, for what is read of it. */
interface Report {
  files: {
    diagnostics: {
      code: string;
      message: { text: string };
      labels: {
        primary: boolean;
        range: { start: { line: number; column: number }; end: { line: number; column: number } };
        message?: { text: string };
      }[];
      cause: { text: string };
      fix: { message: { text: string } };
    }[];
  }[];
}

/** What the compiler says of `file`, which it must refuse with one error. */
function refused(file: string, lang: Lang): Refusal {
  let out = "";
  try {
    execFileSync(perasc, ["check", file, "--lang", lang, "--json"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    out = (error as { stdout?: string }).stdout ?? "";
    if (out === "") throw error;
  }
  if (out === "") throw new Error(`${file}: perasc accepts it, and the home page shows it refused`);
  const found = (JSON.parse(out) as Report).files.flatMap((f) => f.diagnostics);
  const [first] = found;
  const label = first?.labels.find((l) => l.primary);
  if (first === undefined || found.length > 1 || label === undefined) {
    throw new Error(`${file}: the home page shows one refusal, its place and its fix`);
  }
  return {
    code: first.code,
    said: first.message.text,
    line: label.range.start.line,
    from: label.range.start.column,
    to: label.range.end.column,
    label: label.message?.text ?? "",
    why: first.cause.text,
    fix: first.fix.message.text,
  };
}

/** The title of a page of docs/<lang>/: its first heading. */
function titleOf(lang: Lang, path: string): string {
  const title = /^# (.+)$/m.exec(read(`docs/${lang}/${path}.md`))?.[1];
  if (title === undefined) throw new Error(`docs/${lang}/${path}.md: no title`);
  return title.replaceAll("`", "");
}

/** Every page of docs/<lang>/, by its path without `.md`. */
export function pagesOf(lang: Lang): string[] {
  const base = join(root, "docs", lang);
  return readdirSync(base, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => relative(base, join(entry.parentPath, entry.name)).replace(/\.md$/, ""))
    .sort();
}

/** What the page says in `lang`, the bugs shown among those of bench/web-bugs/. */
export function facts(lang: Lang, shown: readonly string[]): Facts {
  if (!existsSync(perasc)) {
    throw new Error(`no compiler at ${perasc}: run cargo build --release -p perasc`);
  }
  const all: Bug[] = bugs(read("bench/web-bugs/RESULTS.md"));
  const version = /^version = "([\d.]+)"$/m.exec(read("Cargo.toml"))?.[1];
  if (version === undefined) throw new Error("Cargo.toml: no version");
  const pages = pagesOf(lang);
  const titles = new Map(pages.map((path) => [path, titleOf(lang, path)]));
  const entry = (path: string): Entry => {
    const title = titles.get(path);
    if (title === undefined) throw new Error(`the home page names docs/${lang}/${path}.md`);
    return { path, title };
  };
  const listed = sections.map((section) => ({
    title: section.title[lang],
    pages: section.pages.filter((path) => !path.startsWith("decisions/")).map(entry),
  }));
  // A page the menu leaves out is still one of the site's.
  const named = new Set(listed.flatMap((section) => section.pages.map((page) => page.path)));
  const left = pages.filter(
    (path) => !named.has(path) && !/^(decisions|errors)\//.test(path) && path !== "index",
  );
  listed.at(-1)?.pages.push(...left.map(entry));
  // A section of one page, the errors' index, goes with the one before it.
  const kept = listed.flatMap((section, i) => {
    const next = listed[i + 1];
    if (i > 0 && section.pages.length === 1) return [];
    const pages = next?.pages.length === 1 ? [...section.pages, ...next.pages] : section.pages;
    return [{ ...section, pages }];
  });
  const { figures } = load(read);
  return {
    races: races(figures),
    memory: figures.dataMemory,
    bytes: figures.dataBytes,
    bugs: {
      all: all.length,
      typescript: tally(all, "typescript"),
      peras: tally(all, "peras"),
    },
    shown: new Map(
      shown.map((name) => {
        const file = `bench/web-bugs/${name}.apeiron`;
        const [id = ""] = name.split("-");
        const bug = all.find((one) => one.name.startsWith(`${id} `));
        if (bug === undefined) throw new Error(`${name}: not in bench/web-bugs/RESULTS.md`);
        return [
          name,
          { file, source: read(file), refusal: refused(file, lang), typescript: bug.typescript },
        ];
      }),
    ),
    version,
    phases: read(`docs/${lang}/reference/roadmap.md`).match(/^## Phase \d+/gm)?.length ?? 0,
    // The mark the packages' READMEs carry until they are on npm (docs/en/publishing.md).
    published: !read("npm/perasc/README.md").includes("<!-- not published -->"),
    sections: kept,
    decisions: pages.filter((path) => path.startsWith("decisions/")).map(entry),
    errors: pages.filter((path) => /^errors\/E\d+$/.test(path)).map(entry),
    titles,
  };
}
