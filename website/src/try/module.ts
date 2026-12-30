import type { Built } from "./compilers.ts";

/** A module built, as a loader that a worker imports, and what gives back the
 * memory of both. */
export function moduleOf(built: Built): { loader: string; release: () => void } {
  const wasm = URL.createObjectURL(
    new Blob([new Uint8Array(built.wasm)], { type: "application/wasm" }),
  );
  const js = built.js.replace(
    'new URL("./main.wasm", import.meta.url)',
    `new URL(${JSON.stringify(wasm)})`,
  );
  const loader = URL.createObjectURL(new Blob([js], { type: "text/javascript" }));
  return {
    loader,
    release() {
      for (const url of [wasm, loader]) URL.revokeObjectURL(url);
    },
  };
}
