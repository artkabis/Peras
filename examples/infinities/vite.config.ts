import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import peras from "vite-plugin-peras";

// In this repository, use the perasc built by `cargo build --release -p perasc`
// unless PERASC names another one.
const perasc =
  process.env.PERASC ?? fileURLToPath(new URL("../../target/release/perasc", import.meta.url));

/** One file to open or to send: the script and the module inside the page. */
const alone = (): Plugin => ({
  name: "alone",
  enforce: "post",
  generateBundle(_options, bundle) {
    const page = bundle["index.html"];
    if (page?.type !== "asset") return;
    let html = String(page.source);
    for (const [name, file] of Object.entries(bundle)) {
      if (file.type !== "chunk") continue;
      let code = file.code;
      for (const [asset, wasm] of Object.entries(bundle)) {
        if (wasm.type !== "asset" || !asset.endsWith(".wasm")) continue;
        const data = Buffer.from(wasm.source).toString("base64");
        const base = asset.split("/").at(-1) ?? asset;
        const url = new RegExp(
          `new URL\\((["'\`])[^"'\`]*${base}\\1,\\s*import\\.meta\\.url\\)(\\.href)?`,
          "g",
        );
        code = code.replace(url, `"data:application/wasm;base64,${data}"`);
        Reflect.deleteProperty(bundle, asset);
      }
      if (code.includes(".wasm")) throw new Error("the module is not in the page");
      html = html.replace(/<script type="module"[^>]*><\/script>\s*/, "");
      html = html.replace(
        "</body>",
        () =>
          `<script type="module">${code.replaceAll("</script", "<\\/script")}</script>\n</body>`,
      );
      Reflect.deleteProperty(bundle, name);
    }
    page.source = html;
  },
});

export default defineConfig({
  base: "./",
  plugins: [peras({ perasc }), alone()],
  build: { modulePreload: false, target: "es2022" },
});
