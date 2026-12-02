# 0056: The characters of a string

_French translation: [../../fr/decisions/0056-characters-of-a-string.md](../../fr/decisions/0056-characters-of-a-string.md)._

_Status: protocol registered on 2026-11-30, before any prototype, under decision 0054's grid; asked by the owner on 2026-11-30 so that finding F309 does not stay a dead discovery. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What the compiler does today, read before writing this (finding M020):

- **A string of an owned module is UTF-8 in the module's memory**, and its `length` counts bytes (decision 0008, point 3; `docs/en/guide/collections.md`); decision 0020 measured what decoding and encoding again would cost, 118 MiB more at 4,000,000 rows. **A string of a managed module is JavaScript's**, and counts UTF-16 units. The same source gives other indices in the two modes as soon as a text leaves ASCII, which decision 0008 accepted.
- **No character can be read where it is.** `s.charCodeAt(i)` is E0215 and `s[i]` E0221, and neither diagnostic says what to write instead (finding F309, open since 2026-11-11). It bent decision 0043's W3, which summed a row's length instead of its bytes, and decision 0052's L3, whose renderer of Markdown had to index no string at all ([the spring of Mnemosyne](../mnemosyne.md)).
- **The only walk over characters is `s.split("")`, and it differs by mode**: in an owned module it cuts at each code point (`crates/perasc-ir/src/text.rs`, `split`, a code point kept whole), in a managed one it is JavaScript's, which cuts at each UTF-16 unit, an emoji in two. And it makes a new string of each piece.
- **Each mode has one index that costs nothing, and not the same one**: in an owned module the byte, in a managed module the UTF-16 unit. Reading the other costs a walk from the start. This asymmetry is the decision's whole difficulty: an access that is constant in one mode is linear in the other.

## The options

- **s0, nothing.** The reference: the programs written with `split("")` and `slice`.
- **s1, explicit accesses with no hidden cost**: `s.byteAt(i)`, the byte `i` of the UTF-8 text, an `i32` from 0 to 255; and two walks, `for (const c of s.codePoints())` and `for (const u of s.codeUnits())`, each giving `i32`s, the same values in both modes; and the diagnostics of `s[i]` and `charCodeAt` saying which to write. `byteAt` is constant in an owned module and is not in a managed one, which says so in its documentation.
- **s2, s1 and JavaScript's `charCodeAt(i)` in both modes**, the UTF-16 unit `i`: constant in a managed module; in an owned one a walk from the start, or from the last position read in that string, so that reading in order costs a step each (**s2c**, the cursor, measured apart from **s2w**, the plain walk, finding M043).
- **s3, opaque indices**, as Swift's `String.Index`: `s.start()`, `s.end()`, `s.next(at)`, `s.codePointAt(at)`, an index of a type of its own that no integer converts to, each step constant in both modes, its meaning the same in both.

## The programs

Each written for every option, as a user would, and in TypeScript:

- **W1, decision 0043's W3 as it was meant**: the sum of each row's bytes, the rows of a CSV of 1,000,000 rows.
- **W2, a class of characters**: count the letters, digits and spaces of a text of 10 MB, French and code mixed, letters outside ASCII and emoji included.
- **W3, a tokenizer**: the identifiers, numbers and operators of 10 MB of Peras source, their count and a hash of their text.
- **W4, the inline Markdown of the spring of Mnemosyne**, rewritten with character access, against the renderer kept today; the same HTML.

Every version gives the same result in both modes, on the texts above and on 10,000 texts drawn from a seed with every plane of Unicode, before any time is taken (G8).

## What is measured, registered now

1. **The same result in both modes**: each option's W1 to W4, owned and managed, on every text; an option whose two modes differ on one text fails.
2. **Speed and CPU load**: each option against s0 and against TypeScript, in Node and in Chromium, decision 0054's C2: at least three A/A runs, rounds enough for the half-width to be at most half the distance to each threshold, 95 % intervals.
3. **How time grows**: each program at 10⁴, 10⁵ and 10⁶ characters, the exponent `k` of `t ≈ c · nᵏ` with its interval, so that a walk hidden in an access is seen as a `k` near 2.
4. **Memory and bytes**: the modules' sizes and memory at their peak, by `check-regression` and by each run; the compiler's size and time.
5. **Ease**: each program's lines, the notions it asks beyond TypeScript, the errors met while writing it, with their codes.

