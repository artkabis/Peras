// Decision 0061's measures, run inside VS Code by scripts/bench-vscode.mjs
// (`--extensionTestsPath`): it reads its task from PERAS_BENCH, writes what it
// found to PERAS_BENCH_OUT, and asks everything through VS Code's own
// commands, as a user's editor would. Not shipped: pack.mjs leaves it out.

import { execFile } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { performance } from "node:perf_hooks";
import * as vscode from "vscode";
import { type Api, characters } from "./extension.ts";

interface Query {
  file: string;
  kind: string;
  at?: string;
}

interface Task {
  answers?: Query[];
  highlight?: string[];
  typing?: { files: string[]; rounds: number; perasc: string };
  cpu?: { file: string; seconds: number; rest: number; options: string[] };
  memory?: { files: string[]; options: string[] };
}

const settle = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** Bounds a wait (M055): a step that does not end says where it stopped. */
async function bounded<T>(what: string, ms: number, promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what}: no answer in ${String(ms)} ms`));
    }, ms);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** A VS Code position of Peras's `line:column`, columns in characters from 1. */
function position(document: vscode.TextDocument, at: string): vscode.Position {
  const [line = 1, column = 1] = at.split(":").map(Number);
  const text = document.lineAt(line - 1).text;
  let units = 0;
  let chars = 1;
  for (const char of text) {
    if (chars >= column) break;
    units += char.length;
    chars++;
  }
  return new vscode.Position(line - 1, units);
}

/** Peras's `line:column` of a VS Code position. */
function at(document: vscode.TextDocument, p: vscode.Position): string {
  const text = document.lineAt(p.line).text.slice(0, p.character);
  return `${String(p.line + 1)}:${String(characters(text) + 1)}`;
}

/** The diagnostics of a file once they change, or as they are after `ms`. */
function nextDiagnostics(uri: vscode.Uri, ms: number, until: (d: vscode.Diagnostic[]) => boolean) {
  return new Promise<vscode.Diagnostic[]>((resolve) => {
    const now = vscode.languages.getDiagnostics(uri);
    if (until(now)) {
      resolve(now);
      return;
    }
    const timer = setTimeout(() => {
      listener.dispose();
      resolve(vscode.languages.getDiagnostics(uri));
    }, ms);
    const listener = vscode.languages.onDidChangeDiagnostics((e) => {
      if (!e.uris.some((u) => u.toString() === uri.toString())) return;
      const found = vscode.languages.getDiagnostics(uri);
      if (!until(found)) return;
      clearTimeout(timer);
      listener.dispose();
      resolve(found);
    });
  });
}

/** Criterion 6: each query of bench/query through VS Code's commands, answered in perasc serve's shape. */
async function answers(queries: Query[]): Promise<unknown[]> {
  const found: unknown[] = [];
  for (const q of queries) {
    const document = await vscode.workspace.openTextDocument(q.file);
    const uri = document.uri;
    const p = q.at === undefined ? new vscode.Position(0, 0) : position(document, q.at);
    switch (q.kind) {
      case "hover": {
        const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
          "vscode.executeHoverProvider",
          uri,
          p,
        );
        const text = hovers
          .flatMap((h) => h.contents)
          .map((c) => (typeof c === "string" ? c : "language" in c ? "" : c.value))
          .join("\n");
        const m = /```peras\n([^]*?)\n```\s*(.+?) `(.+)`/.exec(text);
        found.push(m ? { type: m[1], what: m[2], name: m[3] } : null);
        break;
      }
      case "definition": {
        const places = await vscode.commands.executeCommand<
          (vscode.Location | vscode.LocationLink)[]
        >("vscode.executeDefinitionProvider", uri, p);
        const first = places[0];
        if (first === undefined) {
          found.push(null);
          break;
        }
        const target = "targetUri" in first ? first.targetUri : first.uri;
        const range = "targetUri" in first ? first.targetRange : first.range;
        const shown = await vscode.workspace.openTextDocument(target);
        found.push({ file: basename(target.fsPath), at: at(shown, range.start) });
        break;
      }
      case "references": {
        const places = await vscode.commands.executeCommand<vscode.Location[]>(
          "vscode.executeReferenceProvider",
          uri,
          p,
        );
        found.push({ at: places.map((l) => at(document, l.range.start)) });
        break;
      }
      case "symbols": {
        const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[]>(
          "vscode.executeDocumentSymbolProvider",
          uri,
        );
        found.push({
          symbols: symbols.map((s) => ({
            name: s.name,
            what: s.detail,
            line: s.range.start.line + 1,
          })),
        });
        break;
      }
      case "completion": {
        const list = await vscode.commands.executeCommand<vscode.CompletionList>(
          "vscode.executeCompletionItemProvider",
          uri,
          p,
        );
        found.push({
          names: list.items.map((i) => (typeof i.label === "string" ? i.label : i.label.label)),
        });
        break;
      }
      case "diagnostics": {
        // The errors as the extension draws them, once it has asked.
        const drawn = await nextDiagnostics(uri, 3000, (d) => d.length > 0);
        found.push({
          codes: drawn.map((d) =>
            typeof d.code === "object" ? String(d.code.value) : String(d.code),
          ),
        });
        break;
      }
      case "format": {
        const edits = await vscode.commands.executeCommand<vscode.TextEdit[] | undefined>(
          "vscode.executeFormatDocumentProvider",
          uri,
          { tabSize: 2, insertSpaces: true },
        );
        found.push({ unchanged: (edits ?? []).length === 0 });
        break;
      }
      default:
        found.push(null);
    }
  }
  return found;
}

interface Captured {
  c: string;
  t: string;
}

/** P1b: the scopes VS Code's own TextMate engine gives each piece of each file, offsets in UTF-16 units. */
async function highlight(
  files: string[],
): Promise<{ file: string; tokens: [number, number, string][] }[]> {
  const out = [];
  for (const file of files) {
    const document = await vscode.workspace.openTextDocument(file);
    await vscode.window.showTextDocument(document);
    const captured = await vscode.commands.executeCommand<Captured[]>(
      "_workbench.captureSyntaxTokens",
      document.uri,
    );
    const text = document.getText();
    const tokens: [number, number, string][] = [];
    let offset = 0;
    for (const piece of captured) {
      while (
        offset < text.length &&
        (text[offset] === "\n" || text[offset] === "\r") &&
        !piece.c.startsWith(text[offset] ?? "")
      )
        offset++;
      tokens.push([offset, offset + piece.c.length, piece.t]);
      offset += piece.c.length;
    }
    out.push({ file, tokens });
    await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
  }
  return out;
}

async function api(): Promise<Api> {
  const extension = vscode.extensions.getExtension<Api>("peras.vscode-peras");
  if (!extension) throw new Error("the extension is not loaded");
  return extension.activate();
}

/** Asks the extension for another backend, and waits until it answers. */
async function use(option: string, probe: vscode.TextDocument): Promise<void> {
  await vscode.workspace
    .getConfiguration("peras")
    .update("backend", option, vscode.ConfigurationTarget.Global);
  const backend = (await api()).backend();
  if (backend) await bounded(`${option} starting`, 20000, backend.diagnostics(probe.uri.fsPath));
}

/** One keystroke, `x` typed at the end of the file, to the error drawn; then removed, to the error gone. */
async function keystroke(editor: vscode.TextEditor): Promise<number> {
  const document = editor.document;
  const end = document.lineAt(document.lineCount - 1).range.end;
  const errorAtEnd = (d: vscode.Diagnostic[]): boolean =>
    d.some((x) => x.range.end.line >= end.line);
  const start = performance.now();
  await editor.edit((e) => {
    e.insert(end, "x");
  });
  const drawn = await nextDiagnostics(document.uri, 10000, errorAtEnd);
  const time = performance.now() - start;
  if (!errorAtEnd(drawn))
    throw new Error(`no error drawn after a keystroke in ${document.fileName}`);
  await editor.edit((e) => {
    e.delete(new vscode.Range(end, end.translate(0, 1)));
  });
  await nextDiagnostics(document.uri, 10000, (d) => !errorAtEnd(d));
  return time;
}

/** `perasc check` on the file as the baseline runs it, its time from spawn to exit. */
function check(perasc: string, file: string): Promise<number> {
  return new Promise((resolve) => {
    const start = performance.now();
    execFile(perasc, ["check", file, "--color", "never"], () => {
      resolve(performance.now() - start);
    });
  });
}

/** Criterion 1: A, B and A again alternated in one process, beside the baseline. */
async function typing(
  t: NonNullable<Task["typing"]>,
): Promise<Record<string, Record<string, number[]>>> {
  const times: Record<string, Record<string, number[]>> = {};
  const orders = [
    ["serve", "lsp", "serve again"],
    ["lsp", "serve again", "serve"],
    ["serve again", "serve", "lsp"],
  ];
  for (const file of t.files) {
    const document = await vscode.workspace.openTextDocument(file);
    const editor = await vscode.window.showTextDocument(document);
    const row: Record<string, number[]> = {
      serve: [],
      lsp: [],
      "serve again": [],
      "perasc check": [],
    };
    // Warm-up, not recorded: each option once, and the baseline.
    for (const option of ["serve", "lsp"]) {
      await use(option, document);
      await keystroke(editor);
    }
    await check(t.perasc, file);
    for (let round = 0; round < t.rounds; round++) {
      for (const option of orders[round % orders.length] ?? []) {
        // "serve again" is A timed a second time in the same rounds: the A/A.
        await use(option === "serve again" ? "serve" : option, document);
        row[option]?.push(await keystroke(editor));
      }
      row["perasc check"]?.push(await check(t.perasc, file));
    }
    times[basename(file)] = row;
    await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
  }
  return times;
}

/** Every process under `root`, root included, read from Linux. */
function tree(root: number): number[] {
  const parents = new Map<number, number[]>();
  for (const name of readdirSync("/proc")) {
    if (!/^\d+$/.test(name)) continue;
    try {
      const stat = readFileSync(`/proc/${name}/stat`, "utf8");
      const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      parents.set(ppid, [...(parents.get(ppid) ?? []), Number(name)]);
    } catch {
      // The process ended while read.
    }
  }
  const all = [root];
  for (const pid of all) all.push(...(parents.get(pid) ?? []));
  return all;
}

/** Core time, in milliseconds, the processes have used so far. */
function coreTime(pids: number[]): number {
  let ticks = 0;
  for (const pid of pids) {
    try {
      const stat = readFileSync(`/proc/${String(pid)}/stat`, "utf8");
      const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      ticks += Number(fields[11]) + Number(fields[12]);
    } catch {
      // Ended.
    }
  }
  return ticks * 10;
}

/** Resident memory, in bytes, of the processes. */
function resident(pids: number[]): number {
  let kib = 0;
  for (const pid of pids) {
    try {
      const m = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${String(pid)}/status`, "utf8"));
      kib += Number(m?.[1] ?? 0);
    } catch {
      // Ended.
    }
  }
  return kib * 1024;
}

