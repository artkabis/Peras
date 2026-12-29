# create-peras

_Version française : [README.fr.md](README.fr.md)._

Starts a project in [Peras](https://github.com/artkabis/Peras), a language with TypeScript's syntax that compiles to WebAssembly:

<!-- not published -->

_Not published on npm yet: until it is, `node packages/create-peras/index.mjs <folder> --from .` in the repository does the same with the compiler built there._

<!-- /not published -->

```sh
npm create peras my-app
cd my-app
npm install
npm run dev
```

or, with pnpm:

```sh
pnpm create peras my-app
cd my-app
pnpm install
pnpm dev
```

The folder holds a page made with [Vite](https://vite.dev) that calls a function written in Peras, `src/hello.peras`, and the test of that function, run by [Vitest](https://vitest.dev):

| Command         | Does                                                       |
| --------------- | ---------------------------------------------------------- |
| `npm run dev`   | serves the page, built again when you save                 |
| `npm test`      | runs the `test` blocks of `src/*.peras`                    |
| `npm run build` | writes the page in `dist/`; it fails on any error          |
| `npm run check` | builds, checks the types of the TypeScript, runs the tests |

Next: [the guide](../../docs/en/guide/basics.md).

Under MIT or Apache-2.0, as you prefer.
