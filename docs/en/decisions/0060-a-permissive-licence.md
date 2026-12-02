# 0060: A permissive licence for the language, proprietary tools for studying an application

_French translation: [../../fr/decisions/0060-a-permissive-licence.md](../../fr/decisions/0060-a-permissive-licence.md)._

_Status: decided by the owner on 2026-12-02. It amends [decision 0006](0006-licensing.md), whose open core was under the AGPL, and [decision 0042](0042-queries.md), which left the language server and the VS Code extension proprietary._

## Context

Decision 0006 put the compiler, its runtime and its build plugins under the AGPL-3.0-or-later, with a runtime exception so that compiled programs stay their authors'. It wanted a modified Peras never to be closed into a product. On 2026-12-02 the owner said that this was not the intent: the restrictive terms were meant for the tools that study an application (its use of the processor and of memory, what it wastes, its leaks), which feed what Peras learns, never for the language. The language, its compiler and the tools a developer needs to use it should carry a licence as open as possible, so that Peras can be adopted.

What the owner weighed that day, in the conversation that led here:

- a strong copyleft is a reason some companies give for not using a tool at all, even a compiler; the languages that were adopted carry permissive licences: Rust and its crates `MIT OR Apache-2.0`, Zig MIT, TypeScript Apache-2.0;
- Zig is financed by a foundation that lives on donations, many of them from companies whose products are built on it; a permissive licence is what lets those products exist;
- an editor's support is part of adopting a language, and a developer expects it to be open and free.

The rule that a decision compares its options by measure is about what the compiler does and what it costs; a licence is the owner's to choose, and nothing here was measured.

## Decision

1. **The language is under `MIT OR Apache-2.0`**, at the choice of whoever uses it, as Rust is: the compiler and its crates, the runtime, the allocators and the JavaScript loader, the build plugins (`vite-plugin-peras`, `vitest-peras`, `create-peras`), the website, the documentation and the benchmarks. The texts are in [LICENSE-MIT](../../../LICENSE-MIT) and [LICENSE-APACHE](../../../LICENSE-APACHE). Apache-2.0 brings a grant of patents that MIT does not; MIT is the shorter and is compatible with more licences.
2. **The runtime exception goes.** Under a permissive licence a compiled program owes nothing but the notice, so there is nothing left for an exception to grant; `RUNTIME-EXCEPTION.md` and its translation are removed.
3. **The examples stay under 0BSD**: copying them asks nothing, not even the notice.
4. **The editor's support is part of the language.** A VS Code extension for Peras is built in this repository, under the same licence, asking `perasc serve` directly ([decision 0042](0042-queries.md)'s queries): highlighting, errors as one types, help to optimize, the project's commands. Its protocol is a decision of its own. The language server and the extension of `peras-tools` are not moved here and are no longer the editor's support of Peras.
5. **The tools that study an application stay proprietary**, in the private repository `peras-tools`: the analysis of what an application uses and wastes, of its leaks, of where Peras could replace a part of it. They use Peras through what it publishes, as decision 0006 said. The leak checks already in Peras stay in the language: the debug allocator and `__perasHeap.checkLeaks()`.
6. **Contributions are under the same licence**, as the project gives it: whoever opens a pull request licenses it under `MIT OR Apache-2.0` (Apache-2.0's section 5). The grant to the owner that decision 0006 asked, to sell Peras under a commercial licence, is no longer needed and is dropped.

## Who could object

Every commit of this repository on 2026-12-02 is the owner's or was written with an AI assistant under the owner's direction and signed off by the owner; no outside contributor's work is relicensed.

## To check with a lawyer before a first release

- Whether and how copyright attaches to code written with an AI assistant still differs between countries (decision 0006); under a permissive licence it matters less, as nothing is sold, but the notice names its holders.
- The name "Peras" is not protected by any licence; a trademark, if one is wanted, is a separate step.

## Consequences

- The manifests declare `MIT OR Apache-2.0`; `examples/` stay `0BSD`. The README, the contributing guide, the overview and the changelog say it, in English and in French.
- Every dependency of the compiler was already under a licence compatible with both (MIT, Apache-2.0, BSD, ISC, Unicode, Zlib); `cargo deny` checks them as before.
- Code taken from Peras into a closed product owes only the notice. That is the price of adoption, accepted.
