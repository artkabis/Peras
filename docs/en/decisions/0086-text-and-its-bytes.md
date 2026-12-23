# 0086: Text and its bytes

[Version française](../../fr/decisions/0086-text-and-its-bytes.md)

_Status: protocol registered on 2026-12-23, before any measure. The second point of phase 3's inventory (idea I071), in the order the owner took. Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression; if nothing is, the decision says so and nothing lands._

## Context

- **A Peras program cannot reach a character's code, nor make a text from bytes.** A hash of a text, base64, a percent-encoded address or a tokenizer goes through `split("")` and a table of characters, 4.6 to 11.4 times the time of TypeScript's `charCodeAt` ([decision 0056](0056-characters-of-a-string.md)'s floor), or leaves the module.
- **Decision 0056 tried to read a string in place and kept nothing.** Its `byteAt(i)` gave two results in the two modes, since `length` counts bytes in an owned module and UTF-16 units in a managed one; its `charCodeAt(i)` in an owned module was a walk whose time grows as the square of the text.
- **What it did show**: over an `Array<u8>` that holds the text's bytes, the same programs take 0.31 to 0.79 of the time of TypeScript written for speed. This decision gives that array, instead of an access to the string: its `length` and its elements are the same in both modes.
- **The pieces exist in the runtime of owned modules**: a string is laid out as an `Array<u8>`, so its bytes are one copy of a block; and `str_check_utf8` already checks a text the loader copies in ([decision 0020](0020-text-as-bytes.md)).

## What a user has without it

`split("")` and a table of the characters expected; or the bytes made by JavaScript and given to the module as an `Array<u8>`, which no text made inside the module can be.

## The options

- **b0, today.**
- **b1, two methods.** `text.toUtf8()`, an `Array<u8>` of the text's UTF-8 bytes; `bytes.toText()`, on an `Array<u8>`, an `Option<String>`, `None` when the bytes are not UTF-8, as a fatal `TextDecoder` refuses them; a byte order mark is kept, so that a text comes back as it went.
- **b2, b1 under JavaScript's names**, `new TextEncoder().encode(text)` and `new TextDecoder("utf-8", { fatal: true }).decode(bytes)`. Peras has no `new`, no object of options and no exception to throw: the two lines would be read as a whole, and mean nothing apart. It is counted on ease, by the tokens it would leave unchanged, and not built unless b1 fails K2.
- **b3, b1 with no copy when the bytes are only read.** Built only if b1 fails K3.
- **Not tried again**: `byteAt`, `charCodeAt` and a cursor, decision 0056's.

## The budget of bytes

A skeleton of b1, both modes and the interpreter, was built and weighed before this protocol: the compiler grows by 3,000 bytes (5,383,040 to 5,386,040). Budget: **4 KiB**. It was run by hand on a dozen strings, in the three builds; nothing was timed.

## The programs

Each written in TypeScript for speed first (`charCodeAt` where the text is ASCII, `TextEncoder` elsewhere), then under b0 where it can be, then under b1.

- **T1**, decision 0056's W1: the sum of each row's bytes, a CSV of about 1 MB.
- **T2**, a tokenizer: identifiers, numbers and operators of about 1 MB of Peras source, their count and a hash.
- **T3**, base64 of a text of about 1 MB, French, code and emoji mixed.
- **T4**, percent-encoding of 10⁴ short addresses, as `encodeURIComponent` writes them.
- **T5**, FNV-1a of 10⁵ short keys.

## What is measured

- **Right**: each program against TypeScript's; `toUtf8` against `TextEncoder` and `toText` against a fatal `TextDecoder` on 10⁵ byte strings drawn from a seed, valid and not: truncated, overlong, surrogates, beyond U+10FFFF; in debug, in production, managed, and by the interpreter through the differential test.
- **Ease**: the programs that can be written at all, the tokens changed from the TypeScript, the lines, the errors met.
- **Speed**: owned and managed, 21 rounds in three runs in one process, the order alternated, the A/A beside.
- **Memory**: the pages of the module after each program.
- **Bytes**: the modules, the compiler, `check-regression`.

## The criteria

1. **K1, right (blocking).** Every result equal, in every mode.
2. **K2, ease.** T1 to T5 can all be written under b1, with fewer tokens changed than under b0 where b0 can.
3. **K3, speed, owned.** On T1 and T2, at most 1.10 of TypeScript's time and at most 0.80 of b0's, by the interval's bound; on T3 to T5, at most 1.50 of TypeScript's, which has `TextEncoder` and `btoa` in the engine's own code.
4. **K4, managed.** No slower than b0's managed program where there is one; its ratio to TypeScript is reported.
5. **K5, memory.** T1's module at most three times the text, one page more allowed.
6. **K6, no regression.** Every module that uses neither identical; the compiler no slower (at most 1.05), within its budget.

**Choice.** b1 if it meets K1 to K6; b3 is built if only K3 or K5 fails; else nothing lands, and the diagnostic of `s[i]` and `charCodeAt` says what to write instead.

## What this cannot show, said now

- `toUtf8()` in a managed module makes a JavaScript array of numbers, eight bytes each at worst: it is for texts, not for files.
- A byte is not a character: `b[i] == 65` finds an `A` anywhere, since no byte of a longer character is under 128, but the letter `é` is two bytes.
- Other encodings, Latin-1 or UTF-16, are not read.

### The measure built, and the first run (2026-12-23)

`bench/utf8/` holds the TypeScript, the ports under b0 and b1 and the two conversions alone; `scripts/bench-utf8.mjs` measures them. T3 and T4 cannot be written under b0: no text has its bytes there. T2's source is three files of the repository, repeated.

At `8fce1d8`, [the first run](../../../bench/utf8/first/RESULTS.md): b1 meets K1, K2, K3, K5 and **misses K4**. Owned, it takes 0.043, 0.105 and 0.057 of b0's time on T1, T2 and T5, and 0.153 to 0.974 of TypeScript's. Managed, it takes 1.385, 1.274 and 1.372 of b0's: slower than what it replaces.

**Registered now, before it is measured: b1 again, its managed copy written otherwise.** The cause was looked for apart, on a text of a megabyte: `Array.from` over the encoder's bytes takes 38 ms, a loop that fills an array of the right length 6 ms, and reading the array 5 to 6 ms in both. The method, its meaning and every criterion are unchanged; the owned module is the same to the byte. If K4 is missed again, nothing lands.
