# Decision 0089: a queue

[Version française](../../fr/decisions/0089-a-queue.md)

_Status: protocol registered on 2026-12-23, before any prototype or measure. The fourth point of phase 3's inventory (idea I071), in the order the owner took. Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression; if nothing is, the decision says so and nothing lands._

## Context

The roadmap names a type, `Deque<T>`; a TypeScript developer has none, and writes an array: `queue.push(x)`, then `queue.shift()`. In Peras `shift` and `unshift` are E0215, and a queue is written by hand: an index that advances over an array never shortened, or a ring.

JavaScript's own hides a trap. A look, not a measure, on V8, a queue kept at a steady length, nanoseconds for one `push` and one `shift`:

| Length  | `shift` | a ring by hand | an index that advances, the array cut now and then |
| ------- | ------- | -------------- | -------------------------------------------------- |
| 100     | 14      | 4              | 5                                                  |
| 10,000  | 43      | 5              | 8                                                  |
| 40,000  | 5,788   | 10             | 25                                                 |
| 100,000 | 14,537  | 21             | 57                                                 |

An array of Peras is a header of 16 bytes, its length, its capacity, the address of its elements and their size with some flags, and its elements in a block of their own, or after the header when it is small. The address of the elements is what frees them: it cannot simply advance.

## The options

- **d0, today**: a ring by hand, a power of two of places, a head and a count; written as well as it can be.
- **d1, JavaScript's names, the elements moved**: `xs.shift(): Option<T>` and `xs.unshift(x)` on every array; each moves the elements that remain by one place, `memory.copy` in an owned module, the engine's own in a managed one.
- **d2, d1's names, the elements moved seldom**: `shift` counts the places left empty at the front and moves the elements only when they are as many as the elements that remain, so that each is moved once on average. In an owned module the count is kept in the free bits of the header's size, read by the functions that grow and release an array; in a managed one, a queue only the function sees, a local `let` whose every use is `push`, `shift`, `length` or `[i]`, is written with an index beside it, any other keeps the engine's `shift`.
- **d3, a type `Deque<T>`**: a ring, with `pushBack`, `popFront`, `pushFront`, `popBack`, `length` and `[i]`. A type more in the checker, the lowering, both generators and what crosses to JavaScript. Built only if d1 and d2 both fail K3.

`splice` is not part of it.

## The programs

- **D1, a breadth-first search** on a grid of 1,000 by 1,000 with walls, its queue of cells.
- **D2, a sliding window**: a million samples, the last 120 kept, their mean.
- **D3, a long queue**: 100,000 waiting, a million served and a million more.
- **D4, a queue of strings**: 10,000 words waiting, 300,000 served.
- **D5, a history**: `unshift` of 300,000 entries, 100 kept by `pop`.

## The criteria

As decision 0088's, corrected by what it taught: ratios of times in one process, 8 runs of 21 rounds, every version loaded again at each run from another one (M061), 95 % intervals, production builds, TypeScript and d0 timed twice. "At most" is of the interval's upper end; where the module against itself spreads past the bound's margin, the bound is undetermined and said so.

- **K1, right.** Every program gives TypeScript's result in debug, in production and managed; `shift` and `unshift` against JavaScript's on 100,000 draws of operations from a seed, `push`, `pop`, `[i] =`, `copy`, `slice`, `sort`, `concat` and growth among them, on numbers of each size, strings and structures; no block left; the differential test draws them and fails when one is broken on purpose.
- **K2, ease.** Over the five programs, fewer tokens of the TypeScript changed than by d0.
- **K3, fast in an owned module.** On each program at most 1.50 of d0's time, a ring made for it, and at most 1.00 of TypeScript's.
- **K4, fast in a managed module.** On each program at most 1.10 of TypeScript's time; for d2, on D3, at most 0.10 of it.
- **K5, memory.** A queue at a steady length keeps at most three times its elements' room, after a million operations as after a thousand.
- **K6, no regression.** A module that calls neither `shift` nor `unshift` is identical to the byte, but for the runtime functions d2 changes, which grow it by at most 64 bytes and slow no program of `scripts/ab-data.mjs`, at most 1.02; the compiler takes at most 1.05 of its time; its budget is 4 KiB for d1, 6 KiB for d2, d1's included. Decision 0088's two parts weighed 8,128.

**The choice.** d2 if it meets K1 to K6; else d1 if it does; else d3 is built and judged by the same criteria; else nothing lands, and the diagnostic of `shift` shows the index that advances.

## What was built, and what changes before the measure (2026-12-23)

**d1** is the compiler of `3208bf2`, 3,928 bytes. **d2** adds 2,208 to it, 6,136 in all, and 31 bytes to the module of a program that uses the heap. Four departures, registered before any measure but after looks:

- In an owned module, `shift` leaves its place empty and the elements move down only when no room is left at the end and a quarter of their number is empty: as many as they are, the rule first written, let a long queue grow its array instead. `unshift` leaves all the room there is before the elements, and takes a place of it each time.
- In a managed one, the queue is an object of the module, `$Queue`, with `push`, `shift` and `length`, so that the rest of the code is written as it was; a local read by `[i]` keeps the engine's array.
- **D3 takes 10,000 turns, not a million**: at some 15 µs each, one round of TypeScript would last 15 seconds (M055).
- **d3's floor is measured before d3 is built** (M041): a ring as a type of its own, written in Peras with its methods, `bench/queue/floor.peras`, on D2 and D5, the two programs where a look puts d2 past K3. If the floor misses K3 there too, d3 is not built.
