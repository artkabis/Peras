// The compiler of the page (decision 0072, w2): `perasc` built for
// wasm32-wasip1, run under the WASI layer of wasi.ts as the command line
// runs it, `perasc build /src/main.peras --out /out --json`.

import { Files, run } from "./wasi.ts";

/** What a compile gives: the report, the module and its loader. */
export interface Built {
  /** The report `perasc build --json` prints. */
  report: string;
  /** The module's bytes, empty when the source has errors. */
  wasm: Uint8Array;
  /** The module's loader, empty when the source has errors. */
  js: string;
  /** The bytes of the compiler's memory at the compile's end. */
  memory: number;
}

/** The compiler, from its module: one instance a compile, nothing kept. Its
 * messages are in `lang`. */
export function compiler(module: WebAssembly.Module): (source: string, lang: string) => Built {
  return (source, lang) => {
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
      "--lang",
      lang,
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
