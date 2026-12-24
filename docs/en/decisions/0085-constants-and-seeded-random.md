# 0085: Constants and seeded random numbers

[Version française](../../fr/decisions/0085-constants-and-seeded-random.md)

_Status: protocol registered on 2026-12-23, before any measure. **Landed the same day by its rule: n1, JavaScript's constants, and r1 with g2, the package `random-peras` on sfc32**; n2's limits of the integers miss K2 and leave the compiler; r2 was not needed. Asked by the owner the same day ("commence par les nombres"), the first point of phase 3's inventory (idea I071). Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression; if nothing is, the decision says so and nothing lands._

## Context

- **Constants.** `Math.PI` and `Math.E` build (decision 0035). `Infinity`, `NaN`, `Math.SQRT2` and its kin, `Number.EPSILON` and its kin, a test for NaN, and the limits of an integer type do not. A search for a smallest value starts at `1000000.0` in the collections guide itself, a wrong answer the day a price is higher.
- **A defect found on the way** (finding F374): `const TAU: f64 = 2.0 * Math.PI;` at the top of a module is refused by E0233, "must be known when compiling", though it is.
- **Random numbers.** A module draws none. 36 of the repository's 542 Peras files carry a generator by hand, a benchmark's versions counted each, nearly all the same congruence, `seed * 1103515245 + 12345`, whose low bits repeat with a short period. A program that replays, a game, a test or a simulation, needs a seed, which `Math.random()` does not take.

## What a user has without it

`1.0 / 0.0`, `x != x` and `-2147483648` written by hand; a generator copied from elsewhere, its quality unknown.

## The options

**Constants**

- **n0, today.**
- **n1, JavaScript's names.** `Infinity` and `NaN`, typed as a literal, so an `f32` where one is asked for; `Math.LN2`, `LN10`, `LOG2E`, `LOG10E`, `SQRT2`, `SQRT1_2`; `Number.EPSILON`, `MAX_VALUE`, `MIN_VALUE`, `MAX_SAFE_INTEGER`, `MIN_SAFE_INTEGER`, each an `f64`; the tests `x.isNaN()` and `x.isFinite()`, also written `Number.isNaN(x)` and `Number.isFinite(x)`. Every one may be the value of a module `const`.
- **n2, n1 and the limits of each integer type**, `i32.MAX`, `u8.MIN`, which JavaScript has no name for.

**Seeded random numbers**

- **r0, today**: a generator written in the program.
- **r1, a package of this repository**, `random-peras`, written in Peras as `framebuffer-peras` is: `Random.new(seed)`, `next()` an `f64` from 0 to 1, `below(n)` an `i32`. No byte in the compiler, nor in a module that does not import it. Its generator is one of three, each on 32-bit integers, since a managed module's 64-bit ones are `BigInt`: **g1** mulberry32 (32 bits of state), **g2** sfc32 (128), **g3** xoshiro128** (128).
- **r2, a type of the compiler**, `Random`. Its code would be r1's, inlined as r1's is: it cannot be faster. It is built only if r1 fails K6 or K7.
- **Not an option**: `Math.random()` of the page, which takes no seed.

## The budget of bytes

A skeleton of n2, both modes and the tests included, was built and weighed before this protocol: the compiler grows by 4,896 bytes (5,379,048 to 5,383,944), by steps of the linker's pages. Budgets: **n1 4 KiB, n2 6 KiB, r1 none**. The skeleton was run by hand on a dozen constants; no option was timed.

## The programs

- **C1**, the smallest of an array; **C2**, the largest `i32` of an array which may be all negative; **C3**, the mean of measures, the NaN left out; **C4**, a wave, its `TAU` a module constant.
- **R1**, 10⁶ draws summed; **R2**, a shuffle of 10⁵ numbers; **R3**, π by 10⁶ points.

Each is written in TypeScript first, then ported under each option.

## What is measured

- **Right**: each constant's bits against JavaScript's, owned (debug and production), managed, and by the Rust backend; each generator against the same one in TypeScript, 10⁶ draws for five seeds (0, 1, 42, 2³¹, 2³² − 1).
- **Ease**: the tokens changed from the TypeScript, the lines, the errors met.
- **Quality**, by a program of this repository, on 2²⁴ draws and five seeds: chi-square of each of the four bytes; of the lowest bit's pairs; of the first draw of 65,536 successive seeds. No outside battery is run (PractRand and TestU01 are in C and C++): their published results are cited, not claimed.
- **Speed**: R1 to R3, the package against the same generator written in the program, in one process, order alternated, 21 rounds in three runs, the A/A beside; then g1, g2 and g3 against each other.
- **Bytes**: the modules, the compiler, `check-regression`.

## The criteria

