# 0077: Structures shared or copied in a managed module

_French translation: [../../fr/decisions/0077-structures-shared-or-copied.md](../../fr/decisions/0077-structures-shared-or-copied.md)._

_Status: protocol registered on 2026-12-16, before any floor, prototype or measure, as the rule of the project asks; the floors measured the same day at `ecfbee7`: s2's and s3's pass (0.184 and 0.180 of s0's time on A1), s1's fails as expected; the three options built and measured at `27e623b`; **s2 chosen and landed**: A1 from 5.93 to 1.08 times TypeScript's time (0.184 of s0's), F357 fixed, every criterion met. Asked by the owner on 2026-12-16 ("A1 il semble qu'il coûte cher"), after decision 0046's applications were measured again at `9bb5040`: A1, the notes, 5.91 times TypeScript's time, the largest cost of the four. It answers what finding F125 leaves open, A1's copies, and finding F357, found while reading them: a managed module shares a structure where a value should not be. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

- **A1's cost is one copy.** `add` (`bench/next/notes.apeiron`) writes `let out = notes.copy(); out.push(Note(…)); return out;`, as `notes.ts` writes `[...notes, note]`. The managed module's `copy()` is written for its type (`Module::copy_of`, `crates/perasc-codegen-js/src/methods.rs`, finding F124): `notes.map(($c0) => ({ id: $c0.id, title: $c0.title, body: $c0.body, tags: $c0.tags.slice(), updated: $c0.updated }))`, a new object and a new array of tags for every note, at every note added: 2,000 notes, about two million notes made again. TypeScript copies the references.
- **A look, not a measure** (11 rounds, no A/A, finding M066): the same module with that line written `notes.slice()` took 1.05 of TypeScript's time, where the module as built took 5.80. The copy is nearly the whole gap.
- **The copy is what keeps a value a value, and it is the only one.** Reading A1 for this decision found F357: everywhere else a managed module shares a structure with the place it was read from. `let b = a.filter((x) => x.v > 0); b[0].v = 5;` changes `a[0]`; so do `a.map((x) => x)`, `a.slice(0, 1)` and `let s = a[0]; s.v = 5;`. The owned mode gives what a value gives. A1's `search` returns `notes.filter(…)`: it shares, and is right only because nothing changes a note in place.

So the question is not only how to make A1's copy cheaper; it is where a managed module may share a structure at all.

## What a user has without it (finding M053)

Today a developer gets a deep copy where they write `copy()`, paid at every call, and a silent share everywhere else, where a change made through one name is seen through another (F357). The TypeScript they translate shares everywhere, by reference, and its developer knows it.

## The meaning, the same in every option

A structure in a managed module behaves as a value, as in an owned one: changing a structure (a field, an array or map it holds) through one variable or element is never seen through another. `copy()` gives a value equal to its source and independent of it. What crosses to JavaScript does not change: a value a JavaScript caller receives or gives is shared with it as today, and a caller that changes it in place is outside what Peras promises (said below). Every option gives the results the owned mode gives on the programs below.

## The options

- **s0, today.** `copy()` makes every structure again; every other read shares. Wrong on F357's cases: it is the baseline of the measures, not an option that can land.
- **s1, copy where a structure is taken.** Every place that gives a structure another name a later change could reach, a variable bound to an element, the results of `filter`, `map`, `slice`, `sort` copies and the like, copies it as `copy()` does. No analysis; correct by construction; it pays a copy wherever a structure is taken, needed or not.
- **s2, a type never changed in place is shared; the others are copied where taken.** An analysis over the module marks each structure type some statement changes in place: a field assigned or compounded, a value or one of its fields given as `inout`, a changing method (`push`, `set`, `sort`…) called on a field reached from one. A type no statement marks cannot be told apart from its copy: `copy()` of an array of it is `slice()`, and reading it shares. A marked type is copied as in s1. A1's `Note` is never changed in place.
- **s3, copy on write.** Shared structures carry a mark of being shared; a write to one copies it first, as `Rc` already does in both modes (decision 0032, r1, `shared_unique`). Nothing is copied until something is changed, and every write pays a check.

## The estimate, before any prototype

Told after the generated code of the programs below is read, as finding M064 asks, in the record: s1 touches the managed back end where a structure is read into a name or returned by a method of arrays; s2 adds the analysis to the checked module and uses it in the same places and in `copy_of`; s3 adds a mark to the objects of structure types and a check before each write. None changes the owned mode, which every test of the owned mode checks.

## The floors first (finding M041)

Measured by removal from Peras (finding M046), each on the module the compiler builds today, edited by hand to do what the option would do and nothing else:

