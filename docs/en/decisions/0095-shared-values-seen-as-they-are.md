# 0095: Shared values, seen as what they hold

[Version française](../../fr/decisions/0095-shared-values-seen-as-they-are.md)

_Status: **v, the value itself, landed on 2026-12-29** for managed modules, and **o1, the refusal**, for owned ones; protocol registered the same day, before any prototype and any measure, as the rule of the project asks. It answers findings F401 and F417 ([findings](../findings.md)), found while fixing the first, and comes back on the box of [decision 0033](0033-shared-values-in-managed-modules.md). Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression._

## Context

What the compiler does today, read and tried before writing this (findings M019, M020):

- **A managed module's `Rc<T>` is a box**, `{ v, n }`, the value and how many hold it (decision 0033, option m3). JavaScript sees the box where the declaration says the value: a page that reads `make().x` gets `undefined`, one that gives `{ x: 3 }` gets an error; so do an `extern`, `T.fromJson(text)` and `x.toJson()` (F401).
- **Not every holder is counted** (F417). Of 115 small programs written for this decision that build in both modes, 17 give another value in a managed module: `let e = d; e.n = 5;` changes `d` too when the structure holds a shared value or a function; a structure given to `Rc.new` still changes by its first name; an array read out of a shared value changes the one shared; what `filter`, `slice` and `concat` keep is written through both arrays.
- **A write copies everything below.** The value one of several holders writes is copied by `structuredClone`, the shared values it holds copied with it: a new version of a tree, made by changing one leaf, copies the whole tree at each level.
- **An owned module's is a counted block of its memory**, whose address the loader gives as it is, declared `void`, and never releases (F401).
- **A managed module already copies a structure only where it must** ([decision 0077](0077-structures-shared-or-copied.md), option s2): a type that no statement changes in place cannot be told from its copy, and is shared; one that some statement changes is copied where a second name would see the change. A shared value is outside that rule today.

## Options

For a managed module:

- **b. The box, opened at the border.** As today inside; each function that takes or gives a shared value gets a second export for pages, which opens and makes the boxes, as deep as the type goes, and so do `extern` and JSON. The holders missed are counted.
- **v. The value itself.** `Rc.new(x)` is `x`. Where no statement of the module writes through a shared value of that type, nothing more: it is read, and shared. Where one does, the value carries its count, a property no enumeration shows, made when a second holder takes it; a write through one of several holders copies the value first, by its type, and holds the shared values inside it once more instead of copying them. The rule of decision 0077 says where a holder takes it.
- **c. The value, copied.** As v with no count: where the module writes through a shared value of the type, each new holder takes a copy.
- **r. Refused**, E0900, wherever JavaScript would see one.

For an owned module:

- **o1. Refused**, E0900, at the exported function.
- **o2. Read by the loader**, which would copy the value out of its block and make one from a value given.

The baseline a user has without any of them (M053): the same program in TypeScript, plain objects changed by copies.

**Not built, and why.** r, for a managed module: [decision 0080](0080-managed-modules-that-import-each-other.md) lets another module take a shared value by the same export a page uses, and nothing tells the compiler which one will. o2: a type that holds itself through `Rc`, the reason most programs have one, needs a reader and a writer of its own in each loader; it is kept as an idea (I119). b: only if v fails a criterion; its floor, the box as it is with no conversion, is measured beside the others.

## Protocol, registered before any prototype

`node scripts/bench-shared-seen.mjs` measures; `--check` runs one small round of all of it, with every check of the project.

**The workloads**, managed modules built for production, in `bench/shared/`:

- **W1**, **W2** and **W3** of decision 0033: the pond with its shared mesh, a tree of 1,000,000 nodes built and summed, 1,000,000 writes through one of two holders;
- **W4**, a fleet: 1,000 lanterns hold one mesh of 3,000 numbers, 100 of them write into theirs, all are summed;
- **W5**, versions: a balanced tree of 4,095 nodes, 2,000 changes of one node, each a new version that shares what it did not change, the version before kept and summed at the end.

**The criteria.** A bound is held when the upper end of the ratio's 95 % interval is under it (a bootstrap over the rounds, `scripts/stats.mjs`); undetermined when a version timed twice, the A/A, spreads wider than the bound's margin.

