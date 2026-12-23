# Decision 0087: a managed module reads bytes as fast as TypeScript

[Version française](../../fr/decisions/0087-bytes-read-in-managed-modules.md)

_Status: protocol registered on 2026-12-23, before any prototype or measure of it. Asked by the owner the same day, the use of `encodeURIComponent` included (idea I075)._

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
