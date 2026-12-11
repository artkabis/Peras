# Peras for VS Code

_Version française : [README.fr.md](README.fr.md)_

![Peras](media/icon.png)

**Peras is the limit that gives the web its form**: a web language with TypeScript's syntax and Rust-grade rigour. `.peras` modules compile to WebAssembly with exact memory and no garbage collector; `.apeiron` modules compile to JavaScript, disciplined by the compiler. This extension brings it into VS Code: every error as you type, explained, before the code ever runs.

## What it does

- **Errors as you type**, each with its excerpt, its cause and its fix, as `perasc check` reports them.
- **Explain an error**: the light bulb on an error, or _Peras: Explain an Error_, opens the page of its code.
- **Hover** for a name's type, **go to definition** (F12) and **find references** (Shift+F12) across imported files, the **outline** of a file, **completion** of names and fields, **formatting** (Shift+Alt+F) as `perasc fmt` prints it.
- **Help to optimize**: on save, the module's size and the functions that use WebAssembly SIMD, in the status bar.
- **The project's commands**: create a project (Vite, Vitest and a first module), build a file, run the tests.
- **Highlighting** of `.peras` and `.apeiron`, the grammar of Peras's site, checked against the compiler's lexer.
- **A welcome and help page** (_Peras: Welcome and Help_): what Peras is, its measured strengths, how to start, every command and setting.

## Why Peras

Measured, each figure with its rival and its limit, in the repository's [README](https://github.com/artkabis/Peras#why-peras): computation with less processor time, faster than expert JavaScript on hashing and images, bugs of web applications stopped at compile time that TypeScript lets through. Where Peras is not better yet, the [observatory](https://artkabis.github.io/Peras/observatory/) shows it too.

## Requirements

`perasc` on the `PATH`, or its path in the setting `peras.perasc`. The extension needs nothing else at run time: no package, only VS Code and Node.

## Settings

| Setting             | What it does                                                                   |
| ------------------- | ------------------------------------------------------------------------------ |
| `peras.perasc`      | The `perasc` to run.                                                           |
| `peras.delay`       | Milliseconds after the last keystroke before the errors are asked again (100). |
| `peras.optimize`    | The module's size and SIMD on save.                                            |
| `peras.showWelcome` | The welcome page the first time the extension starts.                          |

## Licence

Free software under the [MIT](https://github.com/artkabis/Peras/blob/main/LICENSE-MIT) or the [Apache 2.0](https://github.com/artkabis/Peras/blob/main/LICENSE-APACHE) licence, at your choice, as Peras is. Copyright © 2026 Artkabis and the Peras contributors.
