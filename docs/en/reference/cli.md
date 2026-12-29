# The `perasc` command

```text
perasc <command> [options]
```

## Commands

| Command                         | Does                                                                                                                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `perasc check <files…>`         | checks every file and reports every error, without building                                                                                                                                  |
| `perasc build <file>`           | checks, then compiles one `.peras` file to WebAssembly, or one `.apeiron` file to JavaScript with the owned and managed modules it imports ([managed modules](../guide/managed.md#building)) |
| `perasc fmt [--check] <files…>` | formats each file in place, at a width of 100; `--check` changes none and names those it would ([formatting](../guide/formatting.md))                                                        |
| `perasc serve`                  | answers the queries of an editor or a tool, JSON on its standard streams ([its protocol](serve.md))                                                                                          |
| `perasc explain <code>`         | shows the page of an error code, such as `E0006`                                                                                                                                             |
| `perasc --version`, `-V`        | shows the version                                                                                                                                                                            |
| `perasc --help`, `-h`           | shows the help, in your language                                                                                                                                                             |

## Options

| Option                        | Applies to       | Meaning                                                                                                                                                                                                                                                                 |
| ----------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--lang en\|fr`               | all              | the language of messages; default: the `PERAS_LANG` variable, then the system's language                                                                                                                                                                                |
| `--json`                      | `check`, `build` | diagnostics as JSON on standard output                                                                                                                                                                                                                                  |
| `--color auto\|always\|never` | `check`, `build` | colours in diagnostics; `auto` (the default) colours a terminal, and the `NO_COLOR` variable turns colours off                                                                                                                                                          |
| `--out <dir>`                 | `build`          | where to write the files; default: `dist`                                                                                                                                                                                                                               |
| `--backend direct\|rust`      | `build`          | the code generator; `rust` needs a Rust toolchain and is used by the project's tests. It compiles no heap value: function values that capture nothing compile, closures that capture do not ([decision 0026](../decisions/0026-closures.md))                            |
| `--no-optimize`               | `build`          | skips the IR optimizations                                                                                                                                                                                                                                              |
| `--allocator debug\|tlsf`     | `build`          | the allocator of a module that uses the heap: `debug`, the default, catches every memory bug, and in either mode every value JavaScript gives that its type cannot hold; `tlsf` allocates in bounded time, for production ([0002](../decisions/0002-tlsf-allocator.md)) |
| `--simd on\|off`              | `build`          | WebAssembly SIMD in loops and the runtime: `on`, the default, is faster; `off` loads in engines without it, such as Safari before 16.4 ([0004](../decisions/0004-strings-without-allocation.md))                                                                        |
| `--threads on\|off`           | `build`          | `parallel for` loops on every core of a cross-origin isolated page, on one thread elsewhere; `off` by default ([0007](../decisions/0007-threads-over-shared-memory.md))                                                                                                 |
| `--link on\|off`              | `build`          | the runtime linked into the module's `.wasm`, so that its calls are inside one module, which the engine inlines; `on` by default, never with threads ([0016](../decisions/0016-faster-from-the-literature.md))                                                          |
| `--imports built\|source`     | `build`          | a `.apeiron` module's imports of `.peras` and `.apeiron` files: `built`, the default, builds each next to it and imports its `.js`; `source` keeps them for a bundler, such as Vite's plugin                                                                            |
| `--tests`                     | `build`          | a build of the file's `test` blocks, which [`vitest-peras`](../guide/tests.md) runs ([0040](../decisions/0040-tests.md))                                                                                                                                                |

## Exit codes

| Code | Means                                   |
| ---- | --------------------------------------- |
| `0`  | success                                 |
| `1`  | the source has errors                   |
| `2`  | a usage, file or tool problem           |
| `3`  | a bug in the compiler: please report it |

## Examples

```sh
perasc check src/*.peras --lang fr
perasc build src/physics.peras --out public/wasm
perasc check src/app.peras --json > diagnostics.json
perasc explain E0108
```
