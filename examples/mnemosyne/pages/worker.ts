// The reading moved aside, for D (JavaScript) and E (Peras): the worker is
// given the conversation and parses it all, the newest message first, in
// batches, posting each batch's HTML back, with the time spent in `render`
// so far: H11's quantity, the language's own share of the reading.
//
// The listener is added before anything is awaited: a module worker whose
// module awaits at its top level (the Peras loader fetches its .wasm) drops
// the messages posted before its listener exists, and E never received the
// conversation (finding F310). The renderer is awaited inside the listener.
export interface Reader {
  render: (text: string) => string;
  memory: () => number;
}

export function serve(reader: Promise<Reader>): void {
  addEventListener("message", (e: MessageEvent<string[]>) => {
    const texts = e.data;
    void reader.then(({ render, memory }) => {
      const BATCH = 100;
      let i = texts.length - 1;
      let parse = 0;
      const next = (): void => {
        const out: [number, string][] = [];
        const t = performance.now();
        for (let k = 0; k < BATCH && i >= 0; k++, i--) out.push([i, render(texts[i] ?? "")]);
        parse += performance.now() - t;
        postMessage({ out, memory: memory(), parse, done: i < 0 });
        if (i >= 0) setTimeout(next, 0);
      };
      next();
    });
  });
}
