// The worker that holds the compiler, so that a compile never stops the page.
//
// In: `{ id, url }`, the compiler's module, then `{ id, source, lang }`. Out:
// `{ id, ms }` once loaded, then `{ id, built, ms }` for each compile, or
// `{ id, error }`.

import { type Built, compiler } from "./compilers.ts";

let compile: ((source: string, lang: string) => Built) | undefined;

type Request = { id: number; url: string } | { id: number; source: string; lang: string };

addEventListener("message", (event: MessageEvent<Request>) => {
  const request = event.data;
  void (async () => {
    try {
      const start = performance.now();
      if ("url" in request) {
        const module = await WebAssembly.compileStreaming(fetch(request.url));
        compile = compiler(module);
        postMessage({ id: request.id, ms: performance.now() - start });
        return;
      }
      if (compile === undefined) throw new Error("no compiler loaded");
      const built = compile(request.source, request.lang);
      const ms = performance.now() - start;
      postMessage({ id: request.id, built, ms }, { transfer: [built.wasm.buffer] });
    } catch (error) {
      postMessage({ id: request.id, error: String(error) });
    }
  })();
});
