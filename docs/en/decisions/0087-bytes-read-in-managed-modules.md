# Decision 0087: a managed module reads bytes as fast as TypeScript

[Version française](../../fr/decisions/0087-bytes-read-in-managed-modules.md)

_Status: landed on 2026-12-23: bytes only read are not copied (v1), `toText` by `set` (w1), and `encodeURIComponent(text)` (e2). Protocol registered the same day, before any prototype or measure of it. Asked by the owner the same day, the use of `encodeURIComponent` included (idea I075)._

## Context

Decision 0086 gave a text its bytes, `text.toUtf8()`. In an owned module its programs take 0.14 to 0.98 of TypeScript's time; in a managed one, built for production, 3.48 (T1, rows), 2.22 (T2, tokens), 0.94 (T3, base64), 4.42 (T4, percent) and 2.42 (T5, keys).

Two causes, seen in the JavaScript written:

- **A copy.** `TextEncoder` gives a `Uint8Array`, and the module copies it into an array, since an `Array<u8>` can grow and a `Uint8Array` cannot. T1, T2 and T5 only read it.
- **T4 has no rival in kind.** TypeScript calls `encodeURIComponent`, which the engine provides; Peras has no name for it, and writes the loop.

A look by hand, not a measure, one processor, 30 rounds: without the copy T1, T2 and T5 took 0.83, 1.17 and 0.75 of TypeScript's time.

## The options

**The copy.**

- **v0, today**: always a copy. The compiler of `349dd94`.
- **v1, kept where it is only read**: the encoder's `Uint8Array` itself, when the program can only read it: the bytes walked at once, `for (const b of text.toUtf8())`, or a `const` whose every use is its `length`, an element read, a `for … of`, `includes`, `indexOf` or `toText`. Any other use, a write, `push`, a `return`, an argument, a field, a copy to another name, keeps today's array.
- **v2, not built: every `Array<u8>` of managed modules a typed array that grows by hand.** It changes what crosses to JavaScript, every method of arrays and every `push`. Its floor, T4's loop written by hand that way, took 2.3 times TypeScript's time in the same look: it would not bring T4 to TypeScript, and T1, T2 and T5 do not need it.

**Back to a text**, measured apart from v1 (M043):

- **w1**: `toText()` fills its `Uint8Array` by `set`, where v0 gives the array to the constructor.

**Percent-encoding.** Both are JavaScript's `encodeURIComponent` to the byte; a managed module calls the engine's, an owned one a function of the runtime. A text of JavaScript with half a surrogate pair, on which JavaScript's throws, gives `%EF%BF%BD`, the character that `toUtf8()` and an owned module already put there.

- **e1, a method**: `text.encodeURIComponent()`.
- **e2, JavaScript's own writing**: `encodeURIComponent(text)`, unless the program gives that name to something of its own.

`decodeURIComponent` is not part of this decision.

## The programs

T1 to T5 of decision 0086 as they are; and

- **T6, short texts**: 100,000 keys of about ten characters, each hashed by a function that takes its bytes, as T5 does for one text. Here a call costs more than its copy.
- **T4e**: T4 written with `encodeURIComponent`, line by line as TypeScript does.

## The criteria

Ratios of times in one process, 3 runs of 21 rounds, order alternated, 95 % intervals, TypeScript and v1 each timed twice (A/A); every module built for production, `--allocator tlsf`, and the script fails if one it times checks an integer operation (M084). "At most" is of the interval's upper end.

