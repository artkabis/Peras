# Editors

_French translation: [../../fr/guide/editors.md](../../fr/guide/editors.md)._

The editor's support of Peras is part of the language ([decision 0060](../decisions/0060-a-permissive-licence.md)): a VS Code extension is to be built in this repository, under its licence, asking [`perasc serve`](../reference/serve.md) directly, with highlighting, errors as one types, help to optimize and the project's commands. Its protocol is registered in [decision 0061](../decisions/0061-an-open-editor-extension.md); nothing of it is built.

Before that decision, a language server and an extension were built in the owner's private repository, under [decision 0006](../decisions/0006-licensing.md), which then made them proprietary. They are not distributed and are no longer the editor's support of Peras; this page says what that first version did and measured, as a reference for the open one.

## What the first version gives

In a `.peras` or `.apeiron` file:

| Feature                                                                      | State |
| ---------------------------------------------------------------------------- | ----- |
| errors as you type, with their codes, as `perasc check`                      | done  |
| hover: what a name is, and its type                                          | done  |
| go to definition, in the file or in a file it imports                        | done  |
| find every reference                                                         | done  |
| the outline of a file: functions, structures, enumerations, module variables | done  |
| completion: the fields and methods after a `.`, the names in scope           | done  |
| format the document, as `perasc fmt` ([formatting](formatting.md))           | done  |
| comments and brackets of both languages                                      | done  |
| renaming, across the files of the workspace; a field not yet (F313)          | done  |

Two settings, `peras.serverPath` and `peras.perascPath`, name the language server and `perasc` when they are not on the `PATH`.

## How it reaches Peras

The first version uses Peras only through what Peras publishes, never its code, as the open one will:

```mermaid
flowchart LR
  E["VS Code extension<br/>(proprietary)"] -- "Language Server Protocol" --> S["peras-ls<br/>(proprietary)"]
  S -- "a JSON request a line" --> P["perasc serve<br/>(this repository, MIT OR Apache-2.0)"]
```

- **`perasc serve`**, in this repository ([decision 0042](../decisions/0042-queries.md), its protocol in [`perasc serve`](../reference/serve.md)), keeps each file opened with its analysis, and answers diagnostics, hover, definition, references, symbols, completion and formatting, in about a tenth of a millisecond. Any tool can use it.
- **`peras-ls`**, the language server, written in Rust with one dependency, translates the editor's Language Server Protocol to `perasc serve` and back, positions included (the editor counts UTF-16 units from 0, `perasc` characters from 1).
- **The extension** is a client of that protocol written on VS Code's own API, with no package at run time.

What a tool needs and Peras does not publish is added to Peras first, by a decision of its own, in the open.

## Where they stand, measured

Each was chosen by a decision of its own, its options built and measured, as in this repository. The figures, on the machine of those runs:

- **The fifty answers** of Peras's query benchmark (`bench/query`), asked through LSP and then through VS Code's own commands: all fifty right, checked by the private repository's CI against a pinned commit of Peras.
- **The first errors** appear about 0.2 s after a file is opened, the extension not yet started; a request on the largest Peras file of this repository answers in 0.2 to 0.4 ms.
- **What it weighs**: the language server's binary, about 0.76 MB, 2.6 MB of memory with six files open; the extension, a package of about 5 KB.

## Next

- The open extension, built and measured as [decision 0061](../decisions/0061-an-open-editor-extension.md) registers it, against what a user has without it, `perasc check` in a terminal.
- Renaming a field, once `perasc serve` resolves the reads of a field ([finding F313](../findings.md)).
- The memory leak analyzer, a proprietary tool the [roadmap](../reference/roadmap.md) plans, built on the debug allocator's checks, which stay in the language.
- Distribution of the extension, when the owner decides.
