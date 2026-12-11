// Option A of decision 0061: the extension asks `perasc serve` itself, one
// JSON line a request (docs/en/reference/serve.md).

import { type ChildProcess, spawn } from "node:child_process";
import type { Backend, Diagnostics, Located, Hover, Symbols } from "./backend.ts";

export class Serve implements Backend {
  private readonly child: ChildProcess;
  private next = 1;
  private readonly waiting = new Map<number, (result: unknown) => void>();
  private buffered = "";

  constructor(perasc: string, cwd: string | undefined) {
    this.child = spawn(perasc, ["serve"], { cwd, stdio: ["pipe", "pipe", "ignore"] });
    this.child.stdout?.setEncoding("utf8");
    this.child.stdout?.on("data", (chunk: string) => {
      this.buffered += chunk;
      for (let end = this.buffered.indexOf("\n"); end >= 0; end = this.buffered.indexOf("\n")) {
        const line = this.buffered.slice(0, end);
        this.buffered = this.buffered.slice(end + 1);
        if (line.trim() === "") continue;
        const answer = JSON.parse(line) as { id: number; result?: unknown };
        this.waiting.get(answer.id)?.(answer.result ?? null);
        this.waiting.delete(answer.id);
      }
    });
  }

  get pid(): number | undefined {
    return this.child.pid;
  }

  private ask(request: Record<string, unknown>): Promise<unknown> {
    const id = this.next++;
    return new Promise((resolve) => {
      this.waiting.set(id, resolve);
      this.child.stdin?.write(`${JSON.stringify({ id, ...request })}\n`);
    });
  }

  async change(file: string, text: string): Promise<void> {
    await this.ask({ method: "change", file, text });
  }

  async close(file: string): Promise<void> {
    await this.ask({ method: "close", file });
  }

  private query(file: string, kind: string, at?: string): Promise<unknown> {
    return this.ask({ method: "query", file, kind, ...(at === undefined ? {} : { at }) });
  }

  async diagnostics(file: string): Promise<Diagnostics> {
    return ((await this.query(file, "diagnostics")) as Diagnostics | null) ?? { items: [] };
  }

  async hover(file: string, at: string): Promise<Hover | null> {
    return (await this.query(file, "hover", at)) as Hover | null;
  }

  async definition(file: string, at: string): Promise<Located | null> {
    return (await this.query(file, "definition", at)) as Located | null;
  }

  async references(file: string, at: string): Promise<string[]> {
    const found = (await this.query(file, "references", at)) as { at: string[] } | null;
    return found?.at ?? [];
  }

  async symbols(file: string): Promise<Symbols> {
    return ((await this.query(file, "symbols")) as Symbols | null) ?? { symbols: [] };
  }

  async completion(file: string, at: string): Promise<string[]> {
    const found = (await this.query(file, "completion", at)) as { names: string[] } | null;
    return found?.names ?? [];
  }

  async format(file: string): Promise<string | null> {
    const found = (await this.query(file, "format")) as {
      unchanged?: boolean;
      text?: string;
      refused?: boolean;
    } | null;
    return found === null || found.refused === true || found.unchanged === true
      ? null
      : (found.text ?? null);
  }

  dispose(): void {
    this.child.stdin?.write(`${JSON.stringify({ id: 0, method: "exit" })}\n`);
    this.child.kill();
  }
}
