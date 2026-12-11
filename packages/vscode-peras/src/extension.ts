// The Peras extension for VS Code (decision 0061): errors as you type, their
// explanation, hover, definition, references, symbols, completion,
// formatting, and the project's commands. It asks Peras through a backend
// (backend.ts); nothing runs at run time but VS Code's API and Node's.

import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as vscode from "vscode";
import type { Backend, Item } from "./backend.ts";
import { Serve } from "./serve.ts";
import { vectorized } from "./wasm.ts";
import { showWelcome } from "./welcome.ts";

export { welcomeHtml } from "./welcome.ts";

const languages = ["peras", "apeiron"];

/** Peras's words, which a name cannot be (perasc's lexer). */
const words = new Set(
  "async await break class const continue else enum export false fn for if impl import inout interface let match return sink struct trait true type while".split(
    " ",
  ),
);

/** The column VS Code counts, UTF-16 units from 0, of a character column from 1. */
function toUnits(line: string, column: number): number {
  let units = 0;
  let chars = 1;
  for (const char of line) {
    if (chars >= column) break;
    units += char.length;
    chars++;
  }
  return units + Math.max(0, column - chars);
}

/** How many characters, Peras's unit, a text holds. */
export function characters(text: string): number {
  return Array.from(text).length;
}

/** The character column from 1 of a column of VS Code. */
function toChars(line: string, units: number): number {
  return characters(line.slice(0, units)) + 1;
}

function position(document: vscode.TextDocument, line: number, column: number): vscode.Position {
  const index = Math.min(Math.max(line - 1, 0), document.lineCount - 1);
  return new vscode.Position(index, toUnits(document.lineAt(index).text, column));
}

function at(document: vscode.TextDocument, p: vscode.Position): string {
  return `${String(p.line + 1)}:${String(toChars(document.lineAt(p.line).text, p.character))}`;
}

function parseAt(document: vscode.TextDocument, text: string): vscode.Position {
  const [line, column] = text.split(":").map(Number);
  return position(document, line ?? 1, column ?? 1);
}

const kinds: Record<string, vscode.SymbolKind> = {
  function: vscode.SymbolKind.Function,
  structure: vscode.SymbolKind.Struct,
  enumeration: vscode.SymbolKind.Enum,
  "module variable": vscode.SymbolKind.Variable,
};

/** An error of Peras as VS Code shows it. */
function diagnostic(document: vscode.TextDocument, item: Item): vscode.Diagnostic {
  const label = item.labels.find((l) => l.primary) ?? item.labels[0];
  const range = label
    ? new vscode.Range(
        position(document, label.range.start.line, label.range.start.column),
        position(document, label.range.end.line, label.range.end.column),
      )
    : new vscode.Range(0, 0, 0, 0);
  const lines = [item.message.text];
  if (item.cause) lines.push(item.cause.text);
  if (item.fix) lines.push(`fix: ${item.fix.message.text}`);
  const shown = new vscode.Diagnostic(
    range,
    lines.join("\n"),
    item.severity === "error" ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning,
  );
  shown.source = "perasc";
  shown.code = item.code;
  return shown;
}

/** What the extension gives other extensions, its tests among them. */
export interface Api {
  /** The backend asked now, undefined when none is. */
  backend(): Backend | undefined;
}

