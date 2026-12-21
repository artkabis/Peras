# 0067: JSON in owned modules

_French translation: [../../fr/decisions/0067-json-in-owned-modules.md](../../fr/decisions/0067-json-in-owned-modules.md)._

_Status: **landed on 2026-12-21 with j1w**, by the owner's word ("Atterris j1w avec W3 en constat ouvert"): an owned module reads and writes JSON, faster than j0 on W1, W2 and W4 in both engines; W3, many small texts, stays slower in Chromium and in Node 22, an open finding (F364) tied to idea I024. Before it: I024's floor on W3 measured on 2026-12-09: it passes in Chromium (0.745 of j0), its gain all in the string given back, not in the text read through the builtins (idea I028); the socle the owner's to order. Second round measured on 2026-12-09: L2, the scanner inlined, kept in j1w, W3 0.95 of j0 in Node and 1.11 in Chromium, where the crossing of the text is the gap (idea I024); L1 and L3 not chosen, removed; j1w still behind its option, the next step the owner's. The grid measured on 2026-12-09, j1w not an improvement on every axis (W3 1.20 to 1.26 of j0), kept by the owner behind its option, not the default; floors measured on 2026-12-09: j1h not built, j1w's floor passes and its prototype waits for the owner. Protocol registered on 2026-12-08, before any floor, prototype or measure, as the rule of the project asks. It answers what finding F120 leaves open, the first friction [decision 0046](0046-what-to-build-next-again.md) ranks, and takes up the two ways in an owned module that [decision 0038](0038-json.md) left to a later decision. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras does today, read before writing this (findings M019, M064):

- **A managed module reads and writes JSON** (decision 0038, j1): `T.fromJson(text)` gives a `Result<T, String>`, the error naming the path (`servers[0].port: …`), and `x.toJson()` writes a structure, an enumeration or an array. Its reader is `JSON.parse`, then the value checked against `T` by a reader made once per type.
- **An owned module refuses both with E0900**, at its lowering. Since `92c4fcc` (finding F120), `perasc check` and an editor report it too; before, only `perasc build` did.
- **An owned module receives a structure from JavaScript only as a parameter of an exported function**: the loader copies the object in by its shape (`Shape` in `crates/perasc-ir/src/lib.rs`: a structure's scalars, an array of structures as one buffer a field, a string as UTF-8 bytes, an enumeration, an option, a map). No import of the module gives back such a value: the copy goes one way, at a call from JavaScript.
- **Peras code cannot read a string's bytes one at a time**: its methods are `split`, `slice`, `indexOf`, `parseI32` and their kin (`docs/en/reference/methods.md`). A user cannot write a JSON reader in Peras, and neither can a floor.
- **A text that crosses is copied** (decision 0065, s3b; decision 0066 kept it): 10 MB of JSON given to an owned module are written into its memory once.

## What a user has without it (finding M053)

**j0**: the application parses the text in JavaScript (`JSON.parse`) and passes the object to an exported function of the owned module, whose loader copies it in by its shape, a wrong shape thrown as a `TypeError`. A text the module holds, made or kept inside it, cannot be read. Decision 0046's route finder, A4, could not read its network from JSON and builds it in code.

## The options

- **j0. As today**, the baseline every option is measured against.
- **j1h, through the host**: `T.fromJson(text)` in an owned module gives the text's bytes to the glue (an import), which decodes them, calls `JSON.parse`, checks the value against `T` with managed j1's reader and its path, and copies it into the module by `T`'s shape, as a parameter is copied; `x.toJson()` copies the value out by its shape and calls `JSON.stringify`. New: an import that gives back a value by its shape.
- **j1w, in WebAssembly**: a JSON reader in the module, a scanner in the runtime (`perasc-runtime/runtime/`) and a reader per type made in the IR, that fills `T`'s layout from the text's bytes and names the path of an error as managed j1 does; `x.toJson()` writes the bytes in the module. The text never goes back to JavaScript.
- **Not built, said now**: j2, a `Json` value read by `get` and `at`, measured and not chosen by decision 0038 for every program that knows its shape; a reader written in Peras by the user (no way to reach a byte, above); a JavaScript library (the rule of the project).

The programs written for an option use the same `T.fromJson(text)` and `x.toJson()` as a managed module: j1h and j1w differ in their cost, never in what a program writes or gets.

## The floors first (finding M041)

Each option is first a module or a glue written by hand, measured in the options' rounds (finding M048), its source kept in `bench/json/`:

- **j1h**: the glue of the measure does by hand what j1h's import would: the text lent as s3b lends it, read back by s3b's `$readStr`, `JSON.parse`, managed j1's reader of `T` (the `.apeiron` build's), then j0's exported function called with the object. Its cost is j0's and the text's two crossings.
- **j1w**: a reader in Rust compiled to WebAssembly (`serde_json`, its `Deserialize` derived for each type, as the compiler would make a reader per type), reading P2's records and P1's settings from the bytes and summing the field. Its layout is Rust's, not Peras's: it bounds the speed a reader in WebAssembly reaches, not what the compiler's would. Said now, so that a floor that passes is not read as j1w's figure (finding M046).