/** The extension host and the backend, with its children. */
async function processes(): Promise<{ host: number[]; backend: number[] }> {
  const pid = (await api()).backend()?.pid;
  return { host: [process.pid], backend: pid === undefined ? [] : tree(pid) };
}

/** Criterion 2: a scripted stretch of typing, then rest, for each option. */
async function cpu(t: NonNullable<Task["cpu"]>): Promise<unknown[]> {
  const document = await vscode.workspace.openTextDocument(t.file);
  const editor = await vscode.window.showTextDocument(document);
  const line = "let typed = 1 + 2;";
  const out = [];
  // Warm-up, not recorded: two seconds typed with A.
  await use("serve", document);
  for (let k = 0; k < 12; k++) {
    await editor.edit((e) => {
      e.insert(document.lineAt(document.lineCount - 1).range.end, k < 11 ? "x" : "");
    });
    await settle(150);
  }
  await vscode.commands.executeCommand("workbench.action.files.revert");
  for (const option of t.options) {
    await use(option.replace(/ again$/, ""), document);
    const pids = await processes();
    const host0 = coreTime(pids.host);
    const backend0 = coreTime(pids.backend);
    const start = performance.now();
    let i = 0;
    const end = document.lineAt(document.lineCount - 1).range.end;
    while (performance.now() - start < t.seconds * 1000) {
      // A line typed one key at a time, 150 ms apart, then removed.
      const k = i % (line.length + 1);
      if (k < line.length) {
        await editor.edit((e) => {
          e.insert(end.translate(0, k), line[k] ?? "");
        });
      } else {
        await editor.edit((e) => {
          e.delete(new vscode.Range(end, end.translate(0, line.length)));
        });
      }
      i++;
      await settle(150);
    }
    const typedWall = performance.now() - start;
    const host1 = coreTime(pids.host);
    const backend1 = coreTime(pids.backend);
    await settle(t.rest * 1000);
    out.push({
      option,
      keystrokes: i,
      wall: typedWall,
      typing: { host: host1 - host0, backend: backend1 - backend0 },
      rest: { host: coreTime(pids.host) - host1, backend: coreTime(pids.backend) - backend1 },
    });
    await vscode.commands.executeCommand("workbench.action.files.revert");
  }
  await vscode.commands.executeCommand("workbench.action.closeActiveEditor");
  return out;
}

