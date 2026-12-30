import { defineConfig } from "vitest/config";

// End-to-end tests: they need the release perasc (`cargo build --release -p perasc`)
// and a Chromium (`pnpm exec playwright install chromium`, or PERAS_CHROMIUM).
export default defineConfig({
  test: {
    include: [
      "packages/*/e2e/**/*.test.ts",
      "examples/*/e2e/**/*.test.ts",
      "website/home/e2e/**/*.test.ts",
      "website/src/try/e2e/**/*.test.ts",
    ],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Two files at once: the longest, a universe drawn with no graphics card,
    // takes more than all the others in turn, and a third only slowed them all,
    // past the time of one in the CI (finding M116).
    maxWorkers: 2,
  },
});