An option whose floor fails the criteria below is not built, the floor its measure. The prototype of an option kept is built in the compiler (`PERAS_PROTO_JSON_OWNED`) and measured under the same criteria before it lands.

## The programs

Those of decision 0038, written as owned modules (`bench/json/owned/`), and one taken from an application:

- **P1**, settings read from a text into a structure: a nested structure, an array of structures, an optional field, an enumeration; an invalid text answered by a message that names the field.
- **P2**, 100,000 records read from a text (`id`, `name`, `price`, `tags`), one field summed.
- **P3**, a summary written as JSON.
- **P4**, five invalid texts (malformed, a missing field, a wrong type, a number out of range for its integer, an unknown variant): what each option tells the program, and whether a wrong value can pass unseen.
- **A4**, decision 0046's route finder, its network read from a JSON text rather than built in code, the routes it finds unchanged.

## What is measured, registered now

1. **Correctness**: every program gives TypeScript's result under every option, both instances; `toJson` then `fromJson` gives the value back; P4's texts are refused under every option with the path managed j1 names; `perasc check` reports nothing that `perasc build` refuses.
2. **Speed**, from the text to the program's result, in Node then in Chromium (finding M051, G10), 24 rounds in blocks and in mirror as decisions 0065 and 0066 measure, the order alternating, two calls of warm-up a version each round, the median ratio round by round and its 95 % interval:
   - **W1**, a text of 100,000 records, about 10 MB, read and one field summed (P2);
   - **W2**, 100,000 records written as JSON;
   - **W3**, P1's settings read 100,000 times, where the cost of each crossing counts most;
   - **W4**, A4's network read, then its three routes.
     The versions: j0, j1h, j1w, managed j1 for its figure, and TypeScript (`JSON.parse`, then the fields checked by hand, as decision 0038 wrote it).
3. **CPU load**, the time a core is kept busy over the wall time, as decision 0012 measures it.
4. **Memory**, the module's at the end of each workload and its peak, against j0.
5. **Bytes**: each module, raw and gzipped, its glue; every module of the repository under each option by `scripts/check-regression.mjs`, which also gives the compile time and the compiler's size.
6. **Ease**: P1 to P4 and A4 written for j0 (its JavaScript counted) and for j1 (one program for j1h and j1w), counted as decision 0038 counts: lines, notions to learn, errors met.
7. **Noise**: j0 against itself in the same rounds, three runs, before any option is timed (finding M042); a threshold inside its margin decides nothing.

## The criteria, registered now

- **Every result is the same**, under every option, both instances, both engines.
- **Against j0, what a user has**: W1, W3 and W4 at most 1.02 of j0's time, widened by the margin; W2 at most 1.02 of j0's, which writes with `JSON.stringify` of the object the module gives back.
- **Memory**: at the end, at most 1.10 times j0's or one page of 64 KiB more (finding M037); the peak reported, and a peak above twice j0's named as a cost.
- **Bytes**: every module that reads no JSON identical to today's; a module that reads it reported, raw and gzipped.
- **The compiler** no slower than 1.05, its size reported.
- **Ease**: the program in Peras alone at most j0's lines, Peras and JavaScript counted.

## What this cannot show, said now

- j1w's floor is Rust's reader, not the compiler's: a floor that passes shows a reader in WebAssembly can, not that j1w will.
- WebKit is not installed in this container; Firefox is not run.
- The texts are made by the measure, as decision 0038's were; a real API's text is not measured.

## Record

### Departure: the floors on W1 and W3 only (2026-12-09, at the owner's word, before any floor)

The owner, 2026-12-09: five to seven hours is too much for so small a part of the language. The floors are measured on what decides between j1h and j1w, the rest kept for the prototype of the option chosen:

- **Kept**: both floors; W1 (P2's 100,000 records read, one field summed) and W3 (P1's settings read 100,000 times); j0 and the reference beside them; the A/A of j0 against itself in the same rounds; correctness, CPU load, bytes and the module's memory at the end.
- **Left to the prototype**: W2 and W4, P3, P4 and A4, Chromium, the 24 rounds in blocks and in mirror (21 rounds alternating, as decision 0038 measured), the ease counted.
- **Why j1w stays**: j1h's floor does j0's work and more (the text's crossing, its reading back, the check against `T`), so it can at best equal j0; only j1w, which fills `T`'s layout from the bytes and makes no JavaScript object, can beat what a user has. Leaving it out would miss the one option that can gain.
- **The floors as written**: j1h's glue crosses the text into the owned module as s3b does, decodes the same UTF-8 bytes with `TextDecoder` (as `$readStr` does), parses them, checks each field against `T` as the reference does by hand (managed j1's reader, made in the module's JavaScript, cannot be called alone), then calls j0's exported function with the object. j1w's floor is a crate of `serde_json` compiled for `wasm32-unknown-unknown` (`bench/json/floor-j1w/`), the text written into its memory as the glue writes a string; its result string read back the same way.
- **The criterion unchanged**: an option's floor at most 1.02 of j0's time on W1 and W3, widened by the A/A's margin.

### The floors measured (2026-12-09, at `27148ec`)

`node scripts/bench-json-owned.mjs`, three runs of 21 rounds, the order alternating, one untimed call of each version before each run; Intel Xeon at 2.30 GHz, 4 cores, Node v22.23.5; owned modules built with `--allocator tlsf`, the floor of j1w with `--release`. Every version gives the reference's answer on both workloads. Results in [bench/json/OWNED.md](../../../bench/json/OWNED.md), the raw rounds in [owned-rounds.json](../../../bench/json/owned-rounds.json).

| / j0, median [95 %], three runs         | W1, 100,000 records summed (j0: 99 ms)                           | W3, settings read 100,000 times (j0: 116 ms)                     |
| --------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| reference, JavaScript by hand           | 0.289, 0.305, 0.317                                              | 0.390, 0.384, 0.391                                              |
| j0 A/A                                  | 0.997 [0.969, 1.018]; 0.981 [0.964, 1.000]; 0.969 [0.950, 1.036] | 1.012 [0.981, 1.088]; 1.022 [0.985, 1.047]; 1.009 [0.983, 1.018] |
| bound, 1.02 widened by the A/A's margin | 1.070                                                            | 1.108                                                            |
| j1h floor                               | 1.120 [1.038, 1.222]; 1.046 [1.012, 1.074]; 1.008 [0.965, 1.063] | 1.185 [1.165, 1.217]; 1.233 [1.195, 1.279]; 1.207 [1.163, 1.237] |
| j1w floor                               | 0.352 [0.339, 0.362]; 0.345 [0.327, 0.380]; 0.315 [0.273, 0.339] | 0.700 [0.673, 0.720]; 0.719 [0.705, 0.739]; 0.720 [0.698, 0.730] |

- **j1h fails**: its floor is above the bound in every run of W3 (1.19 to 1.23), and not shown on W1 (one run above, one below). An option whose least cost already fails is not built (finding M041).
- **j1w's floor passes, by far**: about a third of j0's time on W1, seven tenths on W3, one core busy. What j0 pays is the object's copy by shape into the module: the reference, the same `JSON.parse` with no crossing, takes 0.29 to 0.39 of j0. j1w reaches the reference on W1 and stays slower than it on W3, where each of the 100,000 calls crosses a short text.
- **Bytes**: the floor of j1w is 118,522 bytes (46,686 gzipped), against 17,096 (6,744) for P2's owned module: `serde_json`'s generic code and Rust's formatting, not what a reader made by the compiler for one `T` would weigh. The prototype measures it; this floor does not bound it.
- **Memory**: the floor's one instance serves both workloads and its memory never shrinks, so its 34,752 KiB at the end is W1's 10 MB text and its records, not W3's; j0's module ends W1 at 22,272 KiB. A flaw of the floor, kept as measured: its memory per workload is the prototype's to measure, against the bound of decision 0054 (1.10 times or one page more).
- **Grid**: G1 to G8 met (protocol and departure registered before the floor, script and raw rounds committed, builds and machine named, A/A in three runs, 95 % intervals, order alternated and warm-up said, results checked); G9 and G10 not, so no public claim.

**Verdict of the floors**: j1w only goes to a prototype, a reader of `T` generated in WebAssembly by the compiler, measured on the protocol's full grid (W1 to W4, P1 to P4, Chromium, bytes, memory, ease); j1h is not built. The prototype waits for the owner's word.

### Departure: the grid as built (2026-12-09, before its runs)

At the owner's word of 2026-12-09, j1w's prototype was built, `toJson` with it, then the protocol's full grid, `node scripts/bench-json-grid.mjs` (its workloads in `scripts/json-runner.mjs`), without first making the reader faster. What it does that the protocol did not say, written before any of its runs:

- **The versions**: TypeScript, j0, j0 again (the A/A, its own build timed in the same rounds), j1w (`PERAS_PROTO_JSON_OWNED=j1w`) and managed j1; j1h is not a version, its floor having failed.
- **The rounds**: 24 in mirror, as decision 0065's `runProgram` times them (each part four rounds in a row, both orders, both instances; two calls of the same part as warm-up before each timed call), three runs, in Node then in Chromium. W3's 100,000 reads are cut in 10 blocks of 10,000; W1, W2 and W4 are timed whole at each round, one call each, the text being one.
- **A4 in a managed module**: its `: sink String` parameters are written `: String`, a managed module refusing `sink` (E0243); its routes are the same.
- **Memory**: a module's linear memory never shrinks, so its size at the end of a workload is its peak too; managed j1 has no linear memory and none is reported for it.
- **P4**: each of the five texts holds one error, and every version is asked what it tells. Two differences from managed j1 are known before the run and not reached by these texts: where a text holds several errors, j1w names the first in the text's order, managed j1 the first in the type's order; and of a text that is not JSON, j1w says "unexpected end" or "unexpected text at byte N" where V8 gives its own words.
- **The round trip**: W2's array, written by j1w's `toJson`, is read back by P2's j1w under `items` (`{"items": …}`), P2's `Records` holding the array there, and its prices summed against the sum computed.
- **`--check`** runs everything at a hundredth of the scale, one round and one run, nothing written; `--preview` gives a look in fewer rounds, told with its A/A's margin (finding M066).

### The grid measured (2026-12-09, at `a781298`)

`node scripts/bench-json-grid.mjs`, then with `--browser chromium`: three runs of 24 rounds in mirror each, Intel Xeon at 2.30 GHz, 4 cores, Node v22.23.5 and Chromium 158.0.8127.36; owned modules built with `--allocator tlsf`. Results in [bench/json/grid/RESULTS.md](../../../bench/json/grid/RESULTS.md) and [RESULTS-chromium.md](../../../bench/json/grid/RESULTS-chromium.md), the raw rounds beside them. A first run at `9fd9470` gave the same figures within a few hundredths (W3 1.223 in Node, 1.192 in Chromium); it was run again because `check-regression` then found finding F327, whose fix changed j1w's modules.

**Correctness**: every version gives TypeScript's result on W1 to W4, both instances, both engines; P3 is the same text under every version; 1,010 records written by j1w's `toJson` and read back by its `fromJson` give the sum computed. P4: j1w refuses the five texts with managed j1's path and words, but for the text that is not JSON (`the text: not JSON, unexpected end` against V8's words). j0 refuses two, and reads three as wrong values: a missing `retries` and `"three"` as 0, `3000000000` as -1294967296 (finding F326, both modes, any number crossing into an integer).

