# perasc

_Version française : [README.fr.md](README.fr.md)._

The compiler of [Peras](https://github.com/artkabis/Peras), a language with TypeScript's syntax for the parts of a page that must be fast.

- A `.peras` module becomes WebAssembly, its memory freed by ownership rules the compiler checks, without a garbage collector.
- An `.apeiron` module becomes JavaScript, for what talks to the page.

<!-- not published -->

_Not published on npm yet: until it is, [build the compiler from the repository](../../docs/en/guide/getting-started.md)._

<!-- /not published -->

## Install

```sh
npm install --save-dev perasc
npx perasc --version
```

The native binary comes from the package of your system: Linux on x64 and arm64 (glibc 2.34 or later), macOS on Apple silicon and Intel, Windows on x64. No install script runs, and no Rust toolchain is needed.

With Vite, [`vite-plugin-peras`](../../packages/vite-plugin-peras/README.md) calls the compiler for you; `npm create peras my-app` starts a project with everything in place.

## Use

Write `hello.peras`:

```peras
export fn square(n: i32): i32 {
  return n * n;
}
```

Build it:

```sh
npx perasc build hello.peras --out dist
```

`dist/` holds `hello.wasm`, `hello.js`, an ES module that loads it, and `hello.d.ts`, its types:

```js
import { square } from "./dist/hello.js";

console.log(square(12)); // 144
```

| Command                 | Does                                                                          |
| ----------------------- | ----------------------------------------------------------------------------- |
| `perasc check <file>…`  | reports every error of the files, without building                            |
| `perasc build <file>`   | compiles a file; one error, and nothing is written                            |
| `perasc fmt <file>…`    | formats each file in place; with `--check`, only names those it would change  |
| `perasc explain <code>` | explains an error code, such as `E0203`                                       |
| `perasc serve`          | answers an editor or a tool, one line of JSON at a time on its standard input |

An error says where it is, why, and how to fix it, in English or in French (`--lang fr`). Every option is in [the reference](../../docs/en/reference/cli.md).

## From Node

```js
import { binary } from "perasc";

console.log(binary()); // the path of the native binary, to run without starting Node again
```

## What works today

Peras is young: [what a program can rely on, and what is still missing](../../docs/en/reference/status.md). Something that breaks, or an error you did not understand, is worth [an issue](https://github.com/artkabis/Peras/issues).

Under MIT or Apache-2.0, as you prefer.