1. **K1, right (blocking).** Every constant and every draw equal, in every mode.
2. **K2, nearer TypeScript.** C1 to C4 change fewer tokens than under n0; for n2 over n1, C2 alone.
3. **K3, no regression.** Every module that uses none of it identical; the compiler no slower (at most 1.05), within its budget.
4. **K4, a message.** A constant that does not exist, `Number.MAX_INT` or `i32.MAXIMUM`, is refused, and never read as something else.
5. **K5, quality.** No test of a generator under p = 10⁻⁶.
6. **K6, a package costs no time.** At most 1.05 of the generator in the program, upper bound.
7. **K7, nor weight.** At most 500 bytes over the module with its generator in it.

**Choice.** Constants: n2 if it meets K1 to K4, else n1. Generator: among those that meet K1 and K5, the fastest; when two are within the A/A of each other, the larger state.

## What this cannot show, said now

- `next()` has 32 bits of chance, where `Math.random()` has 52 or 53. `below(n)` is `next()` times `n`, rounded down: some values come more often than others by at most `n` in 2³².
- None of the generators is for secrets: a password or a token takes `crypto.getRandomValues`.
- The quality tests are few; passing them shows no flaw they look for, not that there is none.

### The measure built, and what departs from the protocol, said before any option is timed (2026-12-23)

`bench/seeded/` holds the TypeScript, the ports under n0, n1 and n2, the three generators as a package would hold them and the programs R1 to R3; `scripts/bench-seeded.mjs` measures them.

- **The generators carry no `@frame`.** The attribute is refused in a managed module (E0243), so a package that carries it is for owned modules alone. Without it the same text compiles in both modes, and a `@frame` function may still call it: the compiler proves the rule through the calls.
- **A managed module does not import a package of Peras yet** ([modules](../guide/modules.md)): there, the generator is a file of the program. K1's managed runs are made so. Done since, for both halves of a package ([decision 0091](0091-packages-in-managed-modules.md)).
- **K2 already tells against n2**, seen while checking the script: `i32.MIN` changes more tokens than `-2147483648` does. The criterion stays as registered.
- **A first run was made at `d065c6d`** under a name that belonged to another benchmark (finding M083); it is not kept, and the measure is run again at the commit that names it.

### The options, measured (2026-12-23)

At `afb878b`, on the Xeon of the session (4 cores), Node 24; three runs of 21 rounds in `bench/seeded/results.json`, the tables in [RESULTS.md](../../../bench/seeded/RESULTS.md).

| Tokens changed | C1  | C2  | C3  | C4  | Total |
| -------------- | --- | --- | --- | --- | ----- |
| n0             | 9   | 7   | 14  | 9   | 39    |
| n1             | 6   | 7   | 9   | 4   | 26    |
| n2             | 6   | 9   | 9   | 4   | 28    |

| Time over g1's, imported | R1, sum                | R2, shuffle            | R3, pi                 |
| ------------------------ | ---------------------- | ---------------------- | ---------------------- |
| g1 over itself (A/A)     | 1.002 (0.995 to 1.007) | 1.000 (0.977 to 1.018) | 1.001 (0.999 to 1.003) |
| g2, sfc32                | 0.749 (0.747 to 0.753) | 1.010 (0.986 to 1.028) | 0.752 (0.750 to 0.754) |
| g3, xoshiro128**         | 0.861 (0.855 to 0.865) | 1.138 (1.123 to 1.152) | 0.813 (0.812 to 0.817) |

- **K1, right: met.** C1 to C4 equal TypeScript's in every mode; 5,000,000 draws of each generator equal its TypeScript, in debug, in production and managed; the constants one by one in `constants.test.ts`, and by the Rust backend, which wrote `inf` and `NaN` as they are and did not compile: fixed.
- **K2, nearer TypeScript: met by n1** (26 tokens changed for 39), **missed by n2**: `i32.MIN` changes two more than `-2147483648`.
- **K3, no regression: met.** 479 modules compared with `bd8f3dc`, none larger, smaller or changed; the compiler's time 0.995 (0.883 to 1.145); its size 3,992 bytes more, within n1's 4 KiB (finding F375).
- **K4, a message: met.** `Number.MAX_INT`, `i32.MAX`, `Math.TAU` and `f64.MAX` are refused, by E0200 on the owner's name.
- **K5, quality: met by the three.** The least p of all is 0.0017 (g2, its third byte, one seed of five), among 78 tests.
- **K6, no time: met by the three.** Imported over written in the program, the highest upper bound is 1.012.
- **K7, no weight: met.** The two modules have the same number of bytes.

**The choice, by the rule registered.** Constants: n1. Generator: g2, the fastest on R1 and R3, inside the A/A of g1 on R2, and with the larger state. r2, a type of the compiler, is not built: r1 misses neither K6 nor K7.

### What it leaves open

- **The limits of the integers have no name.** n2 lost on tokens alone; whether `i32.MIN` is easier to read than `-2147483648`, no criterion asked. Its code is at `afb878b`; it would cost the compiler about 1,150 bytes.
- A managed module cannot import the package, as any package of Peras.
- An unsigned number given back by the Rust backend is read as signed (finding F376), found by n2's constants.
