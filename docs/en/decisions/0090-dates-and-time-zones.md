# Decision 0090: dates and time zones

[Version française](../../fr/decisions/0090-dates-and-time-zones.md)

_Status: protocol registered on 2026-12-23, before any prototype or measure. The fifth and last point of phase 3's inventory (idea I071), in the order the owner took; it answers what [decision 0039](0039-durations-and-instants.md) left for later. Under the owner's rule of 2026-11-17, what lands must be an improvement, never a regression; if nothing is, the decision says so and nothing lands._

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