**Speed**, j1w against j0, median [95 %] of each run; the bound is 1.02 widened by the A/A's margin:

| Workload                                 | Node                                                             | bound | Chromium                                                         | bound | Verdict   |
| ---------------------------------------- | ---------------------------------------------------------------- | ----- | ---------------------------------------------------------------- | ----- | --------- |
| W1, 100,000 records read, a field summed | 0.921 [0.915, 0.942]; 0.911 [0.897, 0.919]; 0.949 [0.927, 0.974] | 1.064 | 0.646 [0.636, 0.665]; 0.670 [0.659, 0.696]; 0.687 [0.652, 0.722] | 1.094 | passes    |
| W2, 100,000 records written              | 0.597 [0.587, 0.608]; 0.604 [0.583, 0.625]; 0.588 [0.576, 0.616] | 1.055 | 0.299 [0.285, 0.319]; 0.287 [0.272, 0.301]; 0.293 [0.283, 0.308] | 1.185 | passes    |
| W3, P1's settings read 100,000 times     | 1.260 [1.252, 1.269]; 1.263 [1.250, 1.269]; 1.262 [1.252, 1.267] | 1.030 | 1.203 [1.194, 1.211]; 1.194 [1.188, 1.202]; 1.207 [1.200, 1.214] | 1.045 | **fails** |
| W4, A4's network read, then three routes | 0.991 [0.972, 1.000]; 0.977 [0.966, 0.987]; 0.975 [0.966, 0.988] | 1.044 | 0.868 [0.838, 0.891]; 0.859 [0.841, 0.882]; 0.874 [0.839, 0.888] | 1.066 | passes    |

Managed j1 is faster still on every workload (0.50 to 0.67 of j0 in Node), and TypeScript faster than all (0.20 to 0.75).

- **W3 fails in both engines.** On a text of 140 bytes the cost is not the reading: crossing the text in and the result out, then the generated reader's fixed work (the cursor, the key compared field by field, every leaf set to zero first), where j0 crosses an object V8 already holds. The profile by removal of 2026-12-09 put the fields' compare and the zeroing at about a tenth of W3 each. A look of nine rounds on another processor, before this session's machine, had given 0.695 for the same module (identical byte for byte): W3's ratio depends on the processor, which this grid, on one processor, cannot settle (G10).
- **Memory**, the module's at the end, which is its peak: W1 29,760 KiB against 22,272 (1.34), W2 39,296 against 22,912 (1.72), W4 2,240 against 1,856 (1.21), W3 the same. The criterion (1.10 or one page more) fails as written, but it does not count alike (finding M006): j0's object lives in V8's heap, which no column counts, while j1w's text and its value are in the module. Memory is therefore **not shown** either way.
- **CPU load**: j1w keeps one core busy, 0.99 to 1.02 of the wall time; j0 1.20 to 1.24 on W1 and W2, where V8 collects the object's garbage on other threads.
- **Bytes**: j1w's modules are 41 to 45 % larger raw (P1 26,118 against 19,153; P2 24,808 against 17,096; A4 36,090 against 27,257), the reader and writer of each type; gzipped, 34 to 48 %.
- **The compiler**: `node scripts/check-regression.mjs 4df1c18 PERAS_PROTO_JSON_OWNED=j1w`, every module of the benchmarks and examples identical (351 compared, none larger, none smaller), the compile time 0.987 (0.873 to 1.108), the compiler 134,208 bytes larger.
- **Ease**, lines of code (blank lines and comments left out), JavaScript counted with j0:

| Program              | j0, Peras + JavaScript | j1w, Peras alone |
| -------------------- | ---------------------: | ---------------: |
| P1, settings         |                 20 + 1 |               25 |
| P2, records summed   |                 19 + 1 |               23 |
| P3, a summary        |                 15 + 1 |               15 |
| W2, records written  |                 13 + 1 |               13 |
| A4, the route finder |                152 + 1 |              159 |

j1w needs no JavaScript but more Peras where a text is read: the `match` of `Ok` and `Err` that j0 has no use for, since j0 checks nothing (F326). One error met while writing, finding F325 (`e.copy()` where the error is moved out of a temporary). The criterion, at most j0's lines, fails on P1, P2 and A4 as written; what those lines buy is P4.

- **Grid**: G1 to G8 met (protocol and departures registered before the runs, script and raw rounds committed, builds and machine named, A/A in three runs, 95 % intervals, order mirrored and warm-up said, results checked); G9 and G10 not, so no public claim.

**Verdict of the grid**: j1w is not an improvement on every axis, so it does not land as it is: it is faster than what a user has on W1, W2 and W4 in both engines, and the only owned option that refuses P4's texts, but it is 1.20 to 1.26 times slower on W3, many small texts, its modules are 41 to 45 % larger, and its memory is not shown. Under the rule of the project, the option is removed from the compiler unless the owner chooses another round, aimed at W3's fixed cost per text, its figures kept here. The decision waits for the owner.

### The owner's word (2026-12-09)

The owner, asked whether j1w goes or gets a second round: "on garde", it is kept. j1w stays in the compiler behind `PERAS_PROTO_JSON_OWNED=j1w`, a prototype, not the default: a program that does not set the option is compiled as before, every module identical. Its 134,208 bytes are an open finding, F328. A second round aimed at W3 is idea I027, waiting for the owner's go.

### The second round, registered (2026-12-09, at the owner's word, before any of its measures)

The owner, 2026-12-09: "Lance le second tour sur W3". Idea I027. What fails is W3, many small texts: 1.26 of j0 in Node, 1.20 in Chromium, where Rust's reader, crossing the same text, was at 0.72 on this machine (bench-json-owned's look of 2026-12-09). The gap is the generated reader's fixed work per text, not the crossing.

- **First a profile by removal** (finding M013), on W3 only, in one process: j1w as it is against j1w with one step taken out at a time, the result then wrong and only timed, each removal a variant of the compiler behind a probe variable removed once the round ends. The steps, read in the code: the keys compared to each field's name in turn, one call each (`JsonKeyIs`); the empty buffer made for each string or array leaf before it is read, then released (`zero_value`); the state of failure asked by a call at each turn of a loop (`JsonFailed`); the cursor made and released for each text (`JsonOpen`); the strings decoded (`JsonStr`). The profile is a diagnosis: it chooses what is built and decides nothing.
- **Then the levers** the profile shows to weigh, each built as the compiler would make it, correct, and measured alone and together (finding M043): each against j1w as it is, on W3, by `scripts/bench-json-grid.mjs`'s rounds (24 in mirror, three runs, its A/A), Node then Chromium.
- **The version kept** then runs the whole grid again, W1 to W4, P3, P4 and the round trip, in Node and Chromium, with `check-regression`; the criteria are those registered, unchanged: W3 at most 1.02 of j0 widened by the margin, and no workload that passed now failing.
- **What this round cannot show, said now**: one processor still (G10), the earlier look on another having given 0.695 for the same module; memory stays not shown, the protocol counting j0's object nowhere.

### The second round, measured (2026-12-09)

**The profile by removal**, W3 in Node, a diagnosis: j1w at 1.29 of j0; the fixed part with nothing read 0.36, the crossing of the text alone 0.25, a skip of its 140 bytes 0.41, the reading 0.52. Node 22 does not inline calls between WebAssembly functions: with V8's inlining turned on by a flag, the same module gave 1.075. The cost was the calls the scanner makes for each byte (the byte, the state, the digit, the blanks), not the reader's plan. Three levers were built from it, each correct (the heap test runs the JSON program under every set, and failed with a mutation of each):

