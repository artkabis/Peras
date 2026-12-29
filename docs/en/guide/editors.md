# Editors

_French translation: [../../fr/guide/editors.md](../../fr/guide/editors.md)._

The editor's support of Peras is part of the language ([decision 0060](../decisions/0060-a-permissive-licence.md)): a VS Code extension in this repository, under its licence, `packages/vscode-peras`, which asks [`perasc serve`](../reference/serve.md) itself ([decision 0061](../decisions/0061-an-open-editor-extension.md)).

## What it gives

In a `.peras` or `.apeiron` file:

| Feature                                                                                     | State |
| ------------------------------------------------------------------------------------------- | ----- |
| highlighting, the grammar checked against `perasc`'s lexer on every file of this repository | done  |
| errors as you type, with their cause and fix, as `perasc check`                             | done  |
| explain an error: the light bulb on it, or _Peras: Explain an Error_                        | done  |
| hover: what a name is, and its type                                                         | done  |
| go to definition, in the file or in a file it imports                                       | done  |
| find every reference                                                                        | done  |
| renaming, within the file; across files and a field not yet (F313)                          | done  |
| the outline of a file: functions, structures, enumerations, module variables                | done  |
| completion: the fields and methods after a `.`, the names in scope                          | done  |
| format the document, as `perasc fmt` ([formatting](formatting.md))                          | done  |
| on save, the module's bytes and the functions that use WebAssembly SIMD                     | done  |
| the project's commands: create a project, build the file, run the tests                     | done  |
| a welcome and help page: what Peras is, its measured strengths, every command, the licence  | done  |

Settings: `peras.perasc` names `perasc` when it is not on the `PATH`; `peras.delay`, the milliseconds after the last keystroke before the errors are asked again (100); `peras.optimize`, the module's size and SIMD on save; `peras.showWelcome`, the welcome page at the first start.

To try it from this repository: `pnpm --filter vscode-peras build` writes `packages/vscode-peras/dist/vscode-peras-<version>.vsix`, which _Extensions: Install from VSIX…_ installs. It is not on the Marketplace: publishing is the owner's.

## How it reaches Peras

```mermaid
flowchart LR
  E["VS Code extension<br/>packages/vscode-peras"] -- "a JSON request a line" --> P["perasc serve"]
```

The extension runs `perasc serve` as a child process and asks it, one JSON line a request ([decision 0042](../decisions/0042-queries.md)); it translates positions (VS Code counts UTF-16 units from 0, `perasc` characters from 1). It is written on VS Code's own API and Node's, with no package at run time.

## How it was chosen

Decision 0061 built three options and measured them in a VS Code started by `scripts/bench-vscode.mjs`: A, the extension asking `perasc serve`; B, a language server in Rust beside `perasc`, the extension its client, which any editor could use; C, the grammar alone. Its figures and verdict are in the [decision](../decisions/0061-an-open-editor-extension.md).

Before it, a language server and an extension were built in the owner's private repository, under [decision 0006](../decisions/0006-licensing.md); they are not distributed and are not the editor's support of Peras.

## Next

- Renaming across files, and a field once `perasc serve` resolves the reads of a field ([finding F313](../findings.md)).
- Why a loop is not vectorized, not only whether (P2b of decision 0061), a change of the compiler for a decision of its own.
- Leaks on a timeline in real time (idea I032).
- Distribution of the extension, when the owner decides.