export function activate(context: vscode.ExtensionContext): Api {
  const settings = (): vscode.WorkspaceConfiguration => vscode.workspace.getConfiguration("peras");
  const perasc = (): string => settings().get<string>("perasc") ?? "perasc";
  const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const errors = vscode.languages.createDiagnosticCollection("peras");
  const output = vscode.window.createOutputChannel("Peras");
  const size = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
  context.subscriptions.push(errors, output, size);

  let backend: Backend | undefined;
  const start = (): void => {
    backend?.dispose();
    const which = settings().get<string>("backend") ?? "serve";
    backend = which === "none" ? undefined : new Serve(perasc(), cwd);
    errors.clear();
    for (const document of vscode.workspace.textDocuments) void refresh(document);
  };
  context.subscriptions.push({ dispose: () => backend?.dispose() });

  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const refresh = async (document: vscode.TextDocument): Promise<void> => {
    if (!languages.includes(document.languageId) || backend === undefined) return;
    const file = document.uri.fsPath;
    const text = document.getText();
    const asked = backend;
    await asked.change(file, text);
    const found = await asked.diagnostics(file);
    if (asked !== backend || document.getText() !== text) return;
    errors.set(
      document.uri,
      found.items.map((item) => diagnostic(document, item)),
    );
  };
  const later = (document: vscode.TextDocument): void => {
    const key = document.uri.toString();
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => void refresh(document), settings().get<number>("delay") ?? 100),
    );
  };
  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument((d) => void refresh(d)),
    vscode.workspace.onDidChangeTextDocument((e) => {
      later(e.document);
    }),
    vscode.workspace.onDidCloseTextDocument((d) => {
      errors.delete(d.uri);
      if (languages.includes(d.languageId)) void backend?.close(d.uri.fsPath);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("peras")) start();
    }),
  );

  const selector = languages.map((language) => ({ language, scheme: "file" }));
  context.subscriptions.push(
    vscode.languages.registerHoverProvider(selector, {
      async provideHover(document, p) {
        const found = await backend?.hover(document.uri.fsPath, at(document, p));
        if (!found) return undefined;
        const text = new vscode.MarkdownString().appendCodeblock(found.type, "peras");
        return new vscode.Hover(text.appendMarkdown(`\n\n${found.what} \`${found.name}\``));
      },
    }),
    vscode.languages.registerDefinitionProvider(selector, {
      async provideDefinition(document, p) {
        const found = await backend?.definition(document.uri.fsPath, at(document, p));
        if (!found) return undefined;
        const target = await vscode.workspace.openTextDocument(vscode.Uri.file(found.file));
        return new vscode.Location(target.uri, parseAt(target, found.at));
      },
    }),
    vscode.languages.registerReferenceProvider(selector, {
      async provideReferences(document, p) {
        const found = (await backend?.references(document.uri.fsPath, at(document, p))) ?? [];
        return found.map((a) => new vscode.Location(document.uri, parseAt(document, a)));
      },
    }),
    vscode.languages.registerDocumentSymbolProvider(selector, {
      async provideDocumentSymbols(document) {
        const found = (await backend?.symbols(document.uri.fsPath))?.symbols ?? [];
        return found.map((s) => {
          const line = document.lineAt(Math.min(s.line - 1, document.lineCount - 1)).range;
          return new vscode.DocumentSymbol(
            s.name,
            s.what,
            kinds[s.what] ?? vscode.SymbolKind.Variable,
            line,
            line,
          );
        });
      },
    }),
    vscode.languages.registerCompletionItemProvider(
      selector,
      {
        async provideCompletionItems(document, p) {
          await backend?.change(document.uri.fsPath, document.getText());
          const names = (await backend?.completion(document.uri.fsPath, at(document, p))) ?? [];
          return names.map((name) => new vscode.CompletionItem(name));
        },
      },
      ".",
    ),
    // Renaming, within the file: every place `perasc serve`'s `references`
    // gives the declaration read at, its own included.
    vscode.languages.registerRenameProvider(selector, {
      prepareRename(document, p) {
        const range = document.getWordRangeAtPosition(p, /[A-Za-z_][A-Za-z0-9_]*/);
        if (!range || words.has(document.getText(range)))
          throw new Error("Only a name can be renamed.");
        return range;
      },
      async provideRenameEdits(document, p, name) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || words.has(name))
          throw new Error(`${name} cannot be a name in Peras.`);
        await backend?.change(document.uri.fsPath, document.getText());
        const found = (await backend?.references(document.uri.fsPath, at(document, p))) ?? [];
        if (found.length === 0) throw new Error("Nothing declared here to rename.");
        const edit = new vscode.WorkspaceEdit();
        for (const a of found) {
          const start = parseAt(document, a);
          const range = document.getWordRangeAtPosition(start, /[A-Za-z_][A-Za-z0-9_]*/);
          if (range) edit.replace(document.uri, range, name);
        }
        return edit;
      },
    }),
    vscode.languages.registerDocumentFormattingEditProvider(selector, {
      async provideDocumentFormattingEdits(document) {
        await backend?.change(document.uri.fsPath, document.getText());
        const text = await backend?.format(document.uri.fsPath);
        if (text === null || text === undefined) return [];
        const all = new vscode.Range(0, 0, document.lineCount, 0);
        return [vscode.TextEdit.replace(all, text)];
      },
    }),
    vscode.languages.registerCodeActionsProvider(selector, {
      provideCodeActions(_document, _range, context) {
        return context.diagnostics
          .flatMap((d) => (d.source === "perasc" && typeof d.code === "string" ? [d.code] : []))
          .map((code) => {
            const action = new vscode.CodeAction(`Explain ${code}`, vscode.CodeActionKind.QuickFix);
            action.command = { title: "Explain", command: "peras.explain", arguments: [code] };
            return action;
          });
      },
    }),
  );

  /** Runs perasc, its output given back. */
  const run = (args: string[]): Promise<string> =>
    new Promise((resolve) => {
      execFile(perasc(), args, { cwd, maxBuffer: 1 << 24 }, (_error, stdout, stderr) => {
        resolve(`${stdout}${stderr}`);
      });
    });
  const terminal = (name: string, command: string): void => {
    const shell = vscode.window.createTerminal(cwd === undefined ? { name } : { name, cwd });
    shell.show();
    shell.sendText(command);
  };
  const current = (): vscode.TextDocument | undefined => {
    const document = vscode.window.activeTextEditor?.document;
    return document && languages.includes(document.languageId) ? document : undefined;
  };

  // Help to optimize, on save: the module's bytes, and which exported
  // functions use 128-bit instructions (P2a: whether, not why).
  const optimize = async (document: vscode.TextDocument): Promise<void> => {
    if (document.languageId !== "peras" || settings().get<boolean>("optimize") === false) return;
    const dir = mkdtempSync(join(tmpdir(), "peras-"));
    try {
      const name = document.uri.fsPath.replace(/^.*[/\\]/, "").replace(/\.peras$/, "");
      await run(["build", document.uri.fsPath, "--out", dir]);
      let module: Uint8Array;
      try {
        module = readFileSync(join(dir, `${name}.wasm`));
      } catch {
        size.hide();
        return;
      }
      const simd = vectorized(module);
      size.text = `Peras: ${String(module.length)} bytes${simd.length > 0 ? `, SIMD in ${simd.join(", ")}` : ""}`;
      size.tooltip =
        "The module perasc build writes for this file, and its functions that use WebAssembly SIMD";
      size.show();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  context.subscriptions.push(vscode.workspace.onDidSaveTextDocument((d) => void optimize(d)));

  context.subscriptions.push(
    vscode.commands.registerCommand("peras.explain", async (code?: string) => {
      const asked =
        code ?? (await vscode.window.showInputBox({ prompt: "An error code, as E0210" }));
      if (!asked) return;
      const text = await run(["explain", asked]);
      const shown = await vscode.workspace.openTextDocument({
        content: text,
        language: "markdown",
      });
      await vscode.window.showTextDocument(shown, vscode.ViewColumn.Beside, true);
    }),
    vscode.commands.registerCommand("peras.build", async () => {
      const document = current();
      if (!document) return;
      await document.save();
      output.clear();
      output.append(await run(["build", document.uri.fsPath, "--color", "never"]));
      output.show(true);
    }),
    vscode.commands.registerCommand("peras.test", () => {
      terminal("Peras tests", "pnpm exec vitest run");
    }),
    vscode.commands.registerCommand("peras.create", async () => {
      const folder = await vscode.window.showInputBox({ prompt: "The new project's folder" });
      if (folder) terminal("create-peras", `pnpm create peras ${JSON.stringify(folder)}`);
    }),
    vscode.commands.registerCommand("peras.restart", start),
    vscode.commands.registerCommand("peras.welcome", () => {
      showWelcome(context);
    }),
  );

  // The welcome and help page, once, the first time the extension starts.
  if (
    settings().get<boolean>("showWelcome") !== false &&
    context.globalState.get<boolean>("peras.welcomed") !== true
  ) {
    void context.globalState.update("peras.welcomed", true);
    showWelcome(context);
  }

  start();
  return { backend: () => backend };
}

export function deactivate(): void {
  // The backend is disposed with the extension's subscriptions.
}
