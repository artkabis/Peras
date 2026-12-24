# Decision 0091: packages in managed modules

[Version française](../../fr/decisions/0091-packages-in-managed-modules.md)

_Status: landed on 2026-12-24, by its rule: a1, every criterion met. Protocol registered on 2026-12-24, after a skeleton that gave its budget of bytes and before any measure. The fifth step of [decision 0073](0073-packages.md), and the second of the two pieces the owner asked for after the dates (idea I076). Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression._

## Context

An owned module imports an installed package by its name, `import { PlainDate } from "dates-peras"`. A managed module does not: the same line is E0244, and Vite would read the name as JavaScript's. The dates are wanted in a page above all, and a page is a managed module: today the folder `src` of the package is copied beside it, by hand, and again at each version.

A package that serves both modes has two halves, since a structure's methods cross from a `.peras` file to an owned module, and from a `.apeiron` file to a managed one, never from the first to the second ([decision 0090](0090-dates-and-time-zones.md)).

## The options

- **c0, today**: the folder copied beside the page, `"./dates/index.apeiron"`.
- **a1, one name, the half of the mode**: the package's `package.json` names its managed entry beside the other, `"peras": "./src/index.peras"`, `"apeiron": "./src/index.apeiron"`. A managed module takes the second, or the first when there is no other; an owned module, the first. The compiler replaces the name by the path of the file before it checks the module, so that neither the checker, the generator nor Vite knows of packages.
- **a2, the half written in the import**: `"dates-peras/index.apeiron"`, listed in the same map as the `.peras` files. No new field; the name alone gives the owned half, whose methods a managed module does not see.
- **a3, Vite resolves the name**: a rule of the plugin. `perasc check`, `perasc build` and the editor need the types too, so the rule would be written twice, in two languages. Not built.

`perasc build`, without Vite, writes a package's modules, and the JavaScript they call, under `peras_modules/` in the output folder.

## The programs

- **G1**, a page of dates: parses, adds, writes, shows a zone, with `dates-peras`.
- **G2**, a managed module that draws from `random-peras`, whose one half is owned: functions cross, methods do not.
- **G3**, G1 again where the package is a link, as pnpm installs it, and where a second package imports `dates-peras` itself and gives back a date.

## The criteria

- **K1, right.** G1 and G3 give what c0 gives, by `perasc build`, by Vite's dev server, by `vite build` and under Vitest, on both allocators. A package not installed, and a file it does not expose, are E0244 with the command to type. A path out of the folder written by hand, `"./../x.apeiron"`, stays refused.
- **K2, easy.** The number of characters that change when a file of dates goes from `.peras` to `.apeiron`, its import alone; and what is typed to install and to update the package, against c0.
- **K3, small and fast.** Vite's bundle of G1 is c0's to within 16 bytes compressed, names of files aside; the time to build G1 is at most 1.10 of c0's, 21 rounds, an A/A beside.
- **K4, no regression.** Every module of the benchmarks and examples identical; the compiler's time at most 1.05; its size at most 10 KiB more. The skeleton of a1, a2's form included, weighed 8,912 bytes; its first version 24,000, an ordered map read for one entry.
- **K5, nothing written in a package.** The plugin leaves no declaration file in `node_modules`.

**The choice.** a1 if it meets K1 to K5, a2's form kept for the other files of a package; else a2 if it does; else c0 stays and the diagnostic says to copy.

## The measure, and the landing (2026-12-24)

[`bench/managed-packages/RESULTS.md`](../../../bench/managed-packages/RESULTS.md), 21 rounds, one processor; `packages/vite-plugin-peras/e2e/managed-packages.test.ts` holds K1 and K5.

- **K1, right: met.** G1 and G3 give the dates expected by `perasc build` on both allocators, by Vite's dev server, in Chromium too, by `vite build` and under Vitest; G2 draws its dice. A package not installed answers `pnpm add nowhere`; a file not exposed, `"../x.apeiron"` and `"./../x.apeiron"` are E0244.
- **K2, easy: met.** No character changes between the two modes with a1; 14 with a2; with c0 the whole name, and a folder to copy again at each version, where a1 has `pnpm add` and `pnpm update`.
- **K3, small and fast: met.** 2,880 bytes both; `vite build` 1.011 (0.975 to 1.027) of c0's time, c0 against itself 1.042 (0.976 to 1.073).
- **K4, no regression: met.** 513 modules identical; the compiler's time 0.989 (0.907 to 1.048), its size 9,160 bytes more, within the 10 KiB (F387).
- **K5: met**, no file written in the package.

**a1 lands, by the rule**, a2's form kept for a package's other files, listed under `"apeiron"`. `dates-peras` names its managed half; `random-peras` has none yet, and a managed module that wants its methods writes a small `.peras` file of functions around it. The editor's queries (`perasc serve`) read packages the same way.
