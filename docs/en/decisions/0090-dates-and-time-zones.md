# Decision 0090: dates and time zones

[Version française](../../fr/decisions/0090-dates-and-time-zones.md)

_Status: landed on 2026-12-24, by the owner's word: the package `dates-peras` (d1) and the engine's zones (z1), missing five bounds of K3 in three places (F392). Protocol registered on 2026-12-23, before any prototype or measure; measured the same day. The fifth and last point of phase 3's inventory (idea I071), in the order the owner took; it answers what [decision 0039](0039-durations-and-instants.md) left for later. Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression; if nothing is, the decision says so and nothing lands._

## Context

What the compiler answers today, asked on 2026-12-23: `Date.now()` and `Date.parse(s)` are E0200, `new Date(ms)` is E0104. `Duration` and `Instant` build; `Instant` is the page's clock, which starts with the page and knows no calendar. No Peras file of the repository holds a date; its TypeScript reads `Date.now()` 15 times and writes `toISOString()` 8 times.

A TypeScript developer has two ways:

- **`Date`**, a number of milliseconds with the calendar as methods. Its traps are known: the months count from 0, `"2026-12-23"` is read as UTC and `"2026-12-23T00:00"` as the zone of the machine, 30 February becomes 2 March without a word, a month added to 31 January falls in March, and only two zones can be asked, the machine's and UTC;
- **`Temporal`**, the standard made to replace it: `PlainDate`, `PlainDateTime`, `ZonedDateTime`. It is in the Chromium of this container (158), and in Node 24 behind a flag only.

What the code allows, read and tried before writing this: an owned module calls no JavaScript (E0242), so it reads neither the clock nor a zone's rules; a managed module calls a JavaScript file through an `extern` block. A structure's methods cross from a `.peras` file to an owned module, and from a `.apeiron` file to a managed one, never from the first to the second: a package that serves both holds its source twice. A package written in Peras adds nothing to the compiler, as `random-peras` ([decision 0085](0085-constants-and-seeded-random.md)).

## The options

**The dates.**

- **d0, today**: the arithmetic of the calendar written by hand on integers, as well as it can be; the floor of the speed.
- **d1, a package, `dates-peras`, a date held as its days**: `PlainDate`, one `i32`, the days since 1970, and `PlainDateTime`, a date and the milliseconds of its day. The names are `Temporal`'s, months from 1, Monday the weekday 1. A date that does not exist is `None`: `PlainDate.of(2026, 2, 30)`, `PlainDate.parse("2026-02-30")`. A month added to 31 January gives the last day of February, as `Temporal`.
- **d2, the same package, a date held as its year, month and day**: reading a field costs nothing, adding days or comparing costs more. What the program writes is the same as with d1.
- **d3, types of the compiler**, with d1's or d2's names. The code would be the package's, inlined as the package's is, so no faster; it is built only if d1 and d2 both fail K2 or K5, and its budget of bytes is registered then from a skeleton, never guessed here (M069).
- **Not an option**: JavaScript's `Date` in the compiler. It would bring its traps, and an owned module cannot call it.

**The zones.**

- **z1, the engine's own rules**: in the managed half of the package, a small JavaScript file asks `Intl.DateTimeFormat` for a zone's offset at an instant; the package turns an instant into the zone's date and time, and back. A time that does not exist or comes twice, when the clocks change, is resolved as `Temporal` does by default. An owned module is given the offset, as it is given a random seed.
- **z2, the rules shipped with the package**: both modes would have them. The compiled rules on this machine are 646,395 bytes before any compression, and they change several times a year, so a page would have to be built again to stay right. Not built: K4's bound is 3 KiB.

## The programs

- **D1**, invoices: 10⁵ dates read from text, `"2026-12-23"`, 30 days added, the late ones counted, the totals by month.
- **D2**, a calendar: the weeks of each month of 400 years, from the weekday of its first day.
- **D3**, a log: 10⁵ timestamps in milliseconds written as `toISOString()` writes them, then read back.
- **D4**, subscriptions: 10⁵ dates moved by 1 to 24 months, the last day of the month kept in bounds.
- **D5**, meetings, managed only: 10⁴ instants shown in three zones, then turned back into instants.