- **s2's floor on W1**: A1 with `copy()` of the notes written `notes.slice()` (the look above, measured again in these rounds, finding M048).
- **s1's floor on W1**: A1 with `copy()` as today and `search`'s result copied, as s1 would.
- **s3's floor on W1**: s2's floor with a check of a mark before each write to a note (A1 writes none: equal to s2's floor, said, measured to confirm).

s2's and s3's floors gate them: one whose floor fails K2 on W1 is not built, its floor recorded (finding M068). s1 is built in any case: it is K3's correct baseline and the fallback for F357, and it is expected to fail K2.

## The programs

- **W1, A1, the notes** (`bench/next/notes.apeiron` and `notes.ts`, 2,000 notes, decision 0046's input), unchanged.
- **W2, notes edited in place**: A1 with one change after the notes are made, written in both languages, `notes2.apeiron` and `notes2.ts` in `bench/share/`: the newest note's copy is renamed in place (`edited[0].title = …`), then both arrays are read. `Note` is now changed in place: s2 copies it where taken, as s1 does, and the result shows that the original is untouched.
- **W3, F357's cases**: `probe` with `filter`, `map`, `slice` and `let s = a[0]`, the owned mode's results the expected ones, as a test of the compiler that fails today.

## What is measured, registered now

By a committed script, `scripts/bench-share.mjs`, at a named commit, writing `bench/share/results.json` (the commit, the machine, Node's and Rust's versions, every round's raw time) and `RESULTS.md` beside it (decision 0054, C1). For W1 and W2: the TypeScript, each option's module and the TypeScript again as a second module (the A/A control, finding M042), in one process, the order alternated round by round and the first round of each said as warm-up; 21 rounds, three runs; the median of the ratios to the TypeScript, and its 95 % interval by bootstrap over the rounds. Memory: the JavaScript heap retained after `run`, measured after a forced collection (`--expose-gc`), in bytes. Bytes shipped: each module's size. Ease: the lines of each program, the same in every option, and any error met. The compiler: `node scripts/check-regression.mjs` with each option.

## The criteria, registered now

1. **K1, right (blocking).** W3 gives the owned mode's results in the managed mode; W2's original notes are unchanged; every test of both modes passes, and the copy then a change in place of the copy is never seen in the original.
2. **K2, faster on W1.** The option's W1 time at most 0.50 of s0's, the upper bound of its interval under 0.55.
3. **K3, no slower where a type is changed.** On W2, the option's time at most 1.02 of s1's, upper bound; s1 is the correct baseline. W2 against s0 is reported: a cost of F357's fix there is not a regression of a right program.
4. **K4, memory.** On W1 and W2, the heap retained at most 1.10 times s1's or one 64 KiB page more (finding M037).
5. **K5, bytes and the compiler.** Every module of `check-regression` identical but those that take a structure; the compiler no slower (median ratio at most 1.05); its growth reported, an open finding if accepted (F231's rule).
6. **K6, ease.** No program that builds today needs a change; no new error.

The option chosen meets K1 to K6 with the least W1 time; s2 before s3 on a tie, as it adds nothing at run time. If none meets them, s1 lands alone for F357, its cost recorded as an open finding, and A1's copy stays open.

## What this cannot show, said now

- A value given to JavaScript is shared with it, as today: a caller that changes a returned note in place changes the module's array. The `.d.ts` does not say `readonly`; whether it should is left open, not measured here.
- One application, one engine (V8, Node 24) for the time; G10 (another engine) is needed before any public claim.
- s2's analysis is module-wide: a type changed in one function is copied in every other. A finer analysis, per place, is not measured here.

## Record

### The floors, measured (2026-12-16)

At `ecfbee7`, `node scripts/bench-share.mjs --floors`, 21 rounds in three runs, in Node 24 on the Xeon of the session; the rounds in `bench/share/floors.json`, the table in [FLOORS.md](../../../bench/share/FLOORS.md). Each version gives the TypeScript's result, twice.

| W1, A1, 2,000 notes | Median of the ratios to the TypeScript, 95 % interval | Against s0 |
| ------------------- | ----------------------------------------------------- | ---------: |
| TypeScript again    | 0.987 (0.965 to 1.019)                                |            |
| s0                  | 5.582 (5.435 to 5.862)                                |       1.00 |
| s1's floor          | 5.738 (5.515 to 5.970)                                |       1.03 |
| s2's floor          | 1.025 (0.998 to 1.065)                                |      0.184 |
| s3's floor          | 1.002 (0.972 to 1.074)                                |      0.180 |

- **s2's and s3's floors pass K2** with room: at most 0.196 of s0's time at the bounds (1.065 over 5.435), where K2 asks 0.50 and an upper bound under 0.55. Both are built.
- **s1's floor fails K2**, as registered: it pays today's copy and one more. It is built in any case, K3's baseline and F357's fallback.
- **A departure, said before any option is timed: K4's probe reads nothing.** The heap retained after `run`, after a forced collection, came out between −96,656 and +2,584 bytes: `run` gives back a string, and what it keeps is within the collector's own noise, larger than K4's bound of a 64 KiB page. K4 is read on the options with the same probe and said undetermined unless an option retains more than that noise; it decides nothing between them here (finding M001).

### The options, measured (2026-12-16)

At `27e623b`, `node scripts/bench-share.mjs`, 21 rounds in three runs, in Node 24 on the Xeon of the session, each Peras version built for production; the rounds in `bench/share/results.json`, the tables in `bench/share/RESULTS.md`. Every version gave TypeScript's result, twice, before it was timed. Ratios to TypeScript, the median and its 95 % interval over all rounds; between options, the ratio taken round by round.

| W1, A1, 2,000 notes | Ratio to TypeScript    | Ratio to s0            |
| ------------------- | ---------------------- | ---------------------- |
| A/A                 | 1.032 (1.018 to 1.052) |                        |
| s0                  | 5.926 (5.751 to 6.063) | 1                      |
| s1                  | 5.818 (5.662 to 6.056) |                        |
| s2                  | 1.077 (1.053 to 1.129) | 0.184 (0.175 to 0.193) |
| s3                  | 2.876 (2.696 to 3.089) | 0.485 (0.448 to 0.542) |

| W2, notes changed in a copy | Ratio to TypeScript    | Ratio to s1            |
| --------------------------- | ---------------------- | ---------------------- |
| A/A                         | 0.980 (0.942 to 1.002) |                        |
| s0                          | 5.334 (4.561 to 5.731) |                        |
| s1                          | 5.207 (4.377 to 5.586) | 1                      |
| s2                          | 5.256 (4.484 to 5.612) | 0.985 (0.945 to 1.017) |
| s3                          | 2.397 (1.999 to 2.618) | 0.464 (0.416 to 0.485) |

W2's first run is slower for TypeScript than its two others (the A/A at 0.548, then 0.998 and 1.031), so every ratio to TypeScript of that run is lower; the ratios between options, taken round by round, do not depend on it, and are the ones the criteria read.

- **K1, right.** W3 (`bench/share/probe.apeiron`, F357's cases, then a write through `&`, a method of `inout self`, a copy and the original after a part was taken) gives the owned mode's results under s1, s2 and s3, `1 5 6 7 8 a 1 b 2 / 3 1 2 102 7 12 4 5 2 1 5`; s0 gives `8 8 8 8 8 b 2 b 2 / 3 3 112 112 7 112 4 5 2 1 5`. Every test of both modes passes with s2.
- **K2, faster on W1.** s2 at 0.184 of s0's time, upper bound 0.193; s3 at 0.485, upper bound 0.542, under 0.55 by little; s1 fails, as its floor said.
- **K3, no slower where a type is changed.** s2 at 0.985 of s1's time on W2, upper bound 1.017, inside 1.02; s3 at 0.464. Against s0, s2 is at 0.981 (0.940 to 1.010): F357's fix costs W2 nothing measurable.
- **K4, memory.** Undetermined, as said before the options were timed: the heap retained reads between −21,504 and +4,816 bytes, the collector's noise; no option retains more than it.
- **K5, bytes and the compiler.** `node scripts/check-regression.mjs 9bb5040 PERAS_PROTO_SHARE=s2`: 430 modules compared, A1's `notes.js` smaller (19,752 to 19,649 bytes), two larger, both programs that take a changed structure, W2's `notes2.js` (+325, its copies) and W3's `probe.js` (+229, F357's fix); every other identical; the compiler's time 1.002 (0.868 to 1.161). s3 fails K5 as built: its helpers went into every managed module (+582 bytes each); built to be carried only where used, it would still lose on W1. The compiler with the three options, +20,040 bytes; with s2 alone, as landed, `node scripts/check-regression.mjs 9bb5040`: the same three modules, every other identical, the compiler's time 0.979 (0.930 to 1.178), its size +12,648 bytes, open finding F358.
- **K6, ease.** No program changes; no new error; the two options are invisible to the writer.

### Verdict

**s2 lands.** It meets K1 to K6 with the least W1 time: A1, the notes, from 5.93 to 1.08 times TypeScript's time, where the floor promised 1.03. s1 was F357's fallback and is not needed; s3 is slower on W1 (2.7 times s2's time: a copy of the array and a mark of each note at each `add`, where s2 makes a `slice()`), and faster on W2 (0.467 of s2's): where a type is changed, copying only at a write beats copying at each take. That gain is idea I056, a later step: s3's copy on write for the types s2 copies, measured on its own protocol. s1 and s3 are removed from the compiler, their figures here and their code at `27e623b`; `PERAS_PROTO_SHARE` is no longer read.

What lands (`crates/perasc-codegen-js/src/share.rs`): the analysis of the structure types each statement of a module changes in place, and the copies where a value of such a type is taken from a place; `copy()` of a type never changed shares it, of an array of it is a `slice()`. Two tests that failed before: `a_structure_taken_from_an_array_is_its_own` (F357) and `a_structure_never_changed_is_shared`. A managed module imports no other today (decision 0059): the day one does, a type changed in an importer must count in the module that shares it, and this analysis must cover both.
