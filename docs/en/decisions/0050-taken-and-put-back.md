# 0050: A value taken from a map and put back

_French translation: [../../fr/decisions/0050-taken-and-put-back.md](../../fr/decisions/0050-taken-and-put-back.md)._

_Status: t1 chosen by the owner on 2026-11-30; protocol registered on 2026-11-30, before any prototype, as the rule of the project asks, after its floor was measured (finding M041) by removal from Peras (finding M046). Asked by the owner on 2026-11-30: the copies a later read never sees, finding F125, the next decision. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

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

### The measure, 2026-11-30

At commit `74a8bff`, every check passed first; `node scripts/bench-putback.mjs`, 21 rounds in one process, the order alternating, production builds ([results](../../../bench/putback/RESULTS.md)). Every version gives TypeScript's frame on A3 and t0's summary on the dashboard; `take` gives `take.ts`'s text in both modes.

| Program                       | A/A (t0 again)         | t1 / t0                    | t2 / t0                |
| ----------------------------- | ---------------------- | -------------------------- | ---------------------- |
| A3, 300 frames                | 0.985 (0.968 to 0.998) | **0.705** (0.685 to 0.919) | 1.207 (1.162 to 1.777) |
| The dashboard, 1,000,000 rows | 0.999 (0.819 to 1.182) | 0.940 (0.805 to 1.190)     | 1.128 (0.902 to 1.307) |

- **CPU load**: 1.00 of the wall time for every version; nothing runs on another core.
- **Memory**: t1 the same as t0 on both (640 KiB, 70,144 KiB); t2 704 KiB on A3, the entries it removes staying in the map's table until it grows.
- **Bytes**: A3 12,111 under t0, 12,157 under t1, 12,292 under t2; the dashboard 15,857, 15,910 and 16,073.
- **`check-regression` against `3b27ab5`**, under t1: 309 modules compared, 10 larger, none smaller; the larger ones are A3's versions and the dashboard, each built with both allocators: `bench/data/dashboard.peras` (+79 bytes), `bench/frame/particles-f1.peras`, `particles-f2.peras`, `particles-f3.peras` and `bench/next/particles.peras` (+46 each). Under t0, the 309 are identical.
- **A3's other versions**, which t1 makes larger, timed by `bench/putback/others.mjs` with the same method, a departure from the protocol, which named A3 alone: `particles-f1` 0.722 of t0 (A/A 1.001), `particles-f2` 0.730 (1.005), `bench/next/particles` 0.780 (1.003).
- **The compiler**: its time 1.057 of `3b27ab5`'s (0.932 to 1.218) under t1, then 1.029 (0.982 to 1.104) measured again, and 1.036 (0.999 to 1.076) under t0, whose code is the same with the pass off: the first figure is inside the noise the third shows (finding M042). Its size grows by 24,368 bytes, t1's pass and t2's method together.
- **Ease**: under t1, nothing a user writes changes. Under t2, one line in each program, `take` for `get`, no error met; the notion learnt is a method that removes the key, and a loop over the map then sees the key last.

### Proposal

**t1.** It meets every criterion: A3 at 0.705 of t0's time, the A/A control at 0.985; the dashboard at 0.940, inside its noise; P2, the garden and every kernel built identical; each module larger measured faster; the compiler within 1.05 when measured again; every result the same, the differential test passed and failed when broken.

**t2 is not kept**: slower than t0 on both programs (1.207 and 1.128) and larger in memory on A3, as a removed entry is not reused, and it asks a user to learn a method. If the owner chooses t1, t2's method, its runtime function and its programs leave the compiler, their code kept in git at `74a8bff`; `PERAS_PROTO_PUTBACK` goes, t1 becoming what every build does.

### Decision, 2026-11-30

**t1**, chosen by the owner. The pass is what every build does; `PERAS_PROTO_PUTBACK` is gone. t2, its method, `map_forget_at` and its programs left the compiler, their code kept in git at `557fe57`; `scripts/bench-putback.mjs` now times A3 and the dashboard as built, each against an A/A control, `bench/putback/RESULTS.md` keeping the three options as measured. Finding F125 is fixed for a map; finding M047 records the trap the differential test caught.
