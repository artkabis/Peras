# 0063: Versions that follow the roadmap

_French translation: [../../fr/decisions/0063-versions.md](../../fr/decisions/0063-versions.md)._

_Status: decided by the owner on 2026-12-02. Peras was then 0.3.0. Amended on 2026-12-30 by [decision 0096](0096-what-a-version-may-change.md): the policy comes with the first publication, not with 1.0, and a change that breaks a program is an item of a phase._

## Context

Peras was 0.0.1 from its first changelog entry, on 2026-11-04, while 62 decisions landed and three phases of the [roadmap](../reference/roadmap.md) were done. The owner, 2026-12-02: the version had fallen behind; it must say, as closely as can be, where the language is, and not fall behind again.

What a version number says, under [Semantic Versioning](https://semver.org/) and as npm and Cargo read it: before 1.0, a new middle number may break a program, and the last number only fixes (`^0.3.0` takes 0.3.1, never 0.4.0). The language is still being developed, and an outside review advised against production in November 2026: below 1.0 is where it is.

As for decision 0060, a version is the owner's to choose, and nothing here was measured.

## Decision

1. **`0.N.x`, where N is the number of phases of the roadmap that are done.** Phases 1, 2 and 4 are done today, so Peras is 0.3.0. The day a phase is marked done in the roadmap, N goes up, with an entry in the changelog.
2. **Only N may break a program.** A change that breaks one waits for the next N, or brings it; the last number takes fixes and what adds without breaking. Every change that breaks a program is said in the changelog.
3. **A check holds it**: `scripts/check-version.mjs`, run by `pnpm run check`, reads the roadmap in English and in French, counts the phases whose every item is done, and fails when the compiler's version (`Cargo.toml`) does not have that middle number, when the two languages disagree, or when a package of the language (`create-peras`, `vite-plugin-peras`, `vitest-peras`) carries another version than the compiler's.
4. **Two channels on npm, once something is published** ([decision 0062](0062-perasc-through-npm.md)): `latest` takes the versions cut by hand (0.3.0, 0.3.1…); `next` takes pre-releases built from `main` (`0.4.0-next.<date>`), for whoever wants the newest. Nothing is tagged or published without the owner.
5. **1.0** comes with the stability policy the roadmap asks before any outside user: what may change, and how a change is announced.

## What a phase done means

A phase is done when it has items and each one is done: a list item struck through or saying "done" ("fait" in French), a table row with nothing left once its struck parts and its parentheses are taken out. The definition was tried on the roadmap before it was written here (M003): it finds phases 1, 2 and 4 done in both languages, phase 3 with five rows left, 5 with one item, 6 with five, 7 with four. Run on 0.0.1, the check fails, as it should.

## Consequences

- `perasc --version` prints `perasc 0.3.0`. The version is written in no module: every module stays as it was. `check-regression` against `c130682`, the commit before decisions 0060 to 0063: 333 modules compared, none changed; the compiler's time 0.991 of before (0.933 to 1.071, median of 11 rounds); its size 5,048,392 → 5,048,192 bytes (−200).
- The examples and the website keep their own versions: they are programs that use Peras, not Peras.
- The changelog's entry for 0.3.0 holds everything since 0.0.1; no version between them is invented.
