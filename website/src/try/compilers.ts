// The two compilers of decision 0072, each behind the same function: a
// source in, what `perasc build /src/main.peras --json` gives out.

import { Files, run } from "./wasi.ts";

/** What a compile gives: the report, the module and its loader. */
export interface Built {
  /** The report `perasc build --json` prints. */
  report: string;
  /** The module's bytes, empty when the source has errors. */
  wasm: Uint8Array;
  /** The module's loader, empty when the source has errors. */
  js: string;
  /** The bytes of the compiler's memory after the compile. */
  memory: number;
}

export type Option = "w1" | "w2";

/** The functions w1's module exports (`crates/perasc-web`). */
interface Web {
  memory: WebAssembly.Memory;
  alloc: (len: number) => number;
  compile: () => number;
  result_len: () => number;
}

/** w1: one instance, kept; the source written into its memory. */
function web(module: WebAssembly.Module): (source: string) => Built {
  const exports = new WebAssembly.Instance(module, {}).exports as unknown as Web;
  return (source) => {
    const input = new TextEncoder().encode(source);
    const at = exports.alloc(input.length);
    new Uint8Array(exports.memory.buffer, at, input.length).set(input);
    const start = exports.compile();
    const result = new Uint8Array(exports.memory.buffer, start, exports.result_len()).slice();
    const view = new DataView(result.buffer);
    const parts: Uint8Array[] = [];
    for (let offset = 0; offset < result.length;) {
      const length = view.getUint32(offset, true);
      parts.push(result.subarray(offset + 4, offset + 4 + length));
      offset += 4 + length;
    }
    const decode = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);
    return {
      report: decode(parts[0]),
      wasm: parts[1] ?? new Uint8Array(),
      js: decode(parts[2]),
      memory: exports.memory.buffer.byteLength,
    };
  };
}

/** w2: the command line on WASI, one instance a compile. */
function wasi(module: WebAssembly.Module): (source: string) => Built {
  return (source) => {
    const files = new Files();
    files.write("/src/main.peras", source);
    const args = [
      "perasc",
      "build",
      "/src/main.peras",
      "--out",
      "/out",
      "--json",
      "--color",
      "never",
    ];
    const done = run(module, args, files);
    return {
      report: done.stdout,
      wasm: files.files.get("/out/main.wasm") ?? new Uint8Array(),
      js: new TextDecoder().decode(files.files.get("/out/main.js")),
      memory: done.memory,
    };
  };
}

/** The compiler of `option`, from its module. */
export function compiler(option: Option, module: WebAssembly.Module): (source: string) => Built {
  return option === "w1" ? web(module) : wasi(module);
}
