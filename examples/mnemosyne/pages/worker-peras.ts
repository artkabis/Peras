// The Peras module is imported dynamically: its loader awaits its .wasm at
// its top level, and a static import would hold back the listener (F310).
import { serve } from "./worker.ts";

interface Loaded {
  render: (text: string) => string;
  __perasHeap: { memory?: () => number };
}

serve(
  // @ts-expect-error: the Peras module is built by the harness beside this file.
  (import("./markdown.js") as Promise<Loaded>).then((m) => ({
    render: m.render,
    memory: () => (m.__perasHeap.memory ? m.__perasHeap.memory() : 0),
  })),
);