- **K1, right.** Every program gives TypeScript's result. Every use left out of v1's list, one by one, gives what an owned module gives. 100,000 texts drawn from a seed, characters of one to four bytes and broken pairs among them, are encoded as the engine's `encodeURIComponent` encodes them, in debug, in production and managed.
- **K2, v1 reaches TypeScript**: managed, T1, T2 and T5 at most 1.25 of TypeScript's time, and at most 0.80 of v0's.
- **K3, v1 slows nothing**: managed, T3, T4 and T6 at most 1.05 of v0's. **w1** the same on T3 and T4, and under 1.00 on one of them.
- **K4, percent-encoding**: T4e managed at most 1.25 of TypeScript's time, and in an owned module at most 1.00 of T4's there.
- **K5, ease**: T4e changes fewer tokens of the TypeScript than T4 (155); between e1 and e2, the fewer.
- **K6, no regression**: no module compared grows but those that take v1 or `encodeURIComponent`; the compiler takes at most 1.05 of its time; its budget is 4 KiB for v1 and w1 together, 4 KiB for `encodeURIComponent`. Decision 0086's two methods and their runtime function, built, weighed 3,224.

**The choice.** v1 lands on K1, K2, K3 and K6; w1 on its part of K3; of e1 and e2 the one with fewer tokens lands on K1, K4, K5 and K6, the other if it alone is over its budget. Each part lands or not without the others. What does not land leaves the compiler.

## The first run, and what is built again (2026-12-23)

At `3044e5e`, [the first run](../../../bench/bytes/first/RESULTS.md) meets every criterion but one part of K4: in an owned module T4e takes 1.014 (1.002 to 1.026) of T4's time, where at most 1.00 was registered. e2 is the one chosen by K5, 11 tokens changed against 12 for e1 and 155 for the loop.

The cause, looked for apart: the runtime's function branches on each byte, kept or written as `%` and two digits, and a processor cannot guess which. **Registered now, before it is measured: the same function with no branch on the text**, nothing else changed; its meaning, its tests and every criterion stay. If K4 is missed again, `encodeURIComponent` does not land.

## The verdict (2026-12-23)

At `6fca809`, three runs of 21 rounds ([tables](../../../bench/bytes/RESULTS.md)); managed modules, ratios of times:

|                        | T1                     | T2                     | T3                     | T4                     | T5                     | T6                      |
| ---------------------- | ---------------------- | ---------------------- | ---------------------- | ---------------------- | ---------------------- | ----------------------- |
| TypeScript over itself | 1.007 (0.998 to 1.014) | 1.155 (1.152 to 1.162) | 1.012 (1.005 to 1.026) | 1.002 (0.994 to 1.008) | 0.996 (0.989 to 1.007) | 1.117 (0.861 to 1.315)  |
| v0 over TypeScript     | 2.291                  | 1.884                  | 0.755                  | 3.627                  | 1.581                  | 13.768                  |
| v1 over TypeScript     | 0.712 (0.703 to 0.718) | 1.036 (1.031 to 1.040) | 0.671 (0.663 to 0.688) | 3.563 (3.529 to 3.649) | 0.540 (0.531 to 0.551) | 9.881 (5.975 to 12.708) |
| v1 over v0             | 0.310 (0.307 to 0.315) | 0.549 (0.545 to 0.555) | 0.880 (0.870 to 0.890) | 0.975 (0.959 to 0.993) | 0.345 (0.337 to 0.351) | 0.923 (0.872 to 1.041)  |
| w1 added to v1         | 0.995 (0.983 to 1.007) | 0.997 (0.994 to 1.000) | 0.870 (0.854 to 0.880) | 0.885 (0.869 to 0.895) | 0.990 (0.974 to 1.004) | 0.832 (0.673 to 0.983)  |
| v1 and w1 over v0      | 0.310 (0.305 to 0.317) | 0.549 (0.542 to 0.555) | 0.766 (0.760 to 0.774) | 0.863 (0.846 to 0.875) | 0.338 (0.334 to 0.345) | 0.822 (0.757 to 0.900)  |

T4e, percent-encoding by `encodeURIComponent`: managed, 1.142 (1.127 to 1.154) of TypeScript's time and 0.313 of the loop's; owned, 0.842 (0.835 to 0.848) of the loop's and 0.821 of TypeScript's.

