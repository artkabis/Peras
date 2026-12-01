// Where the HTML comes from: C parses on the main thread; D and E ask a worker.
import { render } from "../src/markdown.ts";
import { workerMemory, workerParse } from "./probes.ts";
import type { Source } from "./window.ts";

export function mainThread(texts: string[]): Source {
  const cache = new Map<number, string>();
  return {
    html(i) {
      let h = cache.get(i);
      if (h === undefined) {
        h = render(texts[i] ?? "");
        cache.set(i, h);
      }
      return h;
    },
    onReady() {
      // The HTML is made when it is asked for: nothing to wait for.
    },
  };
}

export function worker(url: URL): (texts: string[]) => Source {
  return (texts) => {
    const cache: (string | undefined)[] = new Array<string | undefined>(texts.length);
    const listeners: ((i: number) => void)[] = [];
    const w = new Worker(url, { type: "module" });
    w.addEventListener(
      "message",
      (
        e: MessageEvent<{ out: [number, string][]; memory: number; parse: number; done: boolean }>,
      ) => {
        workerMemory(e.data.memory);
        if (e.data.done) workerParse(e.data.parse);
        for (const [i, h] of e.data.out) {
          cache[i] = h;
          for (const l of listeners) l(i);
        }
      },
    );
    w.postMessage(texts);
    return {
      html: (i) => cache[i],
      onReady: (l) => listeners.push(l),
    };
  };
}