- **K1, right**: every program of the end-to-end fixtures of shared values gives in a managed module, for debug and for production, what it gives in an owned one; and a shared value crosses as its declaration says: to a page and from it, through `extern`, through JSON both ways, between two managed modules, a value inside a value included. A program that disagrees puts its option out.
- **K2, speed**, against today's box: W1, W3 and W4 at most 1.05; W2 at most 0.90; W5 at most 0.50. TypeScript's time is given beside each.
- **K3, memory**: the JavaScript heap that W2's tree and W4's fleet keep, after a collection, at most 1.10 of the box's or 64 KiB more, whichever is larger (M037).
- **K4, bytes**: a module that holds no shared value is identical (`check-regression`), and no larger where it holds one, minified and compressed, than the box's and 64 bytes.
- **K5, the compiler**: at most 4,096 bytes over `9cfcb1f`'s, the refusal o1 and the two fixes of owned modules (F415, F416) included, which a skeleton built the same day weighs at 2,784; its compile time at most 1.05 of `9cfcb1f`'s (median ratio).
- **K6, ease**: no line of any program changes; what a page writes is counted for each option.

**Choice**: among the options that meet every criterion, the fewest bytes shipped, then the least time over W2 to W5 (geometric mean).

**The measure** (decision 0054, lines G1 to G8): Node, one process; 3 runs of 21 rounds, every version loaded again at each run and the order drawn at each round (M061, M106); each reference timed twice; each call's result checked; the warm-up rounds left out and said; every round kept in `results.json`, with the machine, the versions and the commit. The box is built with perasc at `9cfcb1f`, the last commit that writes it (`scripts/proto-compiler.mjs`).

## What was looked at before the protocol

By hand, on the JavaScript a managed module writes for W2, with the checks running beside it, so an order of size and no more: the tree took 106 to 115 ms with its boxes and 73 to 80 without, its arguments not counted; counted by a property at each call, no less than with the box. Hence v's rule, that an argument is lent and counted only where it is kept.

## What this cannot show, said now

- The programs are small. How often an application writes through a shared value, against how often it only reads one, is not known: no program outside this repository uses Peras's.
- A page that keeps an object it gave, and changes it afterwards, changes what the module shares, as with any structure of a managed module; the count says nothing of a page's own variables.
- Node alone is timed; the end-to-end tests run the programs in Chromium for their results.

## Record

- **2026-12-29, the prototypes**, at `8dfdb15` and `7a44186`: v, c and o1 are built, b's floor is the box as perasc wrote it at `9cfcb1f`. `Rc.new(x)` is written `x`; where no statement of the module writes through a shared value of its type, nothing more. Where one does, v departs from what the protocol said of it on two points, each tried before it was taken:
  - **the count is a private field, not a property.** A property no enumeration shows, `Object.defineProperty`, took W5 three times as long, and `Reflect.ownKeys` shows it; a private field shows nowhere, and is as fast to read as the box's.
  - **only the copies a write makes carry one.** Put on every value held twice, with a test for those a page froze, the code weighed 89 to 97 bytes over the box's, where K4 allows 64, and two shared values made of one structure changed together, 555 where an owned module gives 511. A value with no count, just made, given by a page or by another module, is copied at its first write, whoever holds it; the writes that follow are made in place while no one else holds the copy. The price is one copy, once, of a value written by the only one who holds it.
  - The copy is made field by field: a literal or a spread, `{ ...x }`, makes an object whose number V8 then writes in a loop three times slower (W3, 8.3 ms for 2.5).
- **Two more departures.** W5 is timed at 200 changes, not 2,000: 200 take the box 1.39 s a call. W1, whose box timed twice spread 5.5 % from itself after three runs, against its bound's margin of 5 %, was timed in four runs, by a rule that reads the reference alone (`595ba78`).
- **What the programs met.** Two thousand programs drawn over values that several names hold (`scripts/drawn-holders.mjs`), owned against managed, and what each defect suggested to try by hand, found sixteen defects, most of them silent and older than this decision: [F415, F416, F418 to F421 and F423 to F432](../findings.md). Each is fixed with a test that failed before; of F416, one write is still refused, with its reason. Two are rules the language already had and did not hold in both modes: `&` marks an `inout` argument and nothing else (F426), and what a shared value holds is read only, by a name a `match` or a loop gives too (F429).

