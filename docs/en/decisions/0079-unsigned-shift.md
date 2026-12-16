# 0079: `>>>`, the unsigned shift

[Version française](../../fr/decisions/0079-unsigned-shift.md)

_Status: protocol registered on 2026-12-16, before any prototype or measure, as the rule of the project asks; u1 and u2 measured at `1d03d61`, both meet K1 to K5; **u1 landed**, the owner's choice ("le meilleur compromis"), where the rule's fewest tokens picked u2, whose `x >>> 0` differs from TypeScript's in silence (finding M077). Asked by the owner on 2026-12-16 ("Il nous manque >>> en peras et nous sommes obligé de créer une méthode custom c'est dommage"), idea I054, put before decision 0078's v1b at the owner's word. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

- **TypeScript writes `a >>> b`** to shift the bits of a number as an unsigned 32-bit integer: hash functions and random generators (`Math.imul` and `>>>` together), and `x >>> 0` to read a number as unsigned. The repository's own TypeScript does: the game's mulberry32 (`((t ^ (t >>> 14)) >>> 0) / 4294967296`), Mnemosyne's lowbias32 (`examples/mnemosyne/src/conversation.ts`), the game's seeds (`seed[0] >>> 8`).
- **Peras refuses it**: `>>>` is read as `>>` then `>`, and the error is E0100, "expected a value, found `>`", which does not say the operator is missing.
- **Peras already shifts without the sign**, on unsigned integers: `>>` on a `u32` is WebAssembly's `i32.shr_u` (`crates/perasc-ir/src/lower/ints.rs`) and JavaScript's `>>>` in a managed module. What a writer coming from TypeScript does today is convert, `(h.toU32() >> 16)`, or mask, `(a >> b) & ((1 << (32 - b)) - 1)`, as the cave's hash does, or write a function of their own, as the owner had to.
- **What TypeScript's `>>>` gives cannot fit an `i32`**: `-1 >>> 0` is 4294967295. The type of the result is the decision's real question.

## What a user has without it (finding M053)

The conversions and masks above, written by hand in each program ported from TypeScript.

## The options

- **u0, today.** No `>>>`; `>>` on unsigned integers, conversions and masks. The baseline.
- **u1, TypeScript's meaning.** `a >>> b` on an `i32` or a `u32` gives a `u32`: the bits shifted in as zeros, the value read as unsigned, as TypeScript gives a number from 0 to 2³² − 1; on an `i64` or a `u64`, a `u64`. On the narrower integers, refused with a message that names the conversion to write. `x >>> 0` is then the unsigned reading of `x`, as in TypeScript.
- **u2, the bits kept in the type.** `a >>> b` gives the type of `a`, its bits shifted in as zeros, as Java and C# write it: `-1 >>> 0` is `-1` on an `i32`, `0xffffffff` read as signed; on unsigned types, the same as `>>`.

In every option but u0, `>>>` is lexed as one operator with `>>`'s precedence, and an operand it cannot take gets a message that names the operator; there is no `>>>=`, as Peras has no `>>=`.

## The estimate, before any prototype

The parser's operator table (three adjacent `>`), the checker's typing of the operator, the lowering to `BinOp::ShrU` (already in the IR, the interpreter and both backends), the managed back end's `>>>`, the formatter and the docs: a session for both prototypes together, said now and corrected by the first prototype's IR (finding M064).

## The floors

None: every option compiles to the instruction u0's conversions already give (`i32.shr_u`, JavaScript's `>>>`); the speed criterion checks that it does.

## The programs

- **W1, mulberry32**, the game's random generator, as `examples/game/index.html` writes it in TypeScript.
- **W2, lowbias32**, Mnemosyne's hash, as `examples/mnemosyne/src/conversation.ts` writes it.
- **W3, a seed's high bits**, the game's `((seed >>> 8) / 16777216) * 2 - 1`.

Each ported to Peras under u0, u1 and u2, owned and managed, as close to the TypeScript as each option allows.

## What is measured, registered now

- **Right**: each port gives TypeScript's result for 10⁵ inputs, every 32-bit pattern of the input's high and low bits among them (0, −1, 2³¹ − 1, −2³¹).
- **Ease**: per port, the lines and the tokens changed from the TypeScript, the notions a TypeScript writer must learn, and the errors met while writing it.
- **Speed**: W1 and W2, 10⁶ calls a round, u1 and u2 against u0 in one process, 21 rounds in three runs, the order alternated, u0 built twice for the A/A; the median of the ratios and its 95 % interval (`scripts/stats.mjs`).
- **Bytes and the compiler**: each module's size; `check-regression`.

## The criteria, registered now

1. **K1, right (blocking).** Every port gives TypeScript's results, owned on both allocators and managed.
2. **K2, nearer TypeScript.** The ports of W1 to W3 change fewer tokens from the TypeScript than u0's.
3. **K3, no slower.** W1 and W2 at most 1.02 of u0's time, upper bound.
4. **K4, no regression.** `check-regression`: every module that does not write `>>>` identical; the compiler no slower (median ratio at most 1.05); its growth reported, an open finding if accepted.
5. **K5, a message that names it.** A `>>>` on an operand it cannot take, and a `>>>=`, give a message that names the operator, never E0100's "expected a value".

