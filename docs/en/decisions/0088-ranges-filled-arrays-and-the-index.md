# Decision 0088: ranges, filled arrays and the index

[Version française](../../fr/decisions/0088-ranges-filled-arrays-and-the-index.md)

_Status: landed on 2026-12-23, by the owner's word ("Oui, garde les deux et note les écarts"): the index of an arrow (i1) and JavaScript's writing of a filled array (f2), each missing one bound of K3 in owned modules, an open finding (F386). The range does not land. Protocol registered the same day, before any prototype or measure. The third point of phase 3's inventory (idea I071), in the order the owner took. Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression; a part that is none does not land, and the decision says so._

## Context

The inventory said: no range, no index given to an arrow, no array filled at once. The repository's own Peras files, at `5ee00c1`, say which of the three is missed. They hold 731 loops `for (let i = a; i < b; …)`, sorted by a script that reads their bodies:

| What the loop does                                                       | Loops |
| ------------------------------------------------------------------------ | ----- |
| counts, its index in a calculation                                       | 482   |
| fills an array, `xs.push(…)` its whole body, one value for all           | 47    |
| fills an array, `xs.push(…)` its whole body, a value made from the index | 37    |
| repeats, its index unused                                                | 68    |
| walks several arrays together, or writes into the one it measures        | 60    |
| walks one array, its index only to read or write it                      | 26    |
| walks one array, its index used elsewhere too                            | 11    |

Most are a loop TypeScript writes the same way, letter for letter: a range takes nothing away that a TypeScript developer misses, and must earn its place by its tokens alone. The 84 that fill an array are a call in TypeScript, `new Array(n).fill(0)` or `Array.from({ length: n }, (_, i) => …)`, and in Peras a loop whose array grows as it goes. An arrow with an index, `xs.map((x, i) => …)`, is E0214 today; the loops above cannot count the programs that gave it up.

## The options

Three parts, each landing or not without the others.

**The index of an arrow.** **i0**, today: a counted loop. **i1**, JavaScript's: the arrow given to `map`, `filter`, `find`, `findIndex`, `some` and `every` may take a second parameter, the index, an `i32`. An arrow of one parameter compiles as it does today, to the byte.

**An array filled at once.** **f0**, today: an empty array and a loop of `push`. Then, each with its room taken once:

- **f1**: `Array.fill(n, value)`, a copy of the value in each place, and `Array.from(n, (i) => …)`, a value made from the index;
- **f2**, JavaScript's own writing: `new Array(n).fill(value)` and `Array.from({ length: n }, (_, i) => …)`, read whole, neither `new` nor `{ length: n }` meaning anything elsewhere.

A length below zero stops the program, as an index out of bounds does.

**A range.** **r0**, today: the counted loop. Both others only after `of`, their end left out, `i` a constant of the turn, their bounds computed once:

- **r1**: `for (const i of range(a, b))`, or `range(b)` from 0, `range` left to a program that has its own;
- **r2**: `for (const i of a..b)`.

Not part of it: a step (20 loops of 731) and counting down (2), left to the counted loop; a range kept in a variable or given to `map`; `xs.entries()`, which needs a pair taken apart in a declaration, a decision of its own.

## The programs

TypeScript written as a developer writes it, then Peras under each option, a million elements where a size is needed:

- **P1**, the index: a price weighted by its rank, `map`; the first element equal to its index, `findIndex`; one row in three kept, `filter`.
- **P2**, one value: a grid of zeros, `f64`, then as many `true`, a sieve's start.
- **P3**, from the index: a table of squares modulo 97, and 100,000 strings, `` `k${i}` ``.
- **P4**, small arrays: 100,000 rows of 16 zeros, each made and summed. Here making the array costs more than filling it.
- **P5**, ranges: a product of two matrices of 200 by 200, three loops, and a sum over a triangle, `j` from `i` to `n`.

## The criteria

