// Option B of decision 0061, a prototype: the extension a client of a
// language server, `perasc-lsp`, which speaks the Language Server Protocol
// over its standard input and output; the same questions as backend.ts, in
// LSP's terms. Positions: LSP counts lines from 0 and, as negotiated here,
// columns in UTF-32 units from 0, which are Peras's characters less one.

import { type ChildProcess, spawn } from "node:child_process";
import { pathToFileURL } from "node:url";
import type { Backend, Diagnostics, Hover, Item, Located, Symbols } from "./backend.ts";

interface Position {
  line: number;
  character: number;
}

const toLsp = (at: string): Position => {
  const [line, column] = at.split(":").map(Number);
  return { line: (line ?? 1) - 1, character: (column ?? 1) - 1 };
};
const fromLsp = (p: Position): string => `${String(p.line + 1)}:${String(p.character + 1)}`;
const uri = (file: string): string => pathToFileURL(file).href;

export class Lsp implements Backend {
  private readonly child: ChildProcess;
  private next = 1;
  private readonly waiting = new Map<number, (result: unknown) => void>();
  private buffered = Buffer.alloc(0);
  private readonly versions = new Map<string, number>();
  /** The diagnostics each file was last given, and who waits for the next. */
  private readonly published = new Map<string, Item[]>();
  private readonly listeners = new Map<string, ((items: Item[]) => void)[]>();
  private readonly ready: Promise<unknown>;

  constructor(server: string, perasc: string, cwd: string | undefined) {
    this.child = spawn(server, ["--perasc", perasc], { cwd, stdio: ["pipe", "pipe", "ignore"] });
    this.child.stdout?.on("data", (chunk: Buffer) => {
      this.buffered = Buffer.concat([this.buffered, chunk]);
      this.read();
    });
    this.ready = this.request("initialize", {
      processId: process.pid,
      rootUri: cwd === undefined ? null : uri(cwd),
      capabilities: { general: { positionEncodings: ["utf-32"] } },
    }).then(() => {
      this.notify("initialized", {});
    });
  }

  get pid(): number | undefined {
    return this.child.pid;
  }

  /** Reads every whole message the server has written. */
  private read(): void {
    for (;;) {
      const head = this.buffered.indexOf("\r\n\r\n");
      if (head < 0) return;
      const length = /Content-Length: (\d+)/i.exec(this.buffered.subarray(0, head).toString());
      const size = Number(length?.[1] ?? 0);
      if (this.buffered.length < head + 4 + size) return;
      const body = this.buffered.subarray(head + 4, head + 4 + size).toString("utf8");
      this.buffered = this.buffered.subarray(head + 4 + size);
      const message = JSON.parse(body) as {
        id?: number;
        result?: unknown;
        method?: string;
        params?: { uri: string; diagnostics: { data?: Item }[] };
      };
      if (message.method === "textDocument/publishDiagnostics" && message.params) {
        const items = message.params.diagnostics.flatMap((d) => (d.data ? [d.data] : []));
        this.published.set(message.params.uri, items);
        for (const listener of this.listeners.get(message.params.uri) ?? []) listener(items);
        this.listeners.delete(message.params.uri);
      } else if (message.id !== undefined) {
        this.waiting.get(message.id)?.(message.result ?? null);
        this.waiting.delete(message.id);
      }
    }
  }

  private send(message: object): void {
    const body = Buffer.from(JSON.stringify({ jsonrpc: "2.0", ...message }), "utf8");
    this.child.stdin?.write(`Content-Length: ${String(body.length)}\r\n\r\n`);
    this.child.stdin?.write(body);
  }

  private request(method: string, params: object): Promise<unknown> {
    const id = this.next++;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.send({ id, method, params });
    });
  }

  private notify(method: string, params: object): void {
    this.send({ method, params });
  }

  private async ask(method: string, file: string, at?: string): Promise<unknown> {
    await this.ready;
    return this.request(method, {
      textDocument: { uri: uri(file) },
      ...(at === undefined ? {} : { position: toLsp(at) }),
    });
  }

  async change(file: string, text: string): Promise<void> {
    await this.ready;
    const key = uri(file);
    const version = (this.versions.get(key) ?? 0) + 1;
    this.versions.set(key, version);
    // The diagnostics that follow this change, waited for by `diagnostics`.
    this.published.delete(key);
    if (version === 1) {
      this.notify("textDocument/didOpen", {
        textDocument: { uri: key, languageId: "peras", version, text },
      });
    } else {
      this.notify("textDocument/didChange", {
        textDocument: { uri: key, version },
        contentChanges: [{ text }],
      });
    }
  }

  async close(file: string): Promise<void> {
    await this.ready;
    this.versions.delete(uri(file));
    this.notify("textDocument/didClose", { textDocument: { uri: uri(file) } });
  }

  diagnostics(file: string): Promise<Diagnostics> {
    const key = uri(file);
    const known = this.published.get(key);
    if (known !== undefined) return Promise.resolve({ items: known });
    return new Promise((resolve) => {
      const list = this.listeners.get(key) ?? [];
      list.push((items) => {
        resolve({ items });
      });
      this.listeners.set(key, list);
    });
  }

  async hover(file: string, at: string): Promise<Hover | null> {
    const found = (await this.ask("textDocument/hover", file, at)) as {
      contents: { value: string };
      data?: Hover;
    } | null;
    return found?.data ?? null;
  }

  async definition(file: string, at: string): Promise<Located | null> {
    const found = (await this.ask("textDocument/definition", file, at)) as {
      uri: string;
      range: { start: Position };
    } | null;
    return found === null
      ? null
      : { file: new URL(found.uri).pathname, at: fromLsp(found.range.start) };
  }

  async references(file: string, at: string): Promise<string[]> {
    await this.ready;
    const found = (await this.request("textDocument/references", {
      textDocument: { uri: uri(file) },
      position: toLsp(at),
      context: { includeDeclaration: true },
    })) as { range: { start: Position } }[] | null;
    return (found ?? []).map((l) => fromLsp(l.range.start));
  }

  async symbols(file: string): Promise<Symbols> {
    const found = (await this.ask("textDocument/documentSymbol", file)) as
      | {
          name: string;
          detail: string;
          range: { start: Position };
        }[]
      | null;
    return {
      symbols: (found ?? []).map((s) => ({
        name: s.name,
        what: s.detail,
        line: s.range.start.line + 1,
      })),
    };
  }

  async completion(file: string, at: string): Promise<string[]> {
    const found = (await this.ask("textDocument/completion", file, at)) as
      { label: string }[] | null;
    return (found ?? []).map((c) => c.label);
  }

  async format(file: string): Promise<string | null> {
    await this.ready;
    const found = (await this.request("textDocument/formatting", {
      textDocument: { uri: uri(file) },
      options: { tabSize: 2, insertSpaces: true },
    })) as { newText: string }[] | null;
    return found?.[0]?.newText ?? null;
  }

  dispose(): void {
    void this.request("shutdown", {}).then(() => {
      this.notify("exit", {});
    });
    setTimeout(() => this.child.kill(), 500);
  }
}