The option chosen meets K1 to K5 with the fewest tokens changed (K2); u1 on a tie, TypeScript's meaning. If neither u1 nor u2 meets them, nothing lands, and the message of K5 lands alone.

## What this cannot show, said now

- Three programs, all hashes and generators: the uses of `>>>` a codebase has beyond them are not measured.
- The `.d.ts` of a function that gives a `u32` says `number`, as today.

### The prototypes, and their departures, said before any option is timed (2026-12-16)

u1 and u2 are built in one compiler: `>>>` is parsed as one operator (`crates/perasc-syntax/src/parser/expr.rs`), typed by `Checker::unsigned_shift`, lowered to `BinOp::ShrU`, and written `>>>` by the managed back end; `PERAS_PROTO_SHR=u2` builds u2, u1 otherwise (`perasc_check::shift_keeps_type`). u0 is no compiler: it is the ports written without `>>>`. The ports are `bench/shift/u0.peras`, `u1.peras` and `u2.peras`, from `bench/shift/shift.ts`; `scripts/bench-shift.mjs` measures them.

- **K5 is met for the whole family**: `>>=`, `<<=`, `&=`, `|=` and `^=` had the same error as `>>>=`, E0100's "expected a value"; all now get E0104, "`>>=` is not an operator of Peras", with the assignment written in full (finding F360).
- **The errors met while porting**, the ease's third measure: u1, three tries. The first met E0210 (`a ^ (a >>> 15)`, an `i32` against a `u32`) and E0215 (`Math.imul` on a `u32`); the second E0215 again (`Math.imul` on an `i32`: Peras has no `Math.imul`, finding F359, the product is `wrappingMul`, and TypeScript's `| 0` addition is `wrappingAdd`, as `+` stops on an overflow in debug). u2, one try from u1's port, its conversions removed. u0, one try from the same.
- **Tokens changed** are counted by an edit distance on the tokens of each function's body, comments left out (`scripts/bench-shift.mjs`), the same for every option.

### The options, measured (2026-12-16)

At `1d03d61`, on the Xeon of the session (4 cores), Node 24; the rounds in `bench/shift/results.json`, the tables in `bench/shift/RESULTS.md`.

| Criterion                                  | u0, today | u1, TypeScript's meaning         | u2, the type kept                |
| ------------------------------------------ | --------- | -------------------------------- | -------------------------------- |
| K1, results equal to TypeScript's, 3 modes | 300,000   | 300,000                          | 300,000                          |
| K2, tokens changed from the TypeScript     | 103       | 72                               | 64                               |
| K3, mulberry32, time over u0's (A/A 0.998) | 1         | 1.003 (0.988 to 1.017)           | 1.002 (0.962 to 1.014)           |
| K3, lowbias32, time over u0's (A/A 0.981)  | 1         | 0.984 (0.962 to 1.003)           | 0.976 (0.901 to 1.008)           |
| K4, `check-regression c43d5eb`             |           | 444 modules, none changed; 0.987 | 444 modules, none changed; 1.002 |
| K5, `>>>=` and its kind named              |           | E0104                            | E0104                            |

Both meet K1 to K5. The compiler grows by 6,280 bytes in both (5,363,664 to 5,369,944), the operator and the messages of the bitwise assignments; its compile time is unchanged.

### Verdict: u1, the owner's choice (2026-12-16)

The rule registered picks the fewest tokens changed: u2, by 8 tokens of 72. The rule does not see what the measure found while porting: under u2, `x >>> 0` on an `i32` stays signed, `-1 >>> 0` is `-1` where TypeScript gives 4294967295, and a port copied from TypeScript gives a wrong result with no error; u2's port of mulberry32 needed a `.toU32()` at its end, written only because u1's port, made first, had shown where. Under u1 every such place is an error, E0210, until it is converted. Told this, the owner chose on 2026-12-16 "le meilleur compromis"; **u1 lands**, 8 tokens more for no silent difference with TypeScript. The registration's gap is finding M077: a criterion of ease counts what a writer types, never the wrong results a port can carry in silence.

What lands: `>>>` parsed as one operator (`crates/perasc-syntax/src/parser/expr.rs`), typed by `Checker::unsigned_shift`, a `u32` from an `i32` or a `u32`, a `u64` from the 64-bit integers, lowered to `BinOp::ShrU` and written `>>>` by the managed back end; `>>>=`, `>>=`, `<<=`, `&=`, `|=` and `^=` named by E0104 (finding F360). u2 is removed from the compiler, its figures here and its code at `1d03d61`. Tests that failed before: `the_unsigned_shift_and_bitwise_assignments` (the parser) and `the_bits_come_in_as_zeros` (the IR, checked by lowering `>>>` as `>>`). The growth of 6,280 bytes is open finding F361.