Ratios of times in one process, 3 runs of 21 rounds, order alternated, 95 % intervals, TypeScript and each reference timed twice (A/A); every module, managed ones too, built for production, the script failing if one it times checks an integer operation (M084). "At most" is of the interval's upper end; where a module's A/A spreads wider than the bound's margin, the criterion is undetermined there and is measured again with more rounds, not passed.

- **K1, right.** Every program gives TypeScript's result in debug, in production, managed and by the Rust backend; the differential test draws the new forms, 2,000 seeds, and fails when one is broken on purpose; no block is left alive.
- **K2, ease.** Over its programs, the option changes fewer tokens of the TypeScript than today's writing. Between f1 and f2, and between r1 and r2, the fewer.
- **K3, fast in an owned module.** i1 on P1 and r1 or r2 on P5: at most 1.05 of the counted loop's time. f1 or f2 on P2, P3 and P4: at most 1.00 of f0's.
- **K4, fast in a managed module.** The same bounds against today's managed writing, and at most 1.25 of TypeScript's time.
- **K5, bytes.** The module of P5 by a range is no larger than by the counted loop; those of P1 to P4 at most 5 % larger than today's.
- **K6, no regression.** No module compared changes; the compiler takes at most 1.05 of its time; its budget is 4 KiB for each part. The parts built last weighed 3,224 (0086), 3,720 and 3,512 (0087).

**The choice.** A part lands with the option K2 names, on K1 to K6; with the other if that one alone fails one of them; else not at all. What does not land leaves the compiler, and its diagnostic says what to write instead.

## The prototypes, and one bound corrected before the measure (2026-12-23)

Both writings of a filled array give the same module, byte for byte, and so do both ranges: one is timed for the two. A look, seven rounds, not a measure, changed two things in the prototypes, both in managed modules: an arrow that takes the index is written as the loop itself, since the engine's `findIndex` called it at each element in three times the time; and an array of at most 64 places is filled by a loop, faster there than the engine's `fill`.

It also showed a bound that cannot be judged. On P3's strings the work is making the strings, the same in f0 and f2: "at most 1.00" leaves no margin to a module against itself (M054). **Registered now, the look known: on P3's strings alone, at most 1.05**, as for the loops of P1 and P5. Every other bound stays.

## The first run, and what is built again (2026-12-23)

At `f560359`, [the first run](../../../bench/ranges/first/RESULTS.md), 21 rounds in 3 runs:

- **The range does not land.** K2: on P5, r1 changes 72 tokens of the TypeScript and r2 67, where the counted loop changes 22, being TypeScript's own but for its conversions. It is no faster either, 0.998 and 1.000 of the loop's time. It wrote fewer tokens, 153 and 151 against 176, which K2 does not count: a reader of TypeScript learns it, a writer saves three tokens a loop. It weighed about 3,800 bytes. Out of the compiler; `range(…)` is E0200, its fix the counted loop.
- **f2 is the writing of a filled array**: 83 tokens changed, f1 110, today 186. f1 leaves; `Array.fill` is E0200, its fix f2.
- **i1 misses K4 on `findIndex`** alone, 1.228 (1.138 to 1.301) of the counted loop's time in a managed module, where at most 1.05 was registered. The loop written for it read the length once, before; an engine that sees `i < xs.length` drops the check of `xs[i]`.
- **Two undetermined**, their A/A wider than the margin: P3's strings in an owned module, 1.003 (0.986 to 1.052), and P4 in a managed one, 0.999 (0.943 to 1.012).

**Registered now, before the second run**, 63 rounds in 3 runs for the two undetermined: the loop of i1 reads the length at each turn where its arrow calls nothing, and counts by `(i + 1) | 0`, which a look showed to be the whole of the gap; and a filled array of at most 16 places, its number and its value written in the program, is written out, `[0, 0, 0, 0]`. One gain is no option registered, only code shared: the loop of `map` and the one that fills an array are one. Every criterion stays.

