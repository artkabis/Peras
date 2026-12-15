// What a Peras loader needs and an AudioWorkletGlobalScope lacks (finding
// F345): a `URL`, a `fetch` that gives the module's bytes, and an
// `instantiate` that compiles at once, since an asynchronous compile does not
// settle before `addModule` ends. Imported before the loader.
import bytes from "./bytes.js";

const scope = globalThis as Record<string, unknown>;
export const decode = (text: string): Uint8Array<ArrayBuffer> => {
  const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const out = new Uint8Array((text.length / 4) * 3 - (text.match(/=*$/)?.[0].length ?? 0));
  for (let i = 0, j = 0; i < text.length; i += 4) {
    const n = [0, 1, 2, 3].reduce((v, k) => (v << 6) | (digits.indexOf(text[i + k]!) & 63), 0);
    for (const b of [n >> 16, n >> 8, n]) if (j < out.length) out[j++] = b & 255;
  }
  return out;
};
scope.URL ??= class {
  readonly href: string;
  readonly protocol = "worklet:";
  constructor(path: string, base: string) {
    this.href = `${base}#${path}`;
  }
};
scope.fetch = async () => ({
  ok: true,
  headers: { get: () => null },
  arrayBuffer: async () => decode(bytes).buffer,
});
WebAssembly.instantiate = ((code: BufferSource, imports: WebAssembly.Imports) => {
  const module = new WebAssembly.Module(code);
  return Promise.resolve({ module, instance: new WebAssembly.Instance(module, imports) });
}) as typeof WebAssembly.instantiate;
