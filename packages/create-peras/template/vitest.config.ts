import { defineConfig } from "vitest/config";
import perasTests from "vitest-peras";

// The `test` blocks of every .peras file run as Vitest's tests, built by the
// `perasc` of the package `perasc`, or the one PERASC names.
export default defineConfig({
  plugins: [perasTests()],
  test: { include: ["src/**/*.peras", "src/**/*.apeiron"] },
});