Each is written with d1 and d2 in both modes, with d0 in an owned module (D1 to D4), and in TypeScript with `Date`, as a developer writes it. D5's TypeScript uses `Intl`. `Temporal`'s own time is shown beside, in Chromium and in Node with its flag, and decides nothing: a page cannot count on it yet.

## The criteria

Ratios of times within one process, 8 runs of 21 rounds, every version loaded again at each run starting from another one (M061), 95 % intervals, production builds, managed ones too (M084), an A/A beside them; Node and Chromium. A bound holds when the whole interval is under it, fails when it is wholly above, and is "not shown" between.

- **K1, right.** Every day from the year 1 to 9999 agrees with `Date`, fields, weekday and text, both ways. 10⁵ months added agree with `Temporal`. 10⁵ instants from 1900 to 2100 in 20 zones, the hours around each change of the clocks included, agree with `Temporal` both ways. A list of wrong texts is refused, each one.
- **K2, easy.** The programs take no more lines than TypeScript's. The five traps of `Date` named above are written in Peras: none gives a wrong date without an error or a `None`.
- **K3, fast.** On each of D1 to D4, at most 1.10 of d0's time in an owned module, at most 1.00 of TypeScript's in an owned module, and at most 1.10 of TypeScript's in a managed one. On D5, at most 1.10 of TypeScript's.
- **K4, small.** A module that uses the package grows by at most 3 KiB compressed over d0 (owned) or over TypeScript's (managed), for each program. A module that imports one function does not carry the others.
- **K5, memory.** At most 1.10 times d0's peak, or one page of 64 KiB more (M037).
- **K6, no regression.** The compiler is not changed: every module identical, `perasc` to the byte. A bug of the compiler met on the way is its own finding and its own fix.

**The choice.** Between d1 and d2, the one that meets K1 to K6; if both do, the one whose times, multiplied over D1 to D4 in both modes, are the lower; a difference inside the A/A's margin gives d1, whose date is one number. z1 if it meets K1 and K3 on D5; else the dates land alone, and the zones stay open.

## What was built, and what changes before the measure (2026-12-23)

