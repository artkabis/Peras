# 0096: What a version may change

_French translation: [../../fr/decisions/0096-what-a-version-may-change.md](../../fr/decisions/0096-what-a-version-may-change.md)._

_Status: decided on 2026-12-30, by the owner's word on phase 8 ("Go"); in force from 0.8.0, the first version to be published. It amends [decision 0063](0063-versions.md), whose point 5 left this policy to 1.0._

## Context

The [roadmap](../reference/roadmap.md#before-using-peras-in-production) asks for a policy "saying what may change between two such versions" before any outside user, and a first publication on npm brings those users. The owner asked on 2026-12-30 whether something was still missing before it ([idea I140](../ideas.md)). Two things were found while answering:

- Decision 0063 lets the middle number alone break a program, and makes it count the phases of the roadmap that are done. The seven were done: no version after 0.7 could have carried a change that breaks one.
- What a later version could only change by breaking programs was looked for in the compiler that day. A program may name its own structure `Duration` or `Map`, or its own function `print`: its own comes before the language's, so a new name of the language breaks nothing. The language's types take no method from a program (`E0234`), so a new method breaks nothing either. But `yield`, `switch` or `new` could name a variable, and a word added to the language later would have broken that program.

What others promise, as the results of a search gave it on 2026-12-30: Go keeps every program of Go 1 compiling, but for security, bugs and what its specification leaves undefined, and promises nothing on speed ([Go 1 and the Future of Go Programs](https://go.dev/doc/go1compat)); Rust lets a minor version break a program only to fix a bug of the compiler or a hole in its types ([RFC 1122](https://rust-lang.github.io/rfcs/1122-language-semver.html)).

A policy is the owner's to choose, as decisions 0060 and 0063 were: nothing here was measured but what the compiler accepts.

## Decision

1. **What is held.** From `0.8.0` to the last `0.8.x`, and within each middle number after it, a program that compiles goes on compiling and gives the same results. That covers:
   - the source, `.peras` and `.apeiron`, as the [reference](../reference/types.md) and the [guide](../guide/getting-started.md) describe the language;
   - what a built module shows to JavaScript: the names it exports, their types in the `.d.ts`, how each value crosses;
   - the command: the names of its commands and options, its exit codes, the fields of `--json`;
   - the code of each error, never used for another;
   - the options of `vite-plugin-peras` and `vitest-peras`, and the engines and versions each package says it takes.
2. **What is not held**: the bytes of a module, its speed and its memory; the words of a message and the order of two; names that begin with `__peras` or `PERAS_`; the `rust` backend; a `.wasm` and a `.js` taken from two different builds.
3. **What the last number may still change**, each written in the changelog under "Results that change":
   - a result that is not what the reference says: it is a bug, and is fixed at once;
   - a program accepted that could corrupt its memory, leak, or stop the compiler: it may be refused;
   - a flaw of security.
4. **A break is planned.** A change that breaks a program is an item of a phase of the roadmap, and comes with the version that marks that phase done. The middle number still counts the phases, and `scripts/check-version.mjs` still holds it to them.
5. **A break is never silent.** What changes meaning is refused first, by an error that says what to write instead: no version gives another result for the same text without a word, point 3 aside. The changelog gives each break under "What breaks", the program before and the program after.
6. **What the language may add at any time**: a name, a type, a method, a form that was refused. A word it would keep for itself is a break, unless JavaScript reserves it already: since 0.8 those words name no variable, no function and no type in Peras either.
7. **What is asked before a version**: `node scripts/check-regression.mjs <the last version>`, which builds every program of the benchmarks and of the examples with both compilers. One that no longer compiles stops the version, or is a break that a phase planned.
8. **1.0** stays the owner's. It asks at least that this policy has held for a version that others use, and that the targets of [decision 0055](0055-method-of-the-tests.md), on what the tests are worth, are met.

## What this does not say

It promises nothing on how long an old version is mended: only the last one published is. It does not cover Peras's own tools for studying an application, which are not in this repository ([decision 0060](0060-a-permissive-licence.md)).
