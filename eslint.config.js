// ESLint flat config: strict, type-aware rules; any warning fails CI (--max-warnings 0).
import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig(
  // bench/bugs holds deliberately buggy code, linted by its own config in scripts/bench-bugs.mjs.
  // The e2e fixtures are tiny browser apps, one of them broken on purpose.
  {
    ignores: [
      "target/**",
      "**/dist/**",
      "**/node_modules/**",
      "bench/bugs/**",
      // Deliberately buggy too, with its own config in scripts/bench-web-bugs.mjs.
      "bench/web-bugs/**",
      // The case study's TypeScript, measured as written (scripts/bench-case-study.mjs).
      "bench/case-study/**",
      // The demo's TypeScript, measured as written (scripts/demo.mjs).
      "bench/demo/**",
      // The garden's reference, measured as written (scripts/bench-garden.mjs).
      "bench/garden/**",
      // The pond's versions, measured as written (scripts/bench-lanterns.mjs).
      "bench/lanterns/**",
      // Decision 0046's specifications, written as a developer from TypeScript
      // writes them and kept as written; checked by bench/next/tsconfig.json.
      "bench/next/**",
      // Decision 0092's land in TypeScript, measured as written; checked by bench/scene/tsconfig.json.
      "bench/scene/**",
      // Decision 0077's W2, decision 0046's A1 changed in a copy, kept as written; checked by bench/share/tsconfig.json.
      "bench/share/**",
      // Decision 0079's TypeScript, the ports' source, kept as written; checked by bench/shift/tsconfig.json.
      "bench/shift/**",
      // Written by vite-plugin-peras beside a managed module.
      "examples/infinities/src/*.d.apeiron.ts",
      "website/home/src/*.d.apeiron.ts",
      // Decision 0078's W4, AssemblyScript read and counted, not TypeScript.
      "bench/vectors/ease/**",
      // Decision 0047's specification and versions, kept as written; the
      // TypeScript checked by bench/frame/tsconfig.json.
      "bench/frame/**",
      // Decision 0076's versions, measured as written; checked by bench/cave/tsconfig.json.
      "bench/cave/**",
      // Decision 0084's scene, a page measured as written (scripts/bench-webgpu.mjs).
      "bench/webgpu/**",
      // The versions of decision 0031, measured as written (scripts/bench-parallel.mjs).
      "bench/parallel/**",
      // The versions of decision 0014, measured as written (scripts/bench-data.mjs).
      "bench/data/**",
      // The candle's TypeScript as often written, measured as written (scripts/candle.mjs).
      "bench/candle/**",
      // The programs of decision 0038, measured as written (scripts/bench-json.mjs).
      "bench/json/**",
      // The programs of decision 0039, measured as written (scripts/bench-time.mjs).
      "bench/time/**",
      // The programs of decision 0056, measured as written (scripts/bench-chars.mjs);
      // the TypeScript checked by bench/chars/tsconfig.json.
      "bench/chars/**",
      // The workloads of decision 0065, measured as written (scripts/bench-strings.mjs);
      // the TypeScript checked by bench/strings/tsconfig.json.
      "bench/strings/**",
      // The programs of decision 0074, measured as written (scripts/bench-pad.mjs);
      // the TypeScript checked by bench/pad/tsconfig.json.
      "bench/pad/**",
      // The Shield of Achilles, a demo (idea I050), kept as written; its
      // TypeScript checked by examples/shield/tsconfig.json.
      "examples/shield/**",
      // The game's models as data, and its page's script inline (examples/game/README.md).
      "examples/game/public/**",
      // The modules and tests of decision 0040, measured as written (scripts/bench-tests.mjs).
      "bench/tests/**",
      // The versions of decision 0015, measured as written (scripts/bench-stream.mjs).
      "bench/stream/**",
      "packages/*/e2e/fixtures/**",
      "website/.pages/**",
      "bench/browser/kernels.d.ts",
      "bench/browser/parallel.d.ts",
      // AssemblyScript: TypeScript's syntax, its own types (usize, changetype), checked by asc.
      "bench/browser/assemblyscript/**",
      // create-peras's template imports packages it is not installed beside here:
      // linted and type-checked in the project it makes (scripts/bench-create.mjs).
      "packages/create-peras/template/**",
      // The spheres' versions, measured as written (scripts/bench-spheres.mjs);
      // their TypeScript checked by bench/spheres/tsconfig.json.
      "bench/spheres/**",
      // Prototypes run once to decide, then kept so the measure can be run again.
      "bench/prototypes/**",
      // The packages of decision 0062, packed and installed by scripts/bench-npm.mjs;
      // their JavaScript checked by bench/npm/tsconfig.json.
      "bench/npm/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ["*.js", "vitest.config.ts", "vitest.e2e.config.ts"],
          // The scripts have a project of their own, scripts/tsconfig.json:
          // here only the root configs.
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 16,
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // Plain JS scripts run on Node: declare its globals (no extra dependency needed).
    files: ["**/*.js", "**/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
        URL: "readonly",
        performance: "readonly",
      },
    },
  },
  {
    // The browser benchmark's page code runs in a browser.
    files: ["bench/browser/*.js"],
    languageOptions: {
      globals: { document: "readonly", navigator: "readonly" },
    },
  },
);
