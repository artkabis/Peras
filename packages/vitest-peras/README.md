# vitest-peras

_Version française : [README.fr.md](README.fr.md)._

Runs the `test` blocks of [Peras](https://github.com/artkabis/Peras) files, `.peras` and `.apeiron`, with [Vitest](https://vitest.dev).

<!-- not published -->

_Not published on npm yet: until it is, [build the compiler from the repository](../../docs/en/guide/getting-started.md)._

<!-- /not published -->

## Install

```sh
npm install --save-dev vitest vitest-peras perasc
```

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";
import perasTests from "vitest-peras";

export default defineConfig({
  plugins: [perasTests()],
  test: { include: ["src/**/*.{peras,apeiron}"] },
});
```

## Use

A test is written in the file it tests, and reaches its functions, exported or not:

```peras
// src/hello.peras
export fn square(n: i32): i32 {
  return n * n;
}

test "a square" {
  expect(square(12)).toBe(144);
}
```

`npx vitest run` gives one test a block. A failure says where, and both values: `src/hello.peras:7: expected 143, got 144`. The tests are left out of the module that ships.

[What a test can say](../../docs/en/guide/tests.md) is in the guide.

## Options

| Option    | Default                            | Does                                                                      |
| --------- | ---------------------------------- | ------------------------------------------------------------------------- |
| `perasc`  | the project's package `perasc`     | the path of the compiler; the `PERASC` environment variable names one too |
| `include` | every `.peras` and `.apeiron` file | a regular expression: which files are test files                          |

Under MIT or Apache-2.0, as you prefer.