## The criteria, registered now

An option is kept when: its two modes give the same result on every text; on W1 to W3 its owned module takes at most 1.10 of TypeScript's time and at most 0.80 of s0's, the intervals on the right side; no program's exponent has an interval above 1.2; no module grows but those that use the option; the compiler is no slower than 1.05. Of the options kept, the one with the fewest notions to learn, unless another takes at most 0.90 of its time on W3.

## What this cannot show, said now

Four programs, chosen by the project; texts drawn by the project, though from every plane of Unicode. The cursor of s2c helps a reading in order and not one that jumps; W3 reads in order. An option that is clear to write is judged by lines and notions, counted by the project's authors.

## Record

- **2026-12-01, the floor, registered before its measure** (finding M041). `bench/chars/floor.peras` writes W1 to W3 over an `Array<u8>` holding the text's UTF-8 bytes: the layout and the work `s.byteAt(i)` would compile to in an owned module, measured by removing from Peras (finding M046). Beside it, `bench/chars/s0.peras`, today's Peras (`split("")` and a table of the printable ASCII characters, a character's value being its place in it), and `bench/chars/chars.ts`, TypeScript written for speed (`charCodeAt`) and as usually written (`for…of`, a regular expression). `node scripts/bench-chars.mjs`: every version gives the same value on each text before any time is taken; then 21 rounds alternating their order, the floor and the TypeScript each timed against itself (A/A), three runs, in Node.
  - **What it decides**: s1 and s2 cannot do better than the floor. If the floor takes more than 1.10 of the TypeScript's time written for speed, or more than 0.80 of s0's, on any of W1 to W3, its interval on the wrong side, neither is built, and the decision records the floor as their measure. s3, opaque indices, has another layout, and is not judged by it.
  - **Departures from the registered programs, said now**: texts of about 1 MB, not 10 MB nor 1,000,000 rows, as s0 makes a string a character and the floor only compares; W1's CSV is printable ASCII, so that a code unit is a byte in the TypeScript; W2's letters outside ASCII are those of a fixed list, all between U+00C0 and U+024F, which s0's table holds; W4 is not part of the floor. The floor's bytes are in the module's memory before the time is taken; s0 is given the text as a `Uint8Array`, copied into the module at each call.

- **2026-12-01, the floor measured.** At `7874b0b`, [bench/chars/floor/RESULTS.md](../../../bench/chars/floor/RESULTS.md), 21 rounds, three runs, texts of about 1 MB. The six versions give the same value on each text. The floor over the TypeScript written for speed: **W1 0.312 (0.304 to 0.315), W2 0.789 (0.776 to 0.800), W3 0.503 (0.495 to 0.510)**; over s0: 0.027, 0.096 and 0.109. s0 takes 11.4, 8.2 and 4.6 times the TypeScript's time, the TypeScript as usually written 3.4, 4.6 and 3.0. The noise: the floor and the TypeScript each against itself between 0.970 and 1.043, half-widths at most 0.028.
- **What the floor decides: s1 and s2 are built.** It is under 1.10 of the TypeScript's time and under 0.80 of s0's on W1 to W3, every interval on the right side, with a margin: an access to a byte, compiled as an `Array<u8>`'s, takes a third to four fifths of `charCodeAt`'s time, a tenth to a fortieth of today's Peras. What s1 and s2 add above it, a check of the index and the walk by code point, is what their own measure will show.

- **2026-12-02, s1 built, and what trying it on a first text found** (finding M003). s1 behind `PERAS_PROTO_CHARS=s1` (commit `6b2478f`): `s.byteAt(i)` lowered as an `Array<u8>`'s element, its index checked; `codePoints()` and `codeUnits()` arrays of `i32` from the runtime's `str_code_points` and `str_code_units`. On six strings, the owned modules give the right bytes, points and units with both allocators. The managed modules give the same points and units, but a loop written `for (let i = 0; i < s.length; i++) s.byteAt(i)` stops early outside ASCII, where `length` counts UTF-16 units: on "Éloïse 🌊 ✨" it reads 11 bytes of 17. **s1 as registered cannot meet criterion 1** on a text outside ASCII; it is measured as it is.
- **Registered now, before any measure of the options: s1b**, s1 and `s.byteLength`, the bytes of the UTF-8 in both modes (in an owned module `length` itself; in a managed one the text encoded once, kept for the last string asked), so that a loop over bytes is written `i < s.byteLength` and reads the same bytes in both modes; one notion more, which criterion 5 counts. **s2w** built: s1 and `s.charCodeAt(i)`, the UTF-16 unit `i` in both modes, JavaScript's own in a managed module and in an owned one walked to from the start by the runtime's `str_char_code_at`, an index past the last unit failing the usual check with the count of units. On five strings both, s1b and s2w, give the same bytes and units in both modes, and the same errors for −1, 5 and 99 on "🦉x".
- **s2c, the cursor, not built yet**: a position kept from one read to the next would give a wrong unit, with no error, if its string changed in place (`k += "b"`, finding M047) or if another string took its block once freed; its design is shown to the owner before it is written.

- **2026-12-02, s2c built.** s2w from the last position read: the runtime keeps one cursor, its string known by its header's address, its elements' address, its length in bytes and the count of blocks released when it was kept, and starts again from the beginning when any differs or when the index asked is below it. The releases are counted only in a runtime built for this prototype (a `;; @cursor` section of each allocator's `release`, a third build of each allocator, taken when `PERAS_PROTO_CHARS=s2c`); every other runtime has the function without its state, reading from the start, as a module built without linking imports every function of the runtime, which the tests of `perasc-driver` found when the function was in the third build alone; a first remedy that put the cursor in every runtime made 254 modules 35 bytes larger with its globals, which `check-regression` refused, and was not kept. Its cases, in `bench/chars/cursor.peras`, checked against JavaScript by `node scripts/bench-chars.mjs --check` with both allocators, the module called twice: units read forward then backward, a string grown in place between two reads, and two strings of five bytes but not of the same units made and dropped in turn. Broken on purpose (finding M024): without the count of releases, TLSF takes the released block again and the cursor reads 121 where 120 is right, which the check catches; without the length, nothing fails, as a string only grows at its end and a block taken again is known by the count. The debug allocator never takes a released block again.
- **A flaw of the bench, said before the options are measured**: W3's text is the repository's Peras source, read when the bench runs, so that it changes as files are added (the floor's W3 counted 134,766 identifiers on its text); the source is fixed at a commit before the options' run.
- **2026-12-02, s3's floor, registered before its measure** (finding M041). s3, opaque indices: an index is a byte offset no program sees, with four operations, `start()`, `end()`, `next(at)` and `codePointAt(at)`. Its floor is W1 to W3 written with these alone over an `Array<u8>` of the text's UTF-8, in two forms: `bench/chars/floor-s3.peras`, each operation a call, the lead byte read by both; `bench/chars/floor-s3-fused.peras`, as a compiler that inlines them would leave them, the lead byte read once, the ASCII path in the loop and a `decode` giving the code point and its width beyond it. W1 sums each row's code points, the same as its bytes on the ASCII CSV. `node scripts/bench-chars.mjs --s3` times both beside the byte floor, s0 and the TypeScript in the same rounds (finding M048), 21 rounds, three runs, about 1 MB, the A/A of the byte floor and of the TypeScript as before; it writes `bench/chars/floor-s3/`. `--check` checks both forms give every version's value, in the CI.
  - **What it decides**: on each of W1 to W3, s3's floor is the better of its two forms. If it takes more than 1.10 of the TypeScript's time written for speed, or more than 0.80 of s0's, on any of W1 to W3, its interval on the wrong side, s3 is not built, and the decision records this floor as its measure.
  - **Said now**: the forms were written after one round of `--check` (20 KB, cold, no line of decision 0054's grid met) showed the form with calls at 1.3 to 2.8 times the TypeScript; the fused form was written because a floor is the least cost, which the form with calls was not. W3's text is the repository's source at the commit measured, not the byte floor's of 2026-12-01; the byte floor is measured again in the same rounds, and the ratios are taken round by round.

_To come: s3, the runs, the proposal._