- **Two costs of the compiler came first**, each its own finding and its own fix, measured apart: a managed module took the bytes of a short text ten times slower than it could (F381, [decision 0087](0087-bytes-read-in-managed-modules.md)'s addendum), and an owned module shipped the functions it never calls (F391), without which K4's second line failed: D2 took 7,641 bytes compressed, and takes 1,194. A third is open: the methods of a type received through a second managed file are not found (F390); the zones are therefore in the same file as the dates.
- **d1 before and after its divisions were counted**: a look gave 1.35 of d0 on D2 and 1.24 on D4; the day of the month is now checked against the month's length only past the 28th. What is measured below is that version, for d1 and d2 alike.
- **d2 is read as `Temporal`**, `date.month`, and d1 by a method, `date.month()`: the two programs differ by that.

## The measure: what the rule says (2026-12-23)

[`bench/dates/RESULTS.md`](../../../bench/dates/RESULTS.md), at `e052d2d`, 8 runs of 21 rounds, one processor, Node and Chromium: no public claim (G10).

|                          | D1, invoices           | D2, calendar           | D3, journal            | D4, subscriptions      |
| ------------------------ | ---------------------- | ---------------------- | ---------------------- | ---------------------- |
| d1 / d0, owned           | 1.003 (1.000 to 1.009) | 1.225 (1.220 to 1.231) | 1.106 (1.104 to 1.110) | 1.079 (1.077 to 1.082) |
| the same, Chromium       | 0.999 (0.991 to 1.006) | 1.155 (1.153 to 1.163) | 1.122 (1.121 to 1.125) | 1.046 (1.044 to 1.048) |
| d1 / TypeScript, owned   | 0.216 (0.211 to 0.224) | 0.049 (0.048 to 0.049) | 0.811 (0.808 to 0.813) | 0.062 (0.061 to 0.063) |
| the same, Chromium       | 0.307 (0.302 to 0.312) | 0.029 (0.029 to 0.029) | 0.838 (0.836 to 0.840) | 0.060 (0.060 to 0.060) |
| d1 / TypeScript, managed | 1.065 (1.035 to 1.095) | 0.144 (0.142 to 0.146) | 0.760 (0.756 to 0.772) | 0.266 (0.263 to 0.269) |
| the same, Chromium       | 1.131 (1.119 to 1.140) | 0.082 (0.081 to 0.082) | 0.835 (0.831 to 0.840) | 0.234 (0.233 to 0.234) |
| d2 / d1, owned           | 1.046 (1.042 to 1.050) | 0.987 (0.984 to 0.992) | 1.017 (1.014 to 1.018) | 1.518 (1.515 to 1.522) |

- **K1, right: met** by d1, d2 and z1, in the four builds: every day of the years 1 to 9999, 10⁵ months added, 10⁵ timestamps, every wrong text refused; 256,880 times of 20 zones as `Temporal`, both ways, around each change of the clocks.
- **K2, easy: met by d1.** 16, 11, 8, 9 and 17 lines, where TypeScript takes 17, 12, 8, 14 and 38. The five traps: a month 0 is `None`; a text without an offset is no instant, `parseInstant` gives `None`; 30 February is `None`; a month after 31 January is the end of February; a zone is asked by its name, an unknown one is `None`. **d2 leaves one**: its three fields can be written by hand, `PlainDate(2026, 2, 30)`, a date that does not exist and says nothing; a number of days is always a date.
- **K3, fast: missed by d1, five bounds of 26, in three places.** On D2, 1.225 and 1.155 of d0; on D3, 1.106 and 1.122; and D1 managed in Chromium, 1.131 of TypeScript's time, 1.065 in Node. Every other bound is met, all those against TypeScript in an owned module among them, and D5: z1 at 0.334 (0.327 to 0.337) in Node and 0.403 (0.401 to 0.405) in Chromium. D2's miss is the price of K1: with the checks of `PlainDate.of` taken out, d1 took d0's time, in a look; d0 never refuses a date, and the bound asked both at once. It is some 1.5 ns a date. **d2 misses seven**, D4 above all, 1.642 and 1.647 of d0, and leaves one not shown.
- **K4, small: met.** 135 to 744 bytes over d0, 1,287 to 2,440 over TypeScript.
- **K5, memory: met**, 29 pages each.
- **K6, no regression: met** as registered; the compiler's two fixes above are not this decision's.

`Temporal`, beside: 2.3 to 11 times `Date`'s time on D1 to D4; on D5, 0.282 in Chromium, faster than z1, and 19 in Node, behind its flag.

**The rule alone lands nothing**: d1 misses K3. d3 is not built either, since neither K2 nor K5 failed, and its code would be the same. Of the two, d1 with z1 is the better: d2's times, multiplied over D1 to D4 in both modes in Node, are 2.42 of d1's, it is larger, and it leaves a trap. Whether d1's gaps are accepted is the owner's word.

## The owner's word, and the landing (2026-12-24)

The owner accepted d1 with its gaps ("Oui, atterris les dates et note les écarts"): **d1 and z1 land**, as the package [`dates-peras`](../../../packages/dates-peras/README.md), not published; the gaps are finding F392, open. d2 stays in `bench/dates` as it was measured, out of the package; d3 was never built. The package is the code measured, moved: the bytes of the five programs are the same.

Its two halves hold the same dates, and a test fails when they differ; `packages/vite-plugin-peras/e2e/dates.test.ts` asks both, on both allocators. The compiler does not change with this landing.

**What is missing for a page**: a managed module cannot import an installed package of Peras, which [decision 0073](0073-packages.md) planned as its fifth step and no one built; until then its folder is copied beside the page; it is done since, [decision 0091](0091-packages-in-managed-modules.md). F390, open then, is fixed since. The dates of phase 3 are done; its last line is the iterators of an array.
