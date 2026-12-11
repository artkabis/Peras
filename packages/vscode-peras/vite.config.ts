// Builds the extension for VS Code, which loads it with `require`: one
// CommonJS file, VS Code's API and Node's modules left to the host. The bench
// runner (src/bench.ts, decision 0061's measures) is built beside it and left
// out of the .vsix by pack.mjs.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { join } from "node:path";
import { defineConfig } from "vite";

const here = import.meta.dirname;
const repository = "https://github.com/artkabis/Peras/blob/main/";

/** The README's "Why Peras", generated from the results files, as HTML items. */
function why(readme: string): string[] {
  const text = readFileSync(join(here, "../..", readme), "utf8");
  const block = /<!-- why:start[^]*?-->([^]*?)<!-- why:end/.exec(text)?.[1] ?? "";
  const items = block
    .replace(/<!--[^]*?-->/g, "")
    .split(/\n- /)
    .map((item) =>
      item
        .replace(/^\s*- /, "")
        .replace(/ {2}\n\s*/g, " ")
        .trim(),
    )
    .filter((item) => item.length > 0);
  if (items.length === 0) throw new Error(`no "Why Peras" in ${readme}`);
  return items.map((item) =>
    item
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[\s(])_(.+?)_(?=[\s.,;:)]|$)/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) => {
        const url = /^https?:/.test(href) ? href : `${repository}${href}`;
        return `<a href="${url}">${label}</a>`;
      }),
  );
}

export default defineConfig({
  define: {
    __PERAS_WHY__: JSON.stringify({ en: why("README.md"), fr: why("README.fr.md") }),
  },
  build: {
    target: "node22",
    outDir: "dist",
    emptyOutDir: true,
    minify: false,
    lib: {
      entry: { extension: join(here, "src/extension.ts"), bench: join(here, "src/bench.ts") },
      formats: ["cjs"],
      fileName: (_format, name) => `${name}.cjs`,
    },
    rolldownOptions: {
      external: ["vscode", ...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
    },
  },
  plugins: [
    {
      name: "peras-grammar",
      // The site's grammar, the one criterion 5 checks, shipped as it is.
      closeBundle() {
        mkdirSync(join(here, "dist"), { recursive: true });
        copyFileSync(
          join(here, "../../website/src/peras.tmLanguage.json"),
          join(here, "dist/peras.tmLanguage.json"),
        );
      },
    },
  ],
});
