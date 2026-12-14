import { defineConfig } from "vite";
import peras from "vite-plugin-peras";

// `perasc`, the compiler, comes from the package `perasc`; the PERASC
// environment variable names another.
export default defineConfig({
  plugins: [peras()],
});
