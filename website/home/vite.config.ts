import { defineConfig, type Plugin } from "vite";
import peras from "vite-plugin-peras";
import { perasc } from "./data.ts";
import { page } from "./page.ts";
import { sitemap } from "./sitemap.ts";

/** The three HTML files hold an address each, the site's root, `en/` and `fr/`;
 * what they say is written by page.ts. */
function pages(): Plugin {
  return {
    name: "peras-home",
    transformIndexHtml: {
      order: "pre",
      handler: (_html, { path }) => {
        const atRoot = !/^\/(en|fr)\//.test(path);
        return page(path.startsWith("/fr/") ? "fr" : "en", atRoot ? "./" : "../", atRoot);
      },
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap() });
    },
  };
}

export default defineConfig({
  root: import.meta.dirname,
  // Relative URLs: the page works at any address, such as /Peras/ on GitHub Pages.
  base: "./",
  plugins: [pages(), peras({ perasc })],
  build: {
    // Beside the documentation's own `assets/`, in the same folder once online.
    assetsDir: "home",
    rolldownOptions: {
      input: ["index.html", "en/index.html", "fr/index.html"].map(
        (file) => `${import.meta.dirname}/${file}`,
      ),
    },
  },
});