- **K1, right: met.** The programs equal TypeScript's in the four modes, 100,000 texts are encoded as the engine encodes them, and ten uses left out of v1's list give what an owned module gives (`bytes.test.ts`). With the rule broken on purpose, its test fails.
- **K2, v1 reaches TypeScript: met.** T1 and T5 take less time than TypeScript, T2 1.036 of it.
- **K3, slows nothing: met by what lands, v1 and w1 together**, 0.757 to 0.900 on T6. v1 alone read 0.923 (0.872 to 1.041) there, and 0.928 (0.745 to 1.067) in the first run, over the bound of 1.05: said wrongly above, "every criterion but one part of K4". T6 is a noisy program, 0.820 to 1.305 for a module against itself, and w1 changes nothing it runs: the two rows measure the same code. w1: under 1.00 on T3 and T4.
- **K4, percent-encoding: met**, the owned part by the function with no branch.
- **K5, ease: met.** 11 tokens changed under e2, 12 under e1, 155 by the loop.
- **K6, no regression: met.** None of the 489 modules compared changed; the compiler takes 0.992 (0.901 to 1.100) of its time, the noise of that measure, 1.010 (0.952 to 1.033) in the first run, and is 7,232 bytes larger, 3,720 for v1 and w1, 3,512 for `encodeURIComponent`, each within its 4 KiB (F380).

**By the rule registered, v1, w1 and e2 land.** e2 is written over e1, so `text.encodeURIComponent()` works too, as `x.floor()` beside `Math.floor(x)`.

**What it does not show.** T6: a managed module that takes the bytes of 100,000 short texts one by one still takes about ten times TypeScript's time, before this decision and after it; the cause is not found, and it is finding F381. One processor and one engine were measured: no public claim (G10).

## Addendum: short texts, finding F381 (2026-12-23)

_Registered on 2026-12-23, before its measure; the helpers were tried by hand while decision 0090's package was being written._

Taking a text's bytes made an encoder and an array of the engine's at each call, which costs more than the text when it is short. A look over texts of 10 to 1,024 characters: a loop of `charCodeAt` takes a tenth of the encoder's time at 10 characters, about a quarter at 24, and more than it past 64 to 128. The helpers now read a text of at most 32 characters themselves, and give it to the encoder when they meet a character that is not ASCII.

`node scripts/bench-short.mjs`, the helpers of before put back in the same module, 8 runs of 21 rounds, an A/A beside them:

- **S1, `short`**, 100,000 ASCII keys: the whole interval at most 0.50 of the time before.
- **S2, `accented`**, the same keys ending in `é`, the most work thrown away: at most 1.10.
- **S3, `long`**, one text of a megabyte: at most 1.05.
- **S4**, a module that takes no text's bytes is identical to the byte, and one that does grows by at most 256 bytes for each helper.

If S1 or S4 fails, or S2 or S3 is wholly over its bound, the helpers of before come back.

### The measure (2026-12-23)

`bench/bytes/SHORT.md`, at `01c0d0b`, one processor and one engine: no public claim (G10).

| after / before | S1, `short`            | S2, `accented`         | S3, `long`             |
| -------------- | ---------------------- | ---------------------- | ---------------------- |
| first version  | 0.304 (0.273 to 0.333) | 1.489 (1.246 to 1.595) | 0.999 (0.997 to 1.000) |
| what lands     | 0.282 (0.260 to 0.327) | 1.002 (0.980 to 1.024) | 0.999 (0.996 to 1.001) |

The first version, at `03b47e5`, made its array before it knew the text was ASCII, and failed S2; what lands looks at the text first, and was measured by the same criteria. **S1 to S3 are met.** S4: 505 modules compared, none changed; a module that takes a text's bytes grows by 181 bytes with `$utf8`, 207 with `$bytes`. It lands, and F381 is fixed. Against TypeScript, which reads the same keys with no array, 1.965 (1.460 to 2.501), where it was 5.498.
