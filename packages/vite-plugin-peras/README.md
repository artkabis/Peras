# vite-plugin-peras

_Version française : [README.fr.md](README.fr.md)._

Imports [Peras](https://github.com/artkabis/Peras) modules in a [Vite](https://vite.dev) project: a `.peras` file is compiled to WebAssembly, an `.apeiron` file to JavaScript.

<!-- not published -->

_Not published on npm yet: until it is, [build the compiler from the repository](../../docs/en/guide/getting-started.md)._

<!-- /not published -->

## Install

```sh
npm install --save-dev vite-plugin-peras perasc
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import peras from "vite-plugin-peras";

export default defineConfig({
  plugins: [peras()],
});
```

A new project with everything in place: `npm create peras my-app`.

## Use

```peras
// hello.peras
export fn square(n: i32): i32 {
  return n * n;
}
```

```ts
// main.ts
import { square } from "./hello.peras";

document.body.textContent = String(square(12));
```

- **While you work**, a module is built again when you save it or a module it imports. An error shows in Vite's overlay, with its excerpt, cause and fix.
- **`vite build`** fails on any error, and writes each module as a `.wasm` file of its own, compiled by the browser while it downloads.
- **TypeScript** reads the types of a module in `hello.d.peras.ts`, which the plugin writes beside it when it builds it: run `vite build` before `tsc`. Set `"allowArbitraryExtensions": true` in `tsconfig.json`.
- **A page with a Content Security Policy** must allow WebAssembly: `script-src 'self' 'wasm-unsafe-eval'`. `'unsafe-eval'` is not needed.

## Options

| Option      | Default                             | Does                                                                                                                        |
| ----------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `perasc`    | the project's package `perasc`      | the path of the compiler; the `PERASC` environment variable names one too                                                   |
| `lang`      | the system's                        | the language of the errors, `"en"` or `"fr"`                                                                                |
| `dts`       | `true`                              | writes the `.d.peras.ts` files                                                                                              |
| `allocator` | `"debug"` in dev, `"tlsf"` in build | `"debug"` catches every memory bug and integer overflow; `"tlsf"` allocates in bounded time                                 |
| `simd`      | `true`                              | uses WebAssembly SIMD; `false` for engines without it, such as Safari before 16.4                                           |
| `threads`   | `false`                             | runs `parallel for` loops on several threads where the page is cross-origin isolated; a function chooses by the file's path |

Under MIT or Apache-2.0, as you prefer.
