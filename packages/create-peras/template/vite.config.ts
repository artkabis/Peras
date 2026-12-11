import { defineConfig } from "vite";
import peras from "vite-plugin-peras";

// `perasc` from the PERASC environment variable, else the one named here.
const perasc = process.env.PERASC ?? "perasc";

export default defineConfig({
  plugins: [peras({ perasc })],
});
