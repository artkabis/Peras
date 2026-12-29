# Peras

_Version française : [README.fr.md](README.fr.md)._

A web language with TypeScript's syntax, in two modes:

- a `.peras` module compiles to WebAssembly, its memory released where the compiler proves it can be, without a garbage collector;
- an `.apeiron` module compiles to JavaScript, for what talks to the page.

```peras
export fn mean(xs: Array<f64>): f64 {
  let sum = 0.0;
  for (const x of xs) {
    sum += x;
  }
  return sum / xs.length.toF64();
}
```

<!-- not published -->

_Not published on npm yet: until it is, [build the compiler from the repository](../../docs/en/guide/getting-started.md)._

<!-- /not published -->

## Start

```sh
npm create peras my-app
```

writes a project with [Vite](https://vite.dev), a first module and its test. In a project you have already, take what it needs:

| Package                                                           | Does                                             |
| ----------------------------------------------------------------- | ------------------------------------------------ |
| [`vite-plugin-peras`](../../packages/vite-plugin-peras/README.md) | imports `.peras` and `.apeiron` files in Vite    |
| [`vitest-peras`](../../packages/vitest-peras/README.md)           | runs their `test` blocks with Vitest             |
| [`perasc`](../perasc/README.md)                                   | the compiler; the plugins find it in the project |

This package, `peras`, installs the compiler alone and gives its command: `npx perasc --help`.

## Learn

- [The guide](../../docs/en/guide/getting-started.md), and [the language in the browser](https://artkabis.github.io/Peras/), nothing to install.
- [Why Peras](../../docs/en/why.md): what it does better, measured, and what it does not yet.
- [What works today](../../docs/en/reference/status.md): Peras is young.

Under MIT or Apache-2.0, as you prefer.
