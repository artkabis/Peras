# 0097: `a ? b : c` and `a ?? b`

_French translation: [../../fr/decisions/0097-conditional-expression.md](../../fr/decisions/0097-conditional-expression.md)._

_Status: **open**: protocol registered on 2026-12-30, before any prototype and any measure but a skeleton's weight. An item of phase 8 of the [roadmap](../reference/roadmap.md#phase-8-stability), asked by the owner on 2026-12-29 ([idea I128](../ideas.md)) and started on the owner's word for the phase ("Go"). Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression._

## Context

- A choice between two values takes a `match` on a `bool`, or a variable set in an `if`. Among the forms of TypeScript that Peras refuses, the conditional expression is the one its developers write most: 18 and 20 times in 1,000 lines of this project's own TypeScript, 9 and 5 in others' (finding F451); [decision 0046](0046-what-to-build-next-again.md) ranks it sixth.
- Written as a function, it computes both values: `examples/infinities/src/matter.peras` has its own `if_(test, a, b)`.
- The compiler already reads both forms, to refuse them and write what to put instead (`E0106`): `match (a) { true => b, false => c }` and `a.unwrapOr(b)`.

## The options

- **c0. As today**: `E0106`.
- **c1. The `match` it stands for**: `a ? b : c` read as `match (a) { true => b, false => c }`, nothing else changed. A skeleton of it, on 2026-12-29, grew `perasc` by 32 bytes and gave the right results in both modes on 17 calls.
- **c2. An `if` that gives a value**: c1, with the test of an `if`: typed as one, its proof of an option known in each value ([decision 0045](0045-narrowing.md)), not copied before it is read in WebAssembly, and JavaScript's own `a ? b : c` in a managed module where both values are expressions.

In c1 and c2, `a ?? b` is `a.unwrapOr(b)`, whose `b` is computed only when it is needed, and takes an option alone: on a `Result` it is refused, since the error would go without a word (`E0253`'s rule). Precedence is JavaScript's: `??` before `? :`, both after every operator; `a ? b : c ? d : e` and `a ?? b ?? c` read from the right.

A `?` that passes an error on stays what it is: no program that compiles today changes.

Not an option: a function of the library, which computes both values.

## What is measured, registered now

Four programs, each written with an `if`, with a `match` (c1's code), with `a ? b : c` (c2's) and in TypeScript: **P1**, a number chosen in a loop over 1,000,000; **P2**, a text chosen for each of 100,000 rows; **P3**, three choices one inside the other over 1,000,000 numbers; **P4**, a structure chosen for each of 100,000.

- **K1, the same results** as TypeScript's in both modes, one value alone computed, whatever the nesting.
- **K2, no byte more** than the `if`'s module, on each program.
- **K3, no slower** than the `if`: a ratio of at most 1.02 on each program in Node, its 95 % interval read beside an A/A control, three runs of 21 rounds.
- **K4, the compiler**: at most 3 KiB more for c2, estimated from the skeleton of c1 and what c2 adds in four places; 4 KiB is what the checks allow (M078).
- **K5, ease**: the lines of each program against TypeScript's.

**The rule**: c2 if it meets K1 to K4; else c1 if it does; else c0. A criterion that a measure cannot decide is said undetermined, and does not count as met.