**The second run**, at `fcd1566` ([its tables](../../../bench/ranges/second/RESULTS.md)), meets every bound in managed modules and leaves two undetermined in owned ones: today's module against itself reads 1.204 on `findIndex` and 1.043 on the strings, the one loaded first the faster (M061). **Registered now**: 8 runs of 21 rounds, every version loaded again at each run, starting from another; the criteria as they are.

**The third run**, at `93443a6` ([its tables](../../../bench/ranges/third/RESULTS.md)), leaves one bound missed: `findIndex` in an owned module, 1.112 (1.079 to 1.162) of the counted loop's time, at most 1.05 registered; a module against itself, 1.033 (1.014 to 1.050). The strings read 1.043 (1.031 to 1.068) where the module against itself reads 1.044 (1.026 to 1.065): no difference shown, the bound undetermined. A look, 20 instances of each loop alone, found the length read once, before the loop, to cost 8 to 11 % over the length read at each turn. **Registered now**: in an owned module too, the loop of an arrow that takes the index reads the length at each turn; 12 runs of 21 rounds; nothing else changes.

## The fourth run: what the rule says (2026-12-23)

At `3a3f950`, 12 runs of 21 rounds, every version loaded again at each ([tables](../../../bench/ranges/RESULTS.md)); i1 and f2 over today's writing, and over TypeScript:

|          | owned / today          | owned / TypeScript | managed / today        | managed / TypeScript |
| -------- | ---------------------- | ------------------ | ---------------------- | -------------------- |
| weighted | 0.712 (0.706 to 0.717) | 0.145              | 0.854 (0.835 to 0.866) | 0.539                |
| fixed    | 1.090 (1.057 to 1.108) | 0.287              | 0.957 (0.926 to 0.984) | 0.264                |
| third    | 1.026 (1.016 to 1.034) | 0.205              | 0.909 (0.889 to 0.924) | 0.654                |
| zeros    | 0.684 (0.682 to 0.689) | 0.864              | 0.261 (0.252 to 0.267) | 0.987                |
| flags    | 0.796 (0.792 to 0.798) | 0.723              | 0.286 (0.273 to 0.303) | 0.993                |
| squares  | 0.798 (0.795 to 0.802) | 0.070              | 0.514 (0.505 to 0.520) | 0.194                |
| names    | 1.039 (1.031 to 1.059) | 1.215              | 0.841 (0.829 to 0.849) | 0.603                |
| small    | 0.554 (0.551 to 0.556) | 0.740              | 0.736 (0.728 to 0.741) | 0.522                |

- **K1, right: met** in debug, in production and managed, by the programs, `filled.test.ts`, `arrow-index.test.ts` and 2,000 seeds of the differential test. By the Rust backend it cannot be asked: that backend compiles no array.
- **K2, ease: met.** The index changes 29 tokens where today changes 138; f2 83 where today changes 186.
- **K3, fast in an owned module: missed on one program of each part.** `findIndex`, 1.090 (1.057 to 1.108), at most 1.05 registered; the strings, 1.039 (1.031 to 1.059), at most 1.05. A module against itself reads 0.993 and 1.021 there. The six others are met, from 0.554 to 1.026.
- **K4, fast in a managed module: met on the eight**, 0.261 to 0.957 of today's time and 0.194 to 0.993 of TypeScript's.
- **K5, bytes: met**, at most 1.002 of today's module.
- **K6, no regression: met.** None of the 497 modules compared changed; the compiler takes 1.009 (0.969 to 1.133) of its time, 0.994 (0.964 to 1.036) before the last change, and is 8,128 bytes larger, the two parts together under their 8 KiB (F383).

**By the rule registered, neither part lands**: each misses K3 on one program, the index by 5.8 points at the upper end of its interval, the filled arrays by 0.9. The measure is not run again until it passes. The prototypes stay on their branch, and the owner is asked whether both land with the two misses as an open finding, as j1w did (decision 0067), or leave.

**The owner's word, the same day**: "Oui, garde les deux et note les écarts". i1 and f2 land, a departure from the rule registered; the two misses are finding F386.
