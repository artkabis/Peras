# 0050: A value taken from a map and put back

_French translation: [../../fr/decisions/0050-taken-and-put-back.md](../../fr/decisions/0050-taken-and-put-back.md)._

_Status: protocol registered on 2026-11-30, before any prototype, as the rule of the project asks, after its floor was measured (finding M041) by removal from Peras (finding M046). Asked by the owner on 2026-11-30: the copies a later read never sees, finding F125, the next decision. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What the compiler does today, read before writing this (finding M020):

- **`m.get(k)` copies a value that holds a buffer** (`docs/en/guide/collections.md`): in A3's grid, `let list = grid.get(key).unwrapOr([]); list.push(i); grid.set(key, list);` is lowered to `buf.clone (map_value_h …)`, a new list and the old one's elements copied into it, then `map_put_i`, which releases the value the entry held, and `map_store_h`, which stores the new one: a copy and a release for each particle of each frame (A3's optimized IR at `a20aa2e`). The decision 0046's dashboard does the same with a structure that holds a string (finding F216).
- **What the copy is for**: the map keeps its own value while `list` is changed. Where the value is put back at the same key before the map is read again, nothing can see the map's own value, and the copy and the release are work no read uses.
- **The second copy of A3**, `const list = entry.1.copy()` in the loop over the grid, is written in the program; removing it changes nothing measurable (below).
- **The floor, by removal from Peras** (finding M046), A3 at 300 frames built for production, 21 rounds in one process, every version giving TypeScript's result, the A/A control f3 against itself at 1.003 (0.875 to 1.181): the grid written by hand so that no list is copied, a map from the cell to the index of its list and the list pushed in place, **0.735** of f3's time (0.590 to 0.776), 1.491 times TypeScript's where f3 takes 2.045; the second copy removed alone, 0.998; both, 0.721. The dashboard's copy of a value that holds a string was about 57 ms of its 672 per 1,000,000 rows, measured by removal (finding F202).

## The options

- **t0, nothing.** The reference.
- **t1, taken and put back by the compiler**: `let v = m.get(k).unwrapOr(d)`, then `m.set(k2, v)` in the same block, with `k2` the same key (the same local, or the same expression of locals none of which is assigned between), `m` neither read nor changed between but through `v`, no `break`, `continue` or `return` between, and `v` not read after the `set`: the `get` is lowered as a take, the entry's value moved into `v` with nothing copied, the entry owning nothing until the `set` stores into it again with nothing released. What a user writes does not change. Between the take and the set the map lacks the value; only a trap can stop the program there, and a trap ends the call, as it would have with the copy.
- **t2, a method `m.take(k)`**: `Some(value)` moved out of the map, the key removed, or `None`; `let list = grid.take(key).unwrapOr([])` written instead of `get`, then `set` as today, which adds the key again at the end of the order of insertion. In both modes. It changes what a user writes, a method to learn, and the order a loop over the map sees.
- **Not built, said now: a block released reused by the next allocation of its size** (the reuse of Perceus, Reinking et al., PLDI 2021). It would remove at most the allocation of the copy, not the copy of its elements nor the release, a part of what t1 removes; its floor cannot be measured by removal without building its runtime, and it is named here for a decision of its own, not ranked by a guess (finding M001).

## The programs

- **A3**, decision 0047's particle scene with f3, `bench/frame/particles-f3.peras`, against TypeScript; under t2, written with `take`.
- **The dashboard** of decision 0014, `bench/data/dashboard.peras`, at 1,000,000 rows, by `scripts/ab-data.mjs`.
- **P2, the garden and the kernels of `bench/browser`**, where no value is taken from a map: nothing may be slower.
- **Every module of the repository**, by `scripts/check-regression.mjs`.

## What is measured, registered now

1. **Correctness**: the differential test, its generator extended with values taken from a map and put back, strings, arrays and structures that hold them, the same key and another, a read of the map between, a `continue` between, a value read after the `set`; passed with `PERAS_DIFFERENTIAL_SEEDS=2000`, and failed with the option broken on purpose (finding M015); every result of A3, the dashboard and P2 the same as the reference's; under t2, the same as TypeScript's, the order of a loop over the map included.
2. **Speed**: each option against t0 in one process, the order alternating round by round, 21 rounds, with an A/A control (finding M042).
3. **CPU load**: the time a core is kept busy over A3's frames.
4. **Memory and bytes**: each module's size under each option, by `check-regression`; the peak of memory of A3 and the dashboard.
5. **The compiler**: its time (median ratio at most 1.05) and its size.
6. **Ease**: under t1, nothing a user writes changes; under t2, the lines changed in A3 and the dashboard, and the notion learnt, said with the errors met writing them.

## The criteria, registered now

An option is kept when: every result is the same; it passes the differential test and fails it when broken; A3 or the dashboard takes at most 0.95 of t0's time, the A/A control's median within 0.95 to 1.05; P2, the garden and every kernel take at most 1.05; no module is larger, but those whose time it measures faster, each named with its figures (finding M038); the compiler is no slower than 1.05. Of the options kept, t1 over t2 unless t2 takes at most 0.95 of t1's time on A3, since t1 asks nothing of a user.

## What this cannot show, said now

The programs are the project's: a program that reads the map between the `get` and the `set`, or that keeps `v` after it, keeps its copy under t1, and the measure says how often that happens only in these programs. The managed mode's copies, A1's notes, are JavaScript's and are not touched here.

## Record

### The prototypes, 2026-11-30

Both options are built, each behind `PERAS_PROTO_PUTBACK`, `t0` the build's default while the decision is open; measured by `scripts/bench-putback.mjs`.

- **t1**, `crates/perasc-ir/src/putback.rs`, a pass on the IR after the reuse of lookups (decision 0016): where a list of statements finds an entry, copies its buffers in the branch where it is found, then sets the same key with each of those buffers stored again, the copy becomes `map_take_h`, which gives the buffer the slot names, and the `set` gives the entry it found, `if e >= 0 { e2 = e } else { e2 = map_put… }`, releasing only the string key it was given. On A3 and the dashboard, the one copy of each is taken (their IR read under t1).
- **t2**, `m.take(k)`: a method of `Map` in the checker, a change of the map as `delete` is; in an owned module, the entry found, each buffer taken, each scalar read, then `map_forget_at`, which removes the entry and releases its string key, not its value; in a managed module, `$mapTake`, `get` then `delete`. `bench/frame/particles-take.peras` and `bench/data/dashboard-take.peras` are A3 and the dashboard with one line changed, `take` written for `get`; `bench/putback/take.peras` and `take.ts` check what `take` gives and the order of a loop after it, in both modes, against TypeScript.

Departures from the protocol, said before any measure:

- **t1 is wider than registered** in one condition: `v` may be read after the `set`, which then stores a copy of it (`set(k, v.copy())`); the value the map held belongs to `v` and is released with it, as the take gave it away. The other conditions stand, and one more holds: every buffer copied in the branch where the key is found is stored again by the `set` that follows.
- **t2's `take(k).unwrapOr(d)`** goes through an option, not through the step `get(k).unwrapOr(d)` takes without one (decision 0017): the prototype measures `take` as a user would get it from a first version.
- **What the differential test found**, its generator extended with the ten cases the protocol names and three more under t2: a first t1 took a value whose string key was changed in place between, `k += "b"`, the condition being written as "not assigned" where a string changes through a loan (seed 49, as the test generated before its extension). The key's local must now not be named at all between. Then, with `PERAS_DIFFERENTIAL_SEEDS=2000`, t0, t1 and t2 pass; t1 broken on purpose four ways (that check of the key, the one of a statement that leaves, the one of the map named between, the release of the key given) and t2's `map_forget_at` without its count each fail it. The generated programs reach the take 59 times in 150 seeds.
