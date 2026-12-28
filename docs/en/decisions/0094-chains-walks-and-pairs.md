# Decision 0094: chains, walks and pairs

[Version française](../../fr/decisions/0094-chains-walks-and-pairs.md)

_Status: landed on 2026-12-28, c2, w2, k1, p1 and e1, every bound of its rule held at the last run ([below](#the-last-run-what-the-rule-says-2026-12-28)): a chain of `map` and `filter` is one loop, in both modes. Protocol registered the same day, before any measure. The last item of phase 3, "iterators" ([roadmap](../reference/roadmap.md)). Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression._

## Context

The roadmap says "iterators". What a program writes under that name was counted on 2026-12-28, by a script that reads TypeScript's tree, in this repository's own TypeScript and JavaScript (391 files, 68,306 lines) and in its 298 installed packages (7,001 files, 1,138,391 lines):

| What is written                                              | Repository |  Packages |
| ------------------------------------------------------------ | ---------: | --------: |
| `for (const x of …)`                                         |      1,171 |     4,521 |
| &nbsp;&nbsp;with a pair taken apart, `[k, v]`                |        319 |       517 |
| `x.forEach(…)`                                               |         58 |     2,309 |
| `x.keys()`, `x.values()`, `x.entries()`                      |         87 |       784 |
| &nbsp;&nbsp;kept in a variable, `next()` called on it        |          0 |        25 |
| `map` or `filter` followed by another array method or a loop |        245 |       928 |
| &nbsp;&nbsp;whose steps only compute                         |        146 |       390 |
| &nbsp;&nbsp;whose steps call a function of the program       |         42 |       245 |
| an arrow that takes a pair, `([k, v]) => …`, of all arrows   |  174/1,471 | 219/7,829 |
| generators, `function*`, of all functions                    |          1 |       161 |
| `take`, `drop`, `toArray` of JavaScript's iterators          |          0 |         7 |

Over both, a chain is a `map` then a `join` one time in two (585 of 1,173); then a `filter` and a `map` (146), a `map` and a `filter` (119), or ends in a `length` (104), another `join` (75), `forEach` (54), another `map` (28) or `filter` (20), `reduce` (19), and `some`, `every`, `find` or `findIndex` (18).

So an iterator in the sense of a type with `next()` is almost never what is missed: it is the loop over keys, values and pairs, `forEach`, and chains that cost nothing between two steps. Today `forEach`, `keys()`, `values()` and `entries()` are E0215 and `[k, v]` is E0102; a chain makes an array at each step but the last, `filter(…).length` alone excepted ([decision 0004](0004-strings-without-allocation.md)).

**The method and the yardstick come from two papers**, read for this decision ([research](../research.md)): Kiselyov, Kobayashi and Palladinos (2024), and the POPL paper of 2017 before it. A chain is built directly in its last form, one loop, step after step, each step written once and giving its value at most once to the next; nothing compiled is rewritten afterwards. And it is judged against the loop a person would write. They do not say what a step that has an effect or stops the program becomes: their functions are total. That rule is this decision's own.

## The options

Four parts, each landing or not without the others.

**A chain.** `map` and `filter`, then `map`, `filter`, `reduce`, `join`, `length`, `find`, `findIndex`, `some`, `every`, `forEach` or a `for…of`.

- **c0**, today: an array at each step but the last.
- **c1**: one loop, when nobody can tell the two apart. The steps are _quiet_: they change nothing, cannot stop the program (no index, no division by what may be zero, no integer arithmetic where an overflow stops the program), always end, and call nothing of the program. What runs between two elements, the last function or the loop's body, is _seen whole_: it waits for nothing, calls nothing unknown (a function value, JavaScript), and changes nor moves anything the chain reads. In any doubt, c0.
- **c2**: c1, and a function of the program is quiet too when its body is: it changes only its own variables, loops only over arrays, calls itself nowhere.
- **c3**, the ceiling: one loop always. It changes what a program does when a step has an effect, so it cannot land; it says what the rule costs.

In a managed module, the loop is written **w1**, `for (const x of xs)`, or **w2**, counted, `for (let i = 0; i < xs.length; i++)`: a look gave the engine's `for…of` 1.7 to 3.6 ns an element, a counted loop 0.5 to 0.6.

**A walk.** **k0**, today: E0215. **k1**: `keys()`, `values()` and `entries()` of an array, a map or a set give an array to the types, which the compiler does not make when it is walked at once or starts a chain. Not built: a type with `next()`, which 25 places would need, against 5,692 loops.

**A pair.** **p0**, today: `e.0`, `e.1`. **p1**: `for (const [k, v] of m)` and `([k, v]) => …`, each name standing for its part where it is, nothing copied; a name left out, `[, v]`, too.

**`forEach`.** **e0**, today: E0215. **e1**: as a statement, the loop it is, `return` going on to the next element, `break` refused as in JavaScript; a `return` inside a loop inside it is refused (4 of 2,309). A method of that name in the module stays a method. **e2**: still refused, its error writing the `for…of` instead.

Not part of it, each kept in [the ideas](../ideas.md) with its count: generators, `flatMap`, `zip`, `take` and `drop`, a pair or a structure taken apart in a declaration, `{ a, b }` in a loop.

## The programs

TypeScript written as a developer writes it, then Peras as today, Peras by the options, and the loop written by hand in Peras; a million elements where a size is needed, 100,000 where they are texts.

- **P1**, the papers' own: `squares` (`map`, `reduce`), `evens` (`filter` on a remainder, `map`, `reduce`), `maps` (seven `map`, `reduce`), `filters` (seven `filter`, `length`).
- **P2**, what programs write most: `tags` (`map`, `join`), `named` (`filter`, `map`, `join`), `kept` (`filter`, `map`, an array), `lines` (`split`, `map`, `filter`, an array of texts), `first` (`filter`, `map`, `find`, past the middle), `twice` (`map`, `map`, an array).
- **P3**, `small`: 100,000 chains of `filter`, `map` and `reduce` over eight numbers.
- **P4**, `called`: the steps of `evens`, each a function of the program.
- **P5**, walks and pairs: `values` (a map's values summed), `keys` (a map's keys, `filter`, `join`), `pairs` (`for (const [k, v] of m)`), `places` (`for (const [i, x] of xs.entries())`).
- **P6**, `each`: `forEach` with the place and an early `return`.
- **P7**, not timed: chains whose steps leave a trace, that stop the program in the middle, that change what they read.

## The criteria

Ratios of times in one process, 3 runs of 21 rounds, order alternated, every version loaded again at each run, 95 % intervals, TypeScript and each reference timed twice (A/A); production builds. "At most" is of the interval's upper end; where a module's A/A spreads wider than the bound's margin, the criterion is undetermined there and is measured again with more rounds, not passed.

- **K1, right.** Every program gives TypeScript's result, P7's trace and error too, in debug, in production and managed; no block is left alive. A test draws chains of up to four steps, quiet or not, and compares what they give and the order of their effects with JavaScript's, 2,000 seeds; it fails when the rule is broken on purpose.
- **K2, ease.** Over its programs, the option changes fewer tokens of the TypeScript than today's writing.
- **K3, fast in an owned module.** A chain that ends in a number (P1, P3, P4, `first`): at most 1.00 of c0's time and 1.05 of the loop's. One that ends in a text or an array: at most 1.05 of c0's. Walks, pairs and `forEach`: at most 1.05 of today's loops.
- **K4, fast in a managed module.** The same bounds against today's managed writing, and at most 1.05 of TypeScript's time.
- **K5, memory and bytes.** A quiet chain that ends in a number makes no block. The owned module of each chain is no larger than c0's; that of a walk, a pair or a `forEach` at most 5 % larger than today's loop. A managed module grows by at most 100 bytes a chain once minified and compressed.
- **K6, no regression.** A module that uses none of it does not change; the compiler takes at most 1.05 of its time. Its budget is 60 KiB for the four parts together, below.

**The choice.** Among c1 and c2, c2 if it passes K1 to K6 and takes at most 0.90 of c1's time on P4, else c1. Between w1 and w2, w2 if it takes at most 0.90 of w1's time on P1 and P3, else w1. k1, p1 and e1 each land if they pass; e2 if e1 does not. What does not land leaves the compiler.

## The budget, from a skeleton

A skeleton of the four parts was built to weigh them, before this protocol and before any time was taken (M069, M078). Over the 4,174,968 bytes of `026202a`, the file grows by 60,552, 1.5 %:

| Part                                                             |  Bytes |
| ---------------------------------------------------------------- | -----: |
| the rule: which steps are quiet, what is seen whole, c2 included | 11,040 |
| the loop: chains and walks rewritten on the tree, for both modes | 23,044 |
| pairs and `forEach`, read by the parser                          |  9,414 |
| the managed generator, what the inliner moved included           |  5,967 |
| the owned lowering                                               |  3,340 |
| the types and the ownership of the new forms                     |  2,835 |
| tables and alignment                                             |  4,912 |

Two earlier skeletons weighed more: a rewrite of the loops already lowered, for owned modules alone, 50,112; and a rewrite on the tree that renamed each use, 72,088 for chains alone. The rewrite is one pass on the checked tree, before either backend: both modes get it from the same code.

## What was built, and a rule corrected before the verdict (2026-12-28)

One pass over the checked tree, before either back end (`crates/perasc-check/src/chains.rs`): it writes the loop step after step, and each name of the program stands for the value it reads, so that a name copies nothing. `quiet.rs` beside it holds the rule: which steps are quiet, what is seen whole. `forEach` is read by the parser as the `for…of` it is. A set has `keys()` and `values()`, and no `entries()`, which would give each of its keys twice.

**An overflow is not an effect.** The protocol left out a step that computes integers wherever an overflow stops the program, that is in a debug build. A `@frame` function with such a chain was then refused in development and accepted in production. An overflow is an error found in the program, not something the program does: the step is quiet in both builds, and a chain is the same loop in both. In a debug build, what runs between two elements may have run on those before the one that overflows.

**Six bugs** were met on the way, in programs without a chain as well, and fixed with a test each: F406, F407, F409 to F412 ([findings](../findings.md)).

## The first run, and what was built again (2026-12-28)

At `f7aa150`, 3 runs of 21 rounds. In owned modules every bound held. In managed modules three programs missed one:

| Program  | Measured                               | Why                                                          | Built again                                                                                      |
| -------- | -------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `values` | 3.00 of TypeScript's time              | the loop went over the map's pairs, each one made            | a map's keys and values are walked by JavaScript's own iterators                                 |
| `lines`  | 1.52 of TypeScript's time, 1.78 before | `trim()` went through a regular expression (F414)            | `trim()` counts the blanks from both ends                                                        |
| `each`   | 1.06 of today's loop                   | the array read under a second name, a counter not kept whole | the array is read by its own name where nothing can replace it, and the counter stays an integer |

Several bounds were undetermined: the order of the versions was rotated from round to round, so that each came after the same one and collected its garbage. The order is now drawn at each round, 7 runs are made in place of 3, and a program one of whose references spreads wider than the margin is timed in more runs.

## The last run: what the rule says (2026-12-28)

At `c51e469`, the compiler that lands, the options not chosen built with perasc at `f89d26a` ([results](../../../bench/iterators/RESULTS.md)). Ratios of times, 95 % intervals; "before" is today's writing without the decision, "TypeScript" the same program in Node:

| Program   | owned / before         | owned / loop by hand   | managed / before       | managed / TypeScript   |
| --------- | ---------------------- | ---------------------- | ---------------------- | ---------------------- |
| `squares` | 0.364 (0.356 to 0.371) | the same instructions  | 0.029 (0.028 to 0.030) | 0.030 (0.028 to 0.031) |
| `evens`   | 0.487 (0.482 to 0.490) | the same instructions  | 0.133 (0.130 to 0.135) | 0.134 (0.131 to 0.137) |
| `maps`    | 0.179 (0.178 to 0.180) | the same instructions  | 0.028 (0.028 to 0.029) | 0.028 (0.028 to 0.029) |
| `filters` | 0.109 (0.109 to 0.110) | 0.813 (0.807 to 0.820) | 0.028 (0.028 to 0.028) | 0.028 (0.028 to 0.028) |
| `first`   | 0.139 (0.138 to 0.140) | 0.900 (0.894 to 0.907) | 0.071 (0.065 to 0.074) | 0.067 (0.064 to 0.069) |
| `small`   | 0.060 (0.059 to 0.060) | 1.001 (0.999 to 1.005) | 0.103 (0.100 to 0.110) | 0.091 (0.089 to 0.095) |
| `called`  | 0.406 (0.404 to 0.410) | 0.907 (0.899 to 0.917) | 0.111 (0.109 to 0.112) | 0.109 (0.108 to 0.111) |
| `tags`    | 0.683 (0.681 to 0.685) | 0.982 (0.979 to 0.985) | 0.361 (0.355 to 0.366) | 0.372 (0.366 to 0.380) |
| `named`   | 0.580 (0.578 to 0.584) | 0.999 (0.994 to 1.003) | 0.363 (0.354 to 0.368) | 0.361 (0.357 to 0.368) |
| `kept`    | 0.684 (0.679 to 0.689) | 0.998 (0.994 to 1.006) | 0.364 (0.352 to 0.371) | 0.362 (0.353 to 0.369) |
| `lines`   | 0.882 (0.878 to 0.891) | 0.991 (0.986 to 1.003) | 0.768 (0.760 to 0.771) | 0.802 (0.795 to 0.812) |
| `twice`   | 0.666 (0.663 to 0.669) | the same instructions  | 0.258 (0.255 to 0.262) | 0.256 (0.252 to 0.259) |
| `values`  | 1.002 (1.000 to 1.008) | 0.998 (0.995 to 1.001) | 0.336 (0.325 to 0.345) | 1.003 (0.996 to 1.008) |
| `keys`    | 0.275 (0.274 to 0.276) | 0.276 (0.275 to 0.277) | 0.583 (0.564 to 0.603) | 0.610 (0.597 to 0.628) |
| `pairs`   | 0.995 (0.993 to 0.996) | 0.998 (0.997 to 0.999) | 0.998 (0.983 to 1.013) | 0.898 (0.886 to 0.911) |
| `places`  | 0.963 (0.956 to 0.975) | 0.989 (0.978 to 1.000) | 0.997 (0.988 to 1.009) | 0.179 (0.176 to 0.181) |
| `each`    | 0.956 (0.947 to 0.966) | 0.983 (0.966 to 0.995) | 1.004 (0.992 to 1.018) | 0.352 (0.349 to 0.357) |

- **K1, right**: the 17 programs give TypeScript's results in debug, in production and managed, no block left; 2,000 chains drawn give JavaScript's, their effects in its order. With the rule broken on purpose, the ceiling c3, 121 of them differ or are refused in an owned module, 378 in a managed one.
- **K2, ease**: the walks and pairs change 30 tokens of the TypeScript in place of 100, `forEach` 9 in place of 32. A chain is written as before, 58 tokens and 58: c1 and c2 change what it costs and not how it is written, which "fewer tokens" could not judge. The loops by hand, which gave that speed, change 518.
- **K3 and K4, fast**: every bound holds, in both modes. In an owned module, a chain that ends in a number takes 0.06 to 0.49 of the time it took, one that ends in a text or an array 0.58 to 0.88; a walk, a pair and `forEach` take the time of the loops they replace, 0.96 to 1.00, and `keys` 0.28 of it, since no array of the keys is made. In a managed module, 0.03 to 0.13, 0.26 to 0.77 and 0.34 to 1.00; beside TypeScript, 0.03 to 1.00.
- **K5, memory and bytes**: a chain that ends in a number makes no block, and `@frame` proves it; the memory of its module no longer grows, where `maps` took 53 MiB more and `filters` 29. The owned module of a chain is 127 to 1,035 bytes smaller; that of a walk, a pair or `forEach` from 81 bytes smaller to 6 larger, 0.1 %. A managed one is at most 35 bytes larger once minified and compressed.
- **K6, no regression**: of the 549 modules of the benchmarks and examples, against `6a07999`, 525 are identical; the 24 others hold a chain or trim a text, below. The compiler takes 1.015 of its time (0.952 to 1.046).

**The choice.** c2 takes at most 0.41 of c1's time on `called`, w2 at most 0.08 to 0.71 of w1's on P1 and P3, both under the 0.90 asked; k1, p1 and e1 pass. **c2, w2, k1, p1 and e1 land**; c1, the ceiling c3 and w1 left the compiler the same day.

Against the papers' yardstick, the loop a person would write: V8 writes the same instructions for both, one by one, for `squares`, `evens`, `maps` and `twice`, and fewer for the chain in nine other programs. The clock alone could not have said so: the loop of `squares`, the same 74 instructions, takes 0.9 to 1.6 ms from one instance to the next, most likely by its place in memory, and gave 0.82, 0.96 then 1.05 of itself in the three runs (M108).

## What it costs, and what it leaves

- The compiler is 58,080 bytes larger, of the 61,440 allowed, 3,440 of them the pages of its errors (F413, open).
- A module that already held a chain changes with it. Eight builds are 289 to 567 bytes smaller. Three owned modules are 60 bytes larger in production, where `join` serves elsewhere too and stays beside the loop; managed ones are 166 to 310 bytes larger before minification, 172 for `trim()` alone.
- An array at each step, as before: where a step reads an index or divides an integer by a variable, which may stop the program, and where it calls a method of a structure, which the rule does not read yet (I117). Where the body of the loop calls a function that has an effect, the steps are one loop that makes one array, and the body walks it.
- Left open: the `for…of` a program writes over an array in a managed module, three to six times a counted loop (F405, I116); generators, `flatMap`, `zip`, `take`, and a declaration that takes a pair apart (I113 to I115).