- **L1**, `json_field`: a key and its `:`, and which field it names, found in one call among the fields' names from the one after the last read, in place of a call of `JsonKeyIs` a field.
- **L2**, the scanner inlined by hand in the runtime: the byte, the state and the digit read in place, and the blanks skipped by a call only when the next byte is one.
- **L3**, `json_next`: after a member or an element, the comma or the close in one call.

L1 and L3 were built behind `PERAS_PROTO_JSON_LEVERS`; neither brings a type of its own (F327's test). L2 changes the runtime alone.

**The levers measured** at `0e62e22`, W3 only, three runs of 24 rounds in mirror, Node then Chromium, against `j1w before` (the compiler at `e9be25a`, before L2) and j0, [RESULTS-levers.md](../../../bench/json/grid/RESULTS-levers.md) and [RESULTS-levers-chromium.md](../../../bench/json/grid/RESULTS-levers-chromium.md). The median of the three runs:

| Version        | Node, / j0 | / before | Chromium, / j0 | / before | P1's module |
| -------------- | ---------: | -------: | -------------: | -------: | ----------: |
| j0 again (A/A) |      1.024 |          |          0.983 |          |      19,153 |
| j1w before     |       1.31 |    1.000 |           1.27 |    1.000 |      26,118 |
| j1w with L2    |      1.024 |    0.780 |          1.195 |    0.944 |      26,736 |
| L2 and L1      |      1.035 |    0.788 |          1.185 |    0.934 |      27,103 |
| L2 and L3      |      1.008 |    0.768 |          1.174 |    0.928 |      26,864 |
| L2, L1 and L3  |      1.004 |    0.765 |          1.182 |    0.937 |      27,231 |

The A/A's margin is 0.030 in both engines. **L2 is the lever**: 22 % off j1w in Node, 6 % in Chromium. L1 gains nothing and costs 367 bytes; L3 gains 1 to 2 %, under the margin, for 128 bytes. **Neither is chosen**: both left the compiler and the runtime at `b21de6d`, their code in git at `0e62e22`, and W3's module is the same byte for byte as with L2 alone. A probe that matched each key by its position gave 0.90 of j1w in Node and 0.94 in Chromium: the floor L1 aimed at exists, and `json_field`, a search among the names in the runtime, does not reach it.

**Chromium, profiled by removal** at `0e62e22`, a diagnosis: the text's crossing alone, in and out, is 0.51 of j1w there against 0.25 in Node, about 1 µs a call against 0.26 µs; the fixed part with nothing read 0.58 against 0.38; the zeroing of every leaf about 5 %, the keys about 6 %. What keeps W3 over j0 in Chromium is the crossing of the string, which is not JSON's: it is what decision 0066's s4 reads in place (idea I024). With every small cost of the reader taken out, W3 would stay near 1.06 there, an estimate from the profile, not a measure. The page was not isolated, its clock coarsened to 0.1 ms, about 2 % of a timing.

**The grid again** at `b21de6d`, j1w with L2 alone, W1 to W4, three runs of 24 rounds in mirror, Node then Chromium, [RESULTS-l2.md](../../../bench/json/grid/RESULTS-l2.md) and [RESULTS-l2-chromium.md](../../../bench/json/grid/RESULTS-l2-chromium.md):

| Workload | Node                                                             | bound | Chromium                                                         | bound | Verdict                               |
| -------- | ---------------------------------------------------------------- | ----- | ---------------------------------------------------------------- | ----- | ------------------------------------- |
| W1       | 0.698 [0.618, 0.727]; 0.731 [0.719, 0.739]; 0.730 [0.721, 0.742] | 1.048 | 0.658 [0.640, 0.666]; 0.645 [0.639, 0.651]; 0.657 [0.651, 0.666] | 1.049 | passes                                |
| W2       | 0.602 [0.589, 0.611]; 0.602 [0.583, 0.621]; 0.615 [0.599, 0.620] | 1.043 | 0.312 [0.307, 0.318]; 0.314 [0.300, 0.325]; 0.314 [0.309, 0.336] | 1.173 | passes                                |
| W3       | 0.948 [0.945, 0.955]; 0.950 [0.938, 0.955]; 0.945 [0.938, 0.949] | 1.031 | 1.110 [1.104, 1.116]; 1.118 [1.111, 1.121]; 1.118 [1.114, 1.124] | 1.033 | passes in Node, **fails in Chromium** |
| W4       | 0.916 [0.901, 0.922]; 0.909 [0.886, 0.930]; 0.907 [0.903, 0.912] | 1.055 | 0.827 [0.815, 0.847]; 0.831 [0.820, 0.841]; 0.844 [0.826, 0.852] | 1.047 | passes                                |

- Every result is the same as before: W1 to W4 give TypeScript's result, P3 the same text, P4 the same refusals, the round trip its sum.
- W1 goes from 0.91 to 0.95 to 0.70 to 0.73 in Node; W4 from 0.98 to 0.91; W3 from 1.26 to 0.95. In Chromium, W3 from 1.20 to 1.11. No workload that passed fails.
- W3 in Node is 0.95 here and 1.024 in the levers' rounds, the same module: eight versions loaded there against five here, the bias of finding M061; each verdict is read within its own run.
- **Bytes**: j1w's modules grow by L2's inlining, P2 24,808 → 25,450 (+642), P1 26,118 → 26,736 (+618), A4 36,090 → 36,677 (+587), W2 the same (it writes only); gzipped, +41 to +44.
- **The compiler**: `node scripts/check-regression.mjs 4df1c18 PERAS_PROTO_JSON_OWNED=j1w`, 351 modules compared, none larger, none smaller, j1w's ten builds new; the compile time 0.988 (0.960 to 1.059); the compiler 5,298,776 bytes, 2,560 more than at `a781298`, L2's runtime (finding F328).
- Memory, CPU load and ease are unchanged from the first grid; memory stays not shown.

**Verdict of the second round**: L2 lands in j1w, still behind its option; L1 and L3 do not. W3 passes in Node and fails in Chromium, where the gap is the crossing of the text, a cost of every owned module that takes a string, not of the reader. The criteria are not all met, so j1w is still no default. What would close the gap in Chromium is idea I024 (decision 0066's s4), which waited for a real application: W3 is one now. The next step is the owner's: I024, another processor (G10), or j1w left as it is.

### Departure: I024's floor on W3, registered (2026-12-09, at the owner's word, before it is written or timed)

The owner, 2026-12-09: "Lance le plancher de I024 sur W3". What keeps W3 over j0 in Chromium is the text's crossing (the second round's profile). Idea I024 would read a string through `wasm:js-string` up to _B_ = 64 units and copy a longer one as s3b does (decision 0066); W3's text is 140 units, beyond _B_, so under I024 as written it would still be copied. The floor that bears on W3 is therefore decision 0066's h2c, which that decision measured on short strings only: the copy made by the module, not by the glue.

- **The floor, `bench/json/owned/h2c-floor.wat`**, written by hand over j1w's own build of P1, which it imports (its memory, its compiled `describe`, the runtime's `buf_new`, `buf_reserve` and `buf_release`) beside the builtins. `describe(text)` takes the JavaScript string; the module reads each unit through `charCodeAt` into one area of j1w's memory kept between calls (s3b's area), runs j1w's `describe` on it unchanged, then makes the string given back itself, through `fromCharCodeArray` from an array of units kept between calls. A unit over 0x7F, in the text or the result, sends the call to j1w's own glue: the floor is ASCII's, as W3's text is. Its least cost: no glue around the call, no check a compiler would add.
- **Its half, `h2c-floor in`**: the same copy into the module, the result read back by j1w's glue (`TextDecoder`), so that the two crossings are told apart.
- **Not built, said now**: a reader of the JavaScript string in place, j1w's scanner rewritten on `externref` (twenty functions of the runtime); under I024 W3's text is beyond _B_, and decision 0066 measured a walk through `charCodeAt` beyond 64 units at 1.33 to 5.28 times s3b's copy on `joined`. Its least cost cannot be written without that rewrite: it is not ranked (finding M001).
- **Measured**: W3 only, by `scripts/bench-json-grid.mjs --floor --only W3` (j0, j0 again, j1w, the two floors, managed j1 and TypeScript), three runs of 24 rounds in mirror, its A/A, in Chromium, then in Node 24, which has the builtins (Node 22, the grid's, has them only behind a flag: what it does is said with the run). The floors give TypeScript's result on W3, both instances, or the run stops.
- **What it decides**: if `h2c-floor` takes W3 to at most 1.02 of j0, widened by the margin, in Chromium, the socle of I024 has a real application that it would make pass, and ordering it is the owner's; if not, what is left is said by the floor, and W3 in Chromium stays as the second round left it. Bytes: the floor's own and j1w's, both counted. It decides nothing about j1w landing: j1w's criteria are unchanged.

### I024's floor on W3, measured (2026-12-09, at `45f6ad7`)

`node scripts/bench-json-grid.mjs --floor --only W3 --browser chromium`, then the same under Node 24 (v24.22.3), three runs of 24 rounds in mirror each, Intel Xeon at 2.30 GHz; [RESULTS-floor-chromium.md](../../../bench/json/grid/RESULTS-floor-chromium.md) and [RESULTS-floor-node24.md](../../../bench/json/grid/RESULTS-floor-node24.md), the raw rounds beside them. Every version gives TypeScript's result on W3, both instances, and the floors refuse P4's texts with j1w's words; on W3's text the floor never falls back to j1w's glue (counted once by hand, 0 of 1,000 calls; an accented title takes it, once). Over j0, the median [95 %] of each run:

| Version                                                     | Chromium                                                         | Node 24                                                          | Bytes (gzip)    |
| ----------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- | --------------- |
| j0 again (A/A)                                              | 0.988 [0.981, 0.994]; 0.995 [0.987, 0.998]; 0.990 [0.984, 0.996] | 0.989 [0.982, 0.995]; 0.990 [0.985, 0.995]; 0.990 [0.984, 0.996] | 19,153 (7,553)  |
| j1w                                                         | 1.197 [1.188, 1.206]; 1.206 [1.198, 1.220]; 1.196 [1.185, 1.206] | 0.702 [0.697, 0.708]; 0.706 [0.703, 0.709]; 0.704 [0.698, 0.709] | 26,736 (10,477) |
| `h2c-floor`, copy and result in the module                  | 0.745 [0.742, 0.750]; 0.749 [0.745, 0.753]; 0.745 [0.739, 0.749] | 0.554 [0.551, 0.557]; 0.556 [0.554, 0.562]; 0.553 [0.550, 0.556] | 28,277 (11,413) |
| `h2c-floor in`, copy in the module, result read by the glue | 1.392 [1.382, 1.400]; 1.399 [1.390, 1.405]; 1.388 [1.375, 1.392] | 0.700 [0.698, 0.702]; 0.701 [0.697, 0.704]; 0.694 [0.690, 0.700] | 28,305 (11,428) |
| managed j1                                                  | 0.618 [0.612, 0.623]; 0.619 [0.613, 0.623]; 0.611 [0.605, 0.617] | 0.769 [0.763, 0.773]; 0.767 [0.760, 0.772]; 0.764 [0.758, 0.768] | 9,186 (2,356)   |

The A/A's margins are 0.019 in Chromium and 0.018 in Node 24; the bound is 1.039 and 1.038.

- **The floor passes in Chromium**, 0.745 of j0 where j1w is at 1.20, and in Node 24, 0.554 where j1w is at 0.70: as registered, the socle of I024 has a real application that it would make pass, and ordering it is the owner's.
- **But its half tells where the gain is.** With the copy made by the module and the result read by the glue, W3 is at 1.39 in Chromium, slower than j1w: reading the text through `charCodeAt` costs more there than the glue's `encodeInto`, about 0.19 of j0. The whole gain, 0.65 of j0 in Chromium and 0.15 in Node 24, is the string given back, made by `fromCharCodeArray` instead of `TextDecoder`: a result of 26 characters. Decision 0065 read the way back in Node 24 only, where `TextDecoder` was the fastest at 16 to 128 bytes, and kept it; Chromium was never read for it.
- **Node 24 is not Node 22**: j1w is at 0.70 of j0 there, 0.95 in Node 22's grid, the same module. W3 already passes in both Nodes; what fails is Chromium.
- **What this opens, before any socle**: the way back alone, a short ASCII result made without `TextDecoder` in Chromium, is a change of the glue, not of the IR. It is idea I028, its floor first; I024's socle stays the owner's to order, its floor here showing that the way in, read through the builtins, is not where W3's gain lies.
- **Bytes**: the floor adds 835 bytes of WebAssembly and 706 of glue to j1w's P1 (1,541 in all, 936 gzipped).

### Landed (2026-12-21, at the owner's word)

The owner chose to land j1w with W3 as an open finding, against the criterion it fails there ("Atterris j1w avec W3 en constat ouvert"), as F231's rule allows: a cost accepted is an open finding.

- **What lands**: `T.fromJson(text)` and `x.toJson()` in an owned module, j1w's reader and writer per type, the default; `PERAS_PROTO_JSON_OWNED` is no longer read. `u64` and enumerations with data stay E0900 there.
- **What it gains**, from the grid at `a781298` (j1w against j0, median of three runs): W1 0.91 to 0.95 in Node, 0.65 to 0.69 in Chromium; W2 0.59 to 0.60 and 0.29 to 0.30; W4 passes.
- **What it costs, said again**: W3 at 0.95 of j0 in Node 24 and 1.11 in Chromium after the second round (L2), 1.20 to 1.26 in the grid's Node 22: finding F364, its way out idea I024's socle; a module that uses JSON is 41 to 45 % larger raw, its reader and writer per type; the compiler carries j1w's 75,240 bytes (finding F328).
- **Non-regression**: `node scripts/check-regression.mjs 3a9be34`: 450 modules compared, every one identical; the ten that build now only are j1w's five programs on both allocators, refused before; the compile time 1.015 (0.825 to 1.128); the compiler 1,880 bytes smaller (5,317,320 → 5,315,440), the switch gone.
- **Tests**: the fixtures of `json_in_an_owned_module_gives_what_the_managed_module_gives` now run without the switch, in the interpreter and in WebAssembly, nothing left on the heap; the measure scripts (`bench-json-grid.mjs`, `bench-json-owned.mjs`) build j1w with the compiler as it is.