/** Criterion 3: resident memory with the files open, for each option. */
async function memory(t: NonNullable<Task["memory"]>): Promise<unknown[]> {
  const out = [];
  const documents = [];
  for (const file of t.files) {
    const document = await vscode.workspace.openTextDocument(file);
    await vscode.window.showTextDocument(document, { preview: false });
    documents.push(document);
  }
  for (const option of t.options) {
    const first = documents[0];
    if (!first) throw new Error("no file to open");
    await use(option.replace(/ again$/, ""), first);
    const backend = (await api()).backend();
    if (backend) for (const d of documents) await backend.diagnostics(d.uri.fsPath);
    await settle(2000);
    const pids = await processes();
    out.push({ option, host: resident(pids.host), backend: resident(pids.backend) });
  }
  await vscode.commands.executeCommand("workbench.action.closeAllEditors");
  return out;
}

export async function run(): Promise<void> {
  const task = JSON.parse(readFileSync(process.env.PERAS_BENCH ?? "", "utf8")) as Task;
  const out: Record<string, unknown> = { vscode: vscode.version };
  const step = (what: string): void => {
    console.log(`bench-vscode: ${what}`);
  };
  await api();
  if (task.answers) {
    step("answers");
    out.answers = await answers(task.answers);
  }
  if (task.highlight) {
    step("highlight");
    out.highlight = await highlight(task.highlight);
  }
  if (task.typing) {
    step("typing");
    out.typing = await typing(task.typing);
  }
  if (task.cpu) {
    step("cpu");
    out.cpu = await cpu(task.cpu);
  }
  if (task.memory) {
    step("memory");
    out.memory = await memory(task.memory);
  }
  writeFileSync(process.env.PERAS_BENCH_OUT ?? "", JSON.stringify(out));
}
