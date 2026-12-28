# Decision 0094: chains, walks and pairs

[Version française](../../fr/decisions/0094-chains-walks-and-pairs.md)

_Status: protocol registered on 2026-12-28, before any measure. The last item of phase 3, "iterators" ([roadmap](../reference/roadmap.md)). Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression; a part that is none does not land, and the decision says so._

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