### The measure, at `595ba78`

Node 24.22.3, Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores; 3 runs of 21 rounds, 4 for W1; [every table](../../../bench/shared/SEEN.md), [every round](../../../bench/shared/results.json). Median times in milliseconds; ratios with their 95 % intervals.

|              | TypeScript | the box |     v |    c |                  v / the box |            c / the box |
| ------------ | ---------: | ------: | ----: | ---: | ---------------------------: | ---------------------: |
| W1, the pond |       62.1 |    82.2 |  80.5 | 80.9 |       0.979 (0.962 to 0.986) | 0.986 (0.981 to 0.992) |
| W2, a tree   |       31.4 |    58.2 |  49.9 | 49.5 |       0.852 (0.834 to 0.861) | 0.853 (0.834 to 0.872) |
| W3, writes   |       5.20 |    2.54 |  2.54 | 5.01 |       0.997 (0.990 to 1.003) | 1.917 (1.893 to 1.962) |
| W4, a fleet  |       1.03 |    6.73 | 0.907 | 14.0 |       0.133 (0.127 to 0.161) | 1.945 (1.832 to 2.143) |
| W5, versions |      0.169 |   1,390 | 0.383 |  167 | 0.00027 (0.00026 to 0.00027) | 0.118 (0.116 to 0.119) |

|                                   | TypeScript | the box |      v |      c |
| --------------------------------- | ---------: | ------: | -----: | -----: |
| W2, a tree, heap kept, KiB        |     46,875 |  85,938 | 46,875 | 46,875 |
| W4, a fleet, heap kept, KiB       |      2,422 |   2,442 |  2,438 | 23,581 |
| W1, the pond, bytes of the module |            |   2,695 |  2,679 |  2,679 |
| W2, a tree, bytes of the module   |            |     339 |    299 |    299 |
| W3, writes, bytes of the module   |            |     199 |    248 |    134 |
| W4, a fleet, bytes of the module  |            |     455 |    496 |    360 |
| W5, versions, bytes of the module |            |     537 |    584 |    495 |

- **K1, right.** 28 programs of the new fixture and 11 of decision 0032's, managed for debug and for production, and 2,000 drawn, in one file and cut in two, give what the owned module gives, under v and under c. The box gives another value, or none, for 21 of the 28. How a page, an `extern`, JSON and another module see a shared value is held by the end-to-end tests.
- **K2, speed.** v meets every bound: a tree takes 0.852 (0.834 to 0.861) of the box's time, a fleet 0.133 (0.127 to 0.161), versions of a tree less than a thousandth, since a write no longer copies all that hangs below. The pond and the writes through one holder take the box's time. c misses W3 and W4: each holder's copy is made whether it writes or not.
- **K3, memory.** The tree keeps 46,875 KiB, as much as TypeScript's, where the box kept 85,938; the fleet as much as before. c keeps 23,581 KiB for the fleet: a mesh for each lantern. It is out.
- **K4, bytes**, minified and compressed. Under v, a module that only reads its shared values is smaller than the box's, one that writes 41 to 49 bytes larger, under the 64 allowed. No module that holds none changes: 559 of the repository's, written alike by both compilers (`check-regression`).
- **K5, the compiler**: 3,619,520 bytes, 14,440 fewer than at `9cfcb1f`, though it holds the refusals and every fix: the copies of the standard library's sort it carried are gone (F422). Its compile time is 1.000 (0.893 to 1.051) of what it was.
- **K6, ease.** No line of any program changes. A page writes `make().x` and gives `{ x: 3 }`, where it had to know `make().v.x` and `{ v: { x: 3 }, n: 1 }`.

**Verdict: v**, which meets every criterion where c misses three; b, the box opened at the border, was to be built only if v missed one. And **o1** for an owned module: E0900 at the exported function, which names the shared value, where the loader gave an address declared `void`.

**What is left.** An owned module whose loader reads shared values, for a page (idea I119); methods called through one (I120); a write through one that an `inout` parameter holds, in an owned module (F416); and an array read out of an option, a map or another array, which a managed module shares as JavaScript does and an owned one copies: the owner's choice (F433).
