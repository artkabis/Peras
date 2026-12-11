import { defineConfig } from "vitest/config";
import perasTests from "vitest-peras";

// `perasc` from the PERASC environment variable, else the one named here.
const perasc = process.env.PERASC ?? "perasc";

// The `test` blocks of every .peras file run as Vitest's tests.
export default defineConfig({
  plugins: [perasTests({ perasc })],
  test: { include: ["src/**/*.peras", "src/**/*.apeiron"] },
});
