// The reading moved aside, for D (JavaScript) and E (Peras): the worker is
// given the conversation and parses it all, the newest message first, in
// batches, posting each batch's HTML back.
export function serve(render: (text: string) => string, memory: () => number): void {
  addEventListener("message", (e: MessageEvent<string[]>) => {
    const texts = e.data;
    const BATCH = 100;
    let i = texts.length - 1;
    const next = (): void => {
      const out: [number, string][] = [];
      for (let k = 0; k < BATCH && i >= 0; k++, i--) out.push([i, render(texts[i] ?? "")]);
      postMessage({ out, memory: memory() });
      if (i >= 0) setTimeout(next, 0);
    };
    next();
  });
}
