import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import peras from "vite-plugin-peras";

// In this repository, use the perasc built by `cargo build --release -p perasc`
// unless PERASC names another one.
const perasc =
  process.env.PERASC ?? fileURLToPath(new URL("../../target/release/perasc", import.meta.url));

/** Puts each module's bytes in the script that reads it, not a `data:`
 * address: where a page may fetch nothing, as in a hosted frame, that would be
 * refused. */
const inside = (): Plugin => ({
  name: "inside",
  enforce: "post",
  generateBundle(_options, bundle) {
    for (const [asset, wasm] of Object.entries(bundle)) {
      if (wasm.type !== "asset" || !asset.endsWith(".wasm")) continue;
      const data = Buffer.from(wasm.source).toString("base64");
      const base = asset.split("/").at(-1) ?? asset;
      const read = new RegExp(
        `fetch\\(\\s*(?:"" \\+ )?new URL\\((["'\`])[^"'\`]*${base}\\1,\\s*import\\.meta\\.url\\)(?:\\.href)?\\s*\\)`,
        "g",
      );
      for (const file of Object.values(bundle))
        if (file.type === "chunk")
          file.code = file.code.replace(
            read,
            `new Response(Uint8Array.from(atob("${data}"), (c) => c.charCodeAt(0)), { headers: { "content-type": "application/wasm" } })`,
          );
      Reflect.deleteProperty(bundle, asset);
    }
  },
});

/** One file to open or to send: the script inside the page. */
const alone = (): Plugin => ({
  name: "alone",
  enforce: "post",
  generateBundle(_options, bundle) {
    const page = bundle["index.html"];
    if (page?.type !== "asset") return;
    let html = String(page.source);
    for (const [name, file] of Object.entries(bundle)) {
      if (file.type !== "chunk") continue;
      if (file.code.includes(".wasm")) throw new Error("a module is not in the page");
      html = html.replace(/<script type="module"[^>]*><\/script>\s*/, "");
      html = html.replace(
        "</body>",
        () =>
          `<script type="module">${file.code.replaceAll("</script", "<\\/script")}</script>\n</body>`,
      );
      Reflect.deleteProperty(bundle, name);
    }
    page.source = html;
  },
});

export default defineConfig({
  base: "./",
  plugins: [peras({ perasc }), inside(), alone()],
  worker: { format: "es", plugins: () => [peras({ perasc }), inside()] },
  build: { modulePreload: false, target: "es2022" },
});
