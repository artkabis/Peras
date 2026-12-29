# The research behind Peras

_French translation: [../fr/research.md](../fr/research.md)._

Peras's design choices rest on published, peer-reviewed work. This page lists that work: for each choice, the paper, what it shows, what it does not show, and where Peras applies it. It also lists the research that argues against parts of the project, because that research sets its limits as much as the rest sets its design.

## How to read this page

- **A paper supports a choice; it does not prove that Peras is right.** Each paper studied its own subject: Rust, JavaScript, an allocator for real-time systems. What Peras claims about itself rests on its own tests and benchmarks, linked from each entry.
- **Each reference was checked** against the publisher's record or the authors' page: authors, title, venue, year, DOI where there is one. Every result quoted here comes from the paper's abstract or its published summary. No figure is given that was not read there.
- **Research against the project is listed too**, in [adoption and its risks](#adoption-and-its-risks).

## Memory safety without a garbage collector

**Ownership can be made sound.** Jung, Jourdan, Krebbers and Dreyer, _RustBelt: Securing the Foundations of the Rust Programming Language_, POPL 2018 ([DOI 10.1145/3158154](https://doi.org/10.1145/3158154)).

- **Shows**: the first formal, machine-checked proof of safety for a realistic subset of Rust, and the conditions a library using `unsafe` must meet to remain safe.
- **Does not show**: anything about Peras's checker. Peras follows mutable value semantics, not Rust's references, and has no formal proof yet. Its checks are tested by UI tests, a verifier of the IR that checks every release, the debug allocator and a fuzz target.
- **In Peras**: `inout`, `sink` and the ownership checks ([memory](guide/memory.md), [architecture](architecture.md)).

**Values without references can compile to efficient code.** Racordon, Shabalin, Zheng, Abrahams and Saeta, _Implementation Strategies for Mutable Value Semantics_, Journal of Object Technology 21(2), 2022.

- **Shows**: strategies to compile mutable value semantics, studied on a core of Swift, into efficient native code: fixed-size values on the stack, where ordinary optimizations apply, and copy-on-write for containers.
- **Does not show**: the speed of Peras, which is measured instead ([benchmarks](../../bench/README.md)).
- **In Peras**: the reason why no lifetime is written ([spec](spec.md)).

## Static checks catch bugs

Gao, Bird and Barr, _To Type or Not to Type: Quantifying Detectable Bugs in JavaScript_, ICSE 2017 ([DOI 10.1109/ICSE.2017.75](https://doi.org/10.1109/ICSE.2017.75)).

- **Shows**: on public bugs of JavaScript projects, TypeScript 2.0 and Flow would each have reported about 15 % before they shipped, between 11.5 % and 18.5 % at 95 % confidence.
- **Does not show**: that stricter rules, such as Peras's, pay back their cost in learning. No study measures that for Peras.
- **In Peras**: no implicit conversion, no `any`, exhaustive `match`, checked in both modes.

## WebAssembly as a target

**Why WebAssembly.** Haas, Rossberg, Schuff, Titzer, Holman, Gohman, Wagner, Zakai and Bastien, _Bringing the Web up to Speed with WebAssembly_, PLDI 2017 ([DOI 10.1145/3062341.3062363](https://doi.org/10.1145/3062341.3062363)).

- **Shows**: the motivation, design and formal semantics of WebAssembly, and early experience with its implementations. JavaScript is described as an inconsistent compilation target.
- **In Peras**: owned modules compile to WebAssembly ([decision 0001](decisions/0001-webassembly-backend.md)).

**WebAssembly is not always faster.** Jangda, Powers, Berger and Guha, _Not So Fast: Analyzing the Performance of WebAssembly vs. Native Code_, USENIX ATC 2019.

- **Shows**: on the SPEC CPU programs, WebAssembly ran 45 % (Firefox) to 55 % (Chrome) slower than native code on average. Earlier results near parity came from small scientific kernels.
- **In Peras**: speed is measured, never assumed. A function moves from `.apeiron` to `.peras` after a measure. `scripts/bench-managed.mjs` shows why: an owned module is 1.7 to 1.9 times faster than hand-written JavaScript on counting words, and 6 times slower on a loop whose JavaScript arrays it must copy in and out ([managed modules benchmark](../../bench/README.md#managed-modules-benchmanaged)).

## The allocator

Masmano, Ripoll, Crespo and Real, _TLSF: A New Dynamic Memory Allocator for Real-Time Systems_, ECRTS 2004 ([DOI 10.1109/EMRTS.2004.1311009](https://doi.org/10.1109/EMRTS.2004.1311009)).

- **Shows**: Two-Level Segregated Fit allocates and releases in constant time, bounded for real-time systems.
- **In Peras**: production modules use TLSF ([decision 0002](decisions/0002-tlsf-allocator.md)).

## Hash tables

**Keys chosen to collide.** Crosby and Wallach, _Denial of Service via Algorithmic Complexity Attacks_, USENIX Security 2003.

- **Shows**: a new class of low-bandwidth denial of service, by inputs that make the data structures of common programs fall into their worst case.

**A keyed hash for short inputs.** Aumasson and Bernstein, _SipHash: a Fast Short-Input PRF_, INDOCRYPT 2012 (LNCS 7668, pp. 489–508).

- **Shows**: a family of pseudorandom functions fast on short inputs, designed for hash tables protected against hash flooding.
- **In Peras**: maps and sets hash with SipHash-1-3 under a key drawn for each instance ([decision 0005](decisions/0005-maps-and-sets.md)).

**Metadata beside the slots.** Kulukundis, _Designing a Fast, Efficient, Cache-friendly Hash Table, Step by Step_, CppCon 2017 (Abseil's Swiss tables).

- **Shows**: a hash table that keeps a few bits of each hash next to its slots, so that most probes are decided without reading the entries, with SIMD over groups of slots.
- **In Peras**: tried for maps with keys of 32 bits, the key kept in the index; 4 to 11 % faster on the dashboard at 4,000,000 rows, below the criterion registered, and taken back ([decision 0018](decisions/0018-large-maps.md)).

## Reading data fast

**Decimal text to the nearest float.** Clinger, _How to Read Floating Point Numbers Accurately_, PLDI 1990 (pp. 92–101).

- **Shows**: an algorithm that always finds the best binary approximation of a decimal number, a problem no arithmetic of fixed precision solves alone.
- **In Peras**: `parseF64` computes the common case exactly in WebAssembly by its fast path, and asks the host's `Number` beyond it ([methods](reference/methods.md)).

**Numbers parsed at a gigabyte per second.** Lemire, _Number Parsing at a Gigabyte per Second_, Software: Practice and Experience 51(8), 2021, pp. 1700–1727 ([DOI 10.1002/spe.2984](https://doi.org/10.1002/spe.2984)).

- **Shows**: decimal text read into the nearest float at about a gigabyte per second on 64-bit processors, by optimizing the common case of at most 19 digits, without losing accuracy.
- **In Peras**: the way to read every `parseF64` in WebAssembly, without asking the host ([decision 0016](decisions/0016-faster-from-the-literature.md)).

**Structure found many bytes at a time.** Langdale and Lemire, _Parsing Gigabytes of JSON per Second_, The VLDB Journal 28(6), 2019 ([DOI 10.1007/s00778-019-00578-5](https://doi.org/10.1007/s00778-019-00578-5)).

- **Shows**: a validating JSON parser that processes gigabytes per second on one core, with a quarter or fewer of the instructions of a reference parser, by making extensive use of SIMD instructions.
- **In Peras**: the way to search for a separator 16 bytes at a time in `split` ([decision 0016](decisions/0016-faster-from-the-literature.md)).

**UTF-8 validated fast.** Keiser and Lemire, _Validating UTF-8 in less than one instruction per byte_, Software: Practice and Experience 51(5), 2021 ([DOI 10.1002/spe.2940](https://doi.org/10.1002/spe.2940)). The rule itself: the Unicode Standard, chapter 3, table 3-7, _Well-Formed UTF-8 Byte Sequences_.

- **Shows**: UTF-8 validated with SIMD at less than one instruction per byte, the common case of ASCII the fastest.
- **In Peras**: bytes given where a `String` is expected are checked by table 3-7, sixteen ASCII bytes at a time ([decision 0020](decisions/0020-text-as-bytes.md)).

## Removing work the program did not ask for

**No intermediate list.** Coutts, Leshchinskiy and Stewart, _Stream Fusion: From Lists to Streams to Nothing at All_, ICFP 2007 (pp. 315–326).

- **Shows**: an automatic deforestation, by equational transformations, that fuses a wider range of functions than earlier short-cut fusion, left folds and nested lists included.
- **In Peras**: `for (const part of text.split(sep))` walks the parts without the array (finding F206); the characters of `split("")` are next ([decision 0016](decisions/0016-faster-from-the-literature.md)).

**A computation done twice, done once.** Morel and Renvoise, _Global Optimization by Suppression of Partial Redundancies_, Communications of the ACM 22(2), 1979.

- **Shows**: redundancy elimination and loop-invariant code motion treated as one problem, the suppression of computations partially redundant, by data-flow analysis.
- **In Peras**: one lookup for `has` or `get` followed by `get` or `set` of the same key (finding F210, [decision 0016](decisions/0016-faster-from-the-literature.md)); a `set` given the entry the lookup found ([decision 0017](decisions/0017-aggregating-without-copies.md)).

**Objects that do not escape.** Choi, Gupta, Serrano, Sreedhar and Midkiff, _Escape Analysis for Java_, OOPSLA 1999.

- **Shows**: a data-flow analysis, on a connection graph, that finds the objects that do not outlive the method making them, so that they can be allocated on its stack.
- **In Peras**: an array of views that does not leave a loop's body, and an `Option` returned and unwrapped at once, need no block of the heap each time (findings F208, F209).

**Regions.** Tofte and Talpin, _Region-Based Memory Management_, Information and Computation 132(2), 1997, pp. 109–176.

- **Shows**: memory allocated and freed in regions, the points of allocation and release inferred by a type and effect analysis, with no garbage collector.

**Reuse.** Reinking, Xie, de Moura and Leijen, _Perceus: Garbage Free Reference Counting with Reuse_, PLDI 2021.

- **Shows**: precise reference counting that keeps only live data, proved sound and garbage free, whose reuse analysis turns functional code into updates in place.
- **Does not show**: anything about Peras's ownership, which counts no references; the reuse of a block freed just before an allocation of its size applies to it all the same.
- **In Peras**: a loop's array reused from one iteration to the next (finding F208).

**Reuse within a frame.** Lorenzen and Leijen, _Reference Counting with Frame Limited Reuse_, ICFP 2022.

- **Shows**: a value taken apart and rebuilt as an update of the same memory, the reuse limited to what a function's frame can prove.
- **In Peras**: `let p = m.get(k).unwrapOr(…)`, changes, then `m.set(k, p)`: the entry read where it is and updated with one lookup (finding F216, [decision 0017](decisions/0017-aggregating-without-copies.md)).

**Deforestation.** Wadler, _Deforestation: Transforming Programs to Eliminate Trees_, Theoretical Computer Science 73(2), 1990, pp. 231–248.

- **Shows**: a transformation that removes the intermediate structures a program builds only to consume them.
- **In Peras**: a template's integers written into its string with no string of their own ([decision 0017](decisions/0017-aggregating-without-copies.md)); a key built only to be looked up is not built yet.

## Floats as text

Adams, _Ryū: Fast Float-to-String Conversion_, PLDI 2018 ([DOI 10.1145/3192366.3192369](https://doi.org/10.1145/3192366.3192369)).

- **Shows**: an algorithm, with a proof of correctness, that writes the shortest decimal text from which the same float is read back.
- **In Peras**: `toString()` on floats writes that same shortest text, today by asking JavaScript's `String()`. Ryū is the planned way to write it in WebAssembly if a program needs it faster ([changelog](../../CHANGELOG.md)).

## Diagnostics

Becker, Denny, Pettit, Bouchard, Bouvier, Harrington, Kamil, Karkare, McDonald, Osera, Pearce and Prather, _Compiler Error Messages Considered Unhelpful: The Landscape of Text-Based Programming Error Message Research_, ITiCSE Working Group Reports 2019 ([DOI 10.1145/3344429.3372508](https://doi.org/10.1145/3344429.3372508)).

- **Shows**: a review of more than 300 works on programming error messages, from 1965 on. Its title gives its finding.
- **In Peras**: every diagnostic gives its cause and its fix, in English and in French. Every code has a page whose example and fix are checked by the tests ([error codes](errors/index.md)).

## What the project has not measured yet

Work found by a review of the state of the art on 2026-11-25, asked by the owner: each bears on a choice Peras made or is about to make, and none has been measured in Peras yet. Each is a hypothesis for a decision, measured as the project's rules ask (its floor first, finding M041), never a gain assumed (finding M001).

### Allocators since TLSF

**Free lists sharded.** Leijen, Zorn and de Moura, _Mimalloc: Free List Sharding in Action_, APLAS 2019, LNCS 11893 ([DOI 10.1007/978-3-030-34175-6_13](https://doi.org/10.1007/978-3-030-34175-6_13)).

- **Shows**: an allocator that keeps several free lists for each page, one to allocate from, one for the blocks freed by the same thread and one for those freed by others, for locality and a short path to allocate; it performed better than the leading allocators it was compared with.
- **Does not show**: anything bounded in time, which is why [decision 0002](decisions/0002-tlsf-allocator.md) chose TLSF; nor anything in WebAssembly. A practitioner's measure in WebAssembly, outside peer review, found it about twice as fast as dlmalloc on a program that allocates much ([web.dev, 2025](https://web.dev/articles/scaling-multithreaded-webassembly-applications)).
- **In Peras**: not measured. TLSF has never been measured against a later allocator in Peras's modules.

**Blocks freed by another thread.** Liétar, Butler, Clebsch, Drossopoulou, Franco, Parkinson, Shamis, Wintersteiger and Chisnall, _snmalloc: A Message Passing Allocator_, ISMM 2019, pp. 122–135 ([DOI 10.1145/3315573.3329980](https://doi.org/10.1145/3315573.3329980)).

- **Shows**: an allocator that returns the blocks freed by another thread to the one that allocated them, in batches and without a lock; on workloads where one thread allocates and another frees, it performed better than the allocators it was compared with.
- **In Peras**: not measured. A `parallel for` allocates nothing in a turn today ([decision 0031](decisions/0031-useful-parallel-loops.md)); this is the work to read before it does.

**Fragmentation removed.** Powers, Tench, Berger and McGregor, _Mesh: Compacting Memory Management for C/C++ Applications_, PLDI 2019 ([DOI 10.1145/3314221.3314582](https://doi.org/10.1145/3314221.3314582)).

- **Shows**: an allocator that merges pages whose live blocks do not overlap, with randomized algorithms and the operating system's virtual memory, removing fragmentation in unmodified programs; Firefox's memory fell by 16 % and Redis's by 39 %, at about the speed of the leading allocators.
- **Does not show**: anything WebAssembly can do today: a module has no virtual memory to remap, and its memory never shrinks ([spec](spec.md)).
- **In Peras**: not measured. The memory a long-running page keeps after its peak, and the proposal below that would let a module give it back, matter most for the study of memory streamed by proximity.

### Measuring without fooling ourselves

**Bias from the setup.** Mytkowicz, Diwan, Hauswirth and Sweeney, _Producing Wrong Data Without Doing Anything Obviously Wrong!_, ASPLOS 2009, pp. 265–276 ([DOI 10.1145/1508244.1508275](https://doi.org/10.1145/1508244.1508275)).

- **Shows**: a change to the setup that looks harmless, such as the size of the environment or the order in which a program is linked, can lead to wrong conclusions; the bias was found across architectures and compilers, and none of 133 papers surveyed addressed it. The authors propose randomizing the setup, and a causal analysis to detect the bias.
- **In Peras**: the A/A control (finding M042) measures noise, not bias; a protocol that randomizes its setup, the order of the modules loaded, their addresses, would measure it too.

**Repetitions that are enough.** Kalibera and Jones, _Rigorous Benchmarking in Reasonable Time_, ISMM 2013, pp. 63–74 ([DOI 10.1145/2464157.2464160](https://doi.org/10.1145/2464157.2464160)).

- **Shows**: how many repetitions, at which level, a rigorous statistical summary needs, and that it can be had in reasonable time, on DaCapo and SPEC CPU on three platforms.
- **In Peras**: decision 0015 repeats at two levels, browser processes and rounds, with a hierarchical bootstrap; other protocols take 21 rounds in one process. How many each needs is not measured.

**Layout randomized.** Curtsinger and Berger, _Stabilizer: Statistically Sound Performance Evaluation_, ASPLOS 2013 ([DOI 10.1145/2451116.2451141](https://doi.org/10.1145/2451116.2451141)).

- **Shows**: a compiler and runtime that randomize the layout of code, stack and heap while a program runs, so that a difference in speed can be told apart from an effect of layout.
- **In Peras**: not done; a change of the compiler that moves functions in a module can change its speed for reasons of layout alone.

### Data laid out for the cache

**Hot and cold fields apart.** Chilimbi, Davidson and Larus, _Cache-Conscious Structure Definition_, PLDI 1999 ([DOI 10.1145/301618.301635](https://doi.org/10.1145/301618.301635)).

- **Shows**: splitting a structure larger than a cache block into the fields used often and the others, and reordering fields; in five Java programs, splitting lowered cache misses by 10 to 27 % and raised speed by 6 to 18 %.
- **In Peras**: an array of structures is already a column per field; the pools of [decision 0044](decisions/0044-pools.md) cost most by their layout, a handle of two numbers and two columns more. Grouping the columns a loop reads together is the next question of layout.

### Changing an element in place

**Projections.** The Hylo language, _subscripts_ ([language tour](https://docs.hylo-lang.org/language-tour/subscripts)); not a paper, a language built on mutable value semantics, whose compilation the paper cited [above](#memory-safety-without-a-garbage-collector) studies.

- **Shows**: a subscript that projects a value for the time of an access, read or written in place, rather than returning a copy; mutable value semantics without references.
- **In Peras**: an element is a value ([guide](guide/collections.md#an-element-is-a-value)); `const p = ps[i]` is a copy, and decision 0046 measured what that costs a developer from TypeScript (finding F122). A projection, `inout p = &ps[i]` or the like, is the option to measure.

### The optimizer

**E-graphs.** Willsey, Nandi, Wang, Flatt, Tatlock and Panchekha, _egg: Fast and Extensible Equality Saturation_, POPL 2021 ([DOI 10.1145/3434304](https://doi.org/10.1145/3434304)).

- **Shows**: equality saturation made fast by rebuilding, which restores the e-graph's invariants only between phases, with a library and its uses in several domains.
- **In Peras**: the optimizer applies its passes in a fixed order ([decision 0016](decisions/0016-faster-from-the-literature.md), [decision 0036](decisions/0036-inlining-and-invariants.md)); an order found by saturation is not measured.

### Proposals of WebAssembly

Not papers: proposals of the WebAssembly Community Group, whose state in browsers is read from their records and changes; checked on 2026-11-25.

- **JavaScript string builtins**: a module calls JavaScript's own string operations and holds its strings, without copying text across the boundary. Shipped in Chrome 130 (October 2024), Firefox 134 (January 2025, read on 2026-12-15) and Safari 26.2 ([web features](https://web-platform-dx.github.io/web-features-explorer/features/wasm-string-builtins), [MDN](https://developer.mozilla.org/en-US/docs/WebAssembly/JavaScript_builtins)). In Peras: [decision 0004](decisions/0004-strings-without-allocation.md) found the text crossing into a module more than half of what remained of its cost; [decision 0066](decisions/0066-strings-read-in-place.md) measured strings read in place by these builtins, and kept the copy of decision 0065 (s3b).
- **Memory control**, `memory.discard`: a module gives pages of its memory back without shrinking it. In Firefox since version 112, not in the standard in March 2026 ([Mozilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1804310), [proposals](https://github.com/WebAssembly/proposals)). In Peras: memory never shrinks ([spec](spec.md)); the study of memory streamed by proximity depends on it.
- **Relaxed SIMD**: instructions whose result the engine may take from the processor's fastest instruction, a multiply and add fused or not (`relaxed_madd`), a lane select (`relaxed_laneselect`), a truncation whose NaN and overflow are left to the machine. In Chrome and Edge, in Firefox since version 145 or 146 by its records, not in Safari, iOS included, on 2026-11-25 ([caniuse](https://caniuse.com/wf-wasm-simd-relaxed), [Chrome's intent](https://groups.google.com/a/chromium.org/g/blink-dev/c/HzLlEGLSx7E), [Mozilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1706922)). In Peras: a result that changes with the processor is not TypeScript's, which every benchmark checks bit for bit (finding F127); a fused multiply and add only where a program asks for it, a truncation only where its value is proven in range; a lane select over a comparison's mask gives what `bitselect` gives, the one used freely, and [decision 0048](decisions/0048-choices-and-small-structures.md) found a select gaining nothing on P2. Without Safari, two modules shipped and the loader choosing; an option of the decision on vectorization, not measured.

### Read on 2026-12-15, for what remains

Asked by the owner on 2026-12-15 (idea I039): recent work that could make what remains (the gaps of `node scripts/gaps.mjs`, phases 3 and 6) faster, lighter or easier to write. None is measured in Peras; each is a hypothesis for a decision.

**Dates in a few multiplications.** Neri and Schneider, _Euclidean Affine Functions and their Application to Calendar Algorithms_, Software: Practice and Experience 53(4), 2023, pp. 937–970 ([arXiv 2102.06959](https://arxiv.org/abs/2102.06959)).

- **Shows**: conversions between a day count and a Gregorian date by functions `(a·n + b) / d`, with no table and no loop; speedups of a factor of two or more are common, and the algorithms are in GCC, the Linux kernel and .NET.
- **Does not show**: anything about time zones, which need data, not arithmetic.
- **In Peras**: dates are phase 3's, after `Duration` and `Instant` ([decision 0039](decisions/0039-durations-and-instants.md)); the way to compute them in WebAssembly without asking JavaScript's `Date`. Not measured.

**Sorts of the Rust standard library since 2024.** Bergdoll and Peters, driftsort and ipnsort ([design and benchmarks](https://github.com/Voultapher/sort-research-rs/blob/main/writeup/ipnsort_introduction/text.md), [rust-lang/rust#124032](https://github.com/rust-lang/rust/pull/124032)).

- **Shows**: a stable and an unstable comparison sort sharing their code, with an insertion sort for up to 20 elements and a branchless partition, measured against the previous sorts in their design documents.
- **Does not show**: a peer-reviewed result; the figures are the authors'.
- **In Peras**: numbers are sorted by an LSD radix sort, with an insertion sort for a few keys (`perasc-runtime/runtime/buffers.wat`), which no comparison sort beats on large arrays of numbers; the work bears on `sortBy` by strings alone. Not measured.

**Open addressing without moving what is stored.** Farach-Colton, Krapivin and Kuszmaul, _Optimal Bounds for Open Addressing Without Reordering_, 2025 ([arXiv 2501.02305](https://arxiv.org/abs/2501.02305)).

- **Shows**: open-addressing tables that never move an element once stored and still reach a small expected number of probes, which disproves the conjecture of Yao's _Uniform Hashing is Optimal_ (1985).
- **Does not show**: a constant factor or a measure on a processor; it is a bound, not a table to adopt.
- **In Peras**: the maps of [decision 0005](decisions/0005-maps-and-sets.md) and [decision 0018](decisions/0018-large-maps.md), and finding F202, open. A table built on it would be an option measured against them, not a change made on its result.

**Updates in place guaranteed by the compiler.** Lorenzen and Leijen, _Reference Counting with Frame Limited Reuse_, ICFP 2022, Proc. ACM Program. Lang. 6 ([publication](https://www.microsoft.com/en-us/research/publication/reference-counting-with-frame-limited-reuse/)).

- **Shows**: a reuse of memory guided by where values are dropped, simpler and more robust than Perceus's, with a definition of what "frame limited" may keep; in Koka, significant speedups.
- **Does not show**: anything about a language whose values are owned and lent, as Peras's are, rather than counted.
- **In Peras**: Perceus is cited by decisions [0016](decisions/0016-faster-from-the-literature.md), [0017](decisions/0017-aggregating-without-copies.md) and [0050](decisions/0050-taken-and-put-back.md); this work bears on idea I007, ownership as a friction for whoever comes from TypeScript: the `copy()` a user writes, made by the compiler where it can prove it costs nothing. Not measured.

**Floats as text, compared.** Champagne Gareau and Lemire, an experimental review of Dragon4, Schubfach and Dragonbox, 2026 ([arXiv 2603.06581](https://arxiv.org/abs/2603.06581)).

- **Shows**: Schubfach and Dragonbox up to ten times faster than Dragon4, as few as 210 instructions a conversion, and standard libraries (C++, Swift) executing significantly more.
- **Does not show**: a measure in WebAssembly.
- **In Peras**: `toString()` and `toFixed` on floats are written by the host, JavaScript's `String()` (`fmt_float`, a crossing a float); Ryū is the planned way above, and this review says which of its successors to measure. Not measured.

**The platform, shipped since the last review.** Read from their records on 2026-12-15:

- **WebAssembly 3.0**, the standard since September 2025 ([announcement](https://webassembly.org/news/2025-09-17-wasm-3.0/)): exceptions, tail calls, 64-bit memories and garbage collection in the standard, most of it already in the browsers. In Peras: an owned module stops the program through the glue today; native exceptions are the way a `Result` could cross without it. Not measured.
- **JavaScript Promise Integration** (JSPI), phase 4, in Chrome 137 (May 2025); Firefox intends to ship it in version 153 ([V8](https://v8.dev/blog/jspi-newapi), [web features](https://web-platform-dx.github.io/web-features-explorer/features/wasm-jspi)): a module waits on a promise without its code cut into callbacks. In Peras: the responsiveness of an owned module that calls the browser. Not measured.
- **WebGPU** in Chrome, Edge, Safari 26 and Firefox (Windows from 141, Apple silicon from 145, the rest in progress), November 2025 ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers)): the WebGPU bindings of phase 6 can reach every major browser, not one.

### Read on 2026-12-28, for the language

Asked by the owner on 2026-12-28 (idea I039): what recent papers could improve in the language itself. **Read by their abstracts and by excerpts a search gives, not whole**, but the first: the sites that hold them were closed to the machine this was written on, until the owner opened arXiv to it the same day. Each is read whole before it becomes an option of a decision; none is measured in Peras.

**Iterators that make nothing in between, proved.** Kiselyov, Kobayashi and Palladinos, _Complete Fusion for Stateful Streams: Equational Theory of Stateful Streams and Fusion as Normalization-by-Evaluation_, 2024, revised in February 2026 for ACM TOPLAS ([arXiv 2412.15768](https://arxiv.org/abs/2412.15768)), read whole. Before it, Kiselyov, Biboudis, Palladinos and Smaragdakis, _Stream Fusion, to Completeness_, POPL 2017 ([arXiv 1612.06668](https://arxiv.org/abs/1612.06668)), read from its section 5 on.

- **Shows**: every chain of `map`, `filter`, `take`, `flat_map` and `zip` has one normal form: a state, a condition to go on, and a step that gives at most one element. It is one loop, or nested ones for `flat_map`. It is reached by building it, step after step, not by rewriting a program already compiled, "often non-confluent and non-terminating": it always ends, with the same code. The guarantee (definition 1.1): the chain runs with no call and no allocation when each of its steps does. The laws are proved in Agda. In C, eight programs of thirteen give the assembly of the loop written by hand, a sum of squares, seven `map` and seven `filter` in a row among them; in OCaml, 8 to 35 times the speed of its best library of streams.
- **Does not show**: what a step that has an effect, or that stops the program, becomes. Its functions are total, and an element goes through the whole chain before the next, by definition; in JavaScript, `map` has run on every element when `filter` begins, and that nobody can tell the two orders apart is a condition to add. Nor a measure in WebAssembly, nor the size of the code.
- **In Peras**: the method and the yardstick of [decision 0094](decisions/0094-chains-walks-and-pairs.md), the last item of phase 3 ([roadmap](reference/roadmap.md)). Until it, only `filter(…).length` is fused ([decision 0004](decisions/0004-strings-without-allocation.md)); `xs.map(…).filter(…).reduce(…)` makes an array at each step but the last, two blocks more for 10 elements and four for 1,000.

**A function copied into another can slow it down.** Romano and Wang, _When Function Inlining Meets WebAssembly: Counterintuitive Impacts on Runtime Performance_, ESEC/FSE 2023 ([DOI 10.1145/3611643.3616311](https://doi.org/10.1145/3611643.3616311)).

- **Shows**: of 127 samples of LLVM's tests, 66 for which inlining has an effect contrary to the one expected, mostly a hot function copied into one that runs long: the browser keeps running that one in its fast compiler's code, the slower of its two.
- **Does not show**: how often it happens in a module called many times, where each call may take the optimized code.
- **In Peras**: decisions [0036](decisions/0036-inlining-and-invariants.md) and [0064](decisions/0064-bounded-inlining.md) measured inlining and kept none, the garden 5 % slower with a cause not shown. This is a cause to test, by the tier each function runs in, before finding F222 is opened again.

**Calls through a function's value, guessed.** V8, _Speculative Optimizations for WebAssembly using Deopts and Inlining_, 2025, a note of the engine's team, not a paper ([v8.dev](https://v8.dev/blog/wasm-speculative-optimizations)).

- **Shows**: since Chrome 137, a `call_indirect` whose target is always the same few functions is replaced by their code, and undone when the guess fails; on the authors' micro-benchmark of 200 million calls, 90 ms, where neither takes 675.
- **Does not show**: a gain on a whole program that is not made of such calls.
- **In Peras**: a function given as a value is called this way (decisions [0025](decisions/0025-moved-fields-and-function-values.md) and [0026](decisions/0026-closures.md)): it may be faster than what those decisions measured, with nothing to change. Not measured.

**Ownership inferred whole.** Lorenzen, White, Dolan, Eisenberg and Lindley, _Oxidizing OCaml with Modal Memory Management_, ICFP 2024, Proc. ACM Program. Lang. 8 ([DOI 10.1145/3674642](https://doi.org/10.1145/3674642)).

- **Shows**: modes of affinity, uniqueness and locality added to OCaml's types, compatible with the code already written and inferred without an annotation, for memory reused in place and values on the stack.
- **Does not show**: a language with no garbage collector behind it, as an owned module is.
- **In Peras**: `sink`, `inout` and `copy()` are written by hand, a friction the owner asked to lower (idea I007). What can be inferred inside a file, with the signatures of its exports still written, is the question to put to it.

**An assistant held to the types.** Mündler, He, Wang, Sen, Song and Vechev, _Type-Constrained Code Generation with Language Models_, PLDI 2025, Proc. ACM Program. Lang. 9 ([DOI 10.1145/3729274](https://doi.org/10.1145/3729274)); Giagnorio, Martin-Lopez and Bavota, _No Resource, No Benchmarks, No Problem? Evaluating and Improving LLMs for Code Generation in No-Resource Languages_, accepted by IEEE TSE, 2026 ([arXiv 2606.16827](https://arxiv.org/abs/2606.16827)).

- **Show**: the first, compilation errors cut by more than half in TypeScript when a model may only write what the types allow, which asks for a model whose decoding one drives; the second, how models do in Gleam and MoonBit, languages too young to be in their data, and what more training on the little there is gives.
- **For Peras**: the same case as MoonBit's. An assistant that runs `perasc check` on what it writes and reads the fix each error gives is what Peras has today; its errors, counted, would say what is left to gain (idea I019).

**Put aside**: a hash table twice as fast as Rust's on one Apple processor ([arXiv 2609.39233](https://arxiv.org/abs/2609.39233)), not measured in WebAssembly, where a change of the maps' layout gained 4 to 11 %, and at 4,000,000 rows only ([decision 0018](decisions/0018-large-maps.md)); and integers written as text in under 2 ns ([arXiv 2604.26019](https://arxiv.org/abs/2604.26019)), by AVX-512, which WebAssembly does not have.

## Adoption and its risks

This research argues against parts of the project, or bounds where it fits.

**Libraries decide adoption.** Meyerovich and Rabkin, _Empirical Analysis of Programming Language Adoption_, OOPSLA 2013 ([DOI 10.1145/2509136.2509515](https://doi.org/10.1145/2509136.2509515)).

- **Shows**: on about 213,000 projects and surveys of developers, open-source libraries, existing code and experience weigh most in the choice of a language. A language's intrinsic features weigh less.
- **For Peras**: a module cannot use npm today. Peras therefore fits as modules called from a TypeScript application, which keeps npm and its frameworks. The typed use of JavaScript libraries through their `.d.ts` is planned ([roadmap, phase 5](reference/roadmap.md)).

**What one knows gets in the way.** Shrestha, Botta, Barik and Parnin, _Here We Go Again: Why Is It Difficult for Developers to Learn Another Programming Language?_, ICSE 2020 ([DOI 10.1145/3377811.3380352](https://doi.org/10.1145/3377811.3380352)).

- **Shows**: on Stack Overflow questions and interviews of professional programmers, the knowledge of a known language interferes with learning a new one. This interference is widespread.
- **For Peras**: its syntax is TypeScript's and its rules are not, which is the case this paper describes. Diagnostics that name the TypeScript habit and give the Peras form are planned: the ternary `a ? b : c`, object literals, `any`.

**What adopting a safe language costs.** Fulton, Chan, Votipka, Hicks and Mazurek, _Benefits and Drawbacks of Adopting a Secure Programming Language: Rust as a Case Study_, SOUPS 2021.

- **Shows**: in interviews of 16 developers and a survey of 178, Rust is seen as reaching its goals of security and performance. Its drawbacks are a steep learning curve, limited libraries and worries about hiring. Developers also report that it improved how they reason about secure code beyond Rust.
- **For Peras**: the same drawbacks are to be expected, and are listed in [before using Peras in production](reference/roadmap.md#before-using-peras-in-production).

**AI assistants know little of a young language.** Cassano et al., _MultiPL-E: A Scalable and Polyglot Approach to Benchmarking Neural Code Generation_, IEEE TSE 49(7), 2023 ([DOI 10.1109/TSE.2023.3267446](https://doi.org/10.1109/TSE.2023.3267446)), and Cassano et al., _Knowledge Transfer from High-Resource to Low-Resource Programming Languages for Code LLMs_, OOPSLA 2024 ([arXiv 2308.09895](https://arxiv.org/abs/2308.09895)).

- **Show**: code models do well on languages frequent in their training data, and struggle on rare ones. Training data translated from Python and validated by tests doubled their results on Racket and OCaml.
- **For Peras**: an assistant writes TypeScript that Peras refuses. The compiler's diagnostics, which give the fix, and this documentation, whose every example is compiled by the tests, are what it can learn from. A dataset of validated Peras programs would follow that paper's method.
