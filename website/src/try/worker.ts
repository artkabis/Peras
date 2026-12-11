// The worker that holds the compiler, so that a compile never stops the page.
//
// In: `{ id, load: option, url }`, then `{ id, source }`. Out: `{ id, ms }`
// once loaded, then `{ id, built, ms, busy }` for each compile, or
// `{ id, error }`.

import { type Built, type Option, compiler } from "./compilers.ts";

let compile: ((source: string) => Built) | undefined;

type Request = { id: number; load: Option; url: string } | { id: number; source: string };

addEventListener("message", (event: MessageEvent<Request>) => {
  const request = event.data;
  void (async () => {
    try {
      const start = performance.now();
      if ("load" in request) {
        const module = await WebAssembly.compileStreaming(fetch(request.url));
        compile = compiler(request.load, module);
        postMessage({ id: request.id, ms: performance.now() - start });
        return;
      }
      if (compile === undefined) throw new Error("no compiler loaded");
      const built = compile(request.source);
      const ms = performance.now() - start;
      postMessage({ id: request.id, built, ms }, { transfer: [built.wasm.buffer] });
    } catch (error) {
      postMessage({ id: request.id, error: String(error) });
    }
  })();
});
