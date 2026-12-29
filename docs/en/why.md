# Why Peras

_French translation: [../fr/why.md](../fr/why.md)._

Peras is TypeScript's syntax compiled with a rigour TypeScript does not have: modules that run as WebAssembly with exact memory, or as JavaScript checked more strictly. This page says where that is better, each figure measured from 10 to 30 November 2026, and to be measured again ([finding M110](findings.md)), under a protocol registered before the measure, read from its results file, and shown with the rival it was measured against and its limit. Where Peras is not better yet is on the same footing, in the [observatory](observatory.md) and the [findings](findings.md).

## Where it wins, measured

<!-- why:start: generated from the results files by `node examples/observatory/why.mts`; do not edit by hand -->

<!-- prettier-ignore-start -->

_Measured on 29 December 2026, the median of 3 passes; in parentheses, their range where it passes 10 %, and the same measure in November 2026, kept beside each results file._

- **Computes with less processor time**: the garden's zoom, **6.7 times less** processor time (6.0 to 6.9 over the passes; 8.5 in November).  
  _Against TypeScript as usually written; against TypeScript tuned by hand, 1.19 times its time_ ([results](../../bench/candle/RESULTS.md)).
- **Beats JavaScript written by an expert**: hashing **5.5 times faster**, an image in grey **1.5 times** (5.4 to 5.5 and 1.4 to 2.0 over the passes; 5.4 and 3.9 in November).  
  _In Chromium, against the fastest JavaScript measured; on short calls, 1.39 times its time_ ([results](../../bench/browser/RESULTS.md)).
- **Streams and animates faster**: a CSV stream **4.0 times faster**, 1,500,000 particles **5.6 times** (4.0 to 4.2 and 5.4 to 7.1 over the passes; 4.0 and 6.0 in November).  
  _Against TypeScript as usually written; against TypeScript tuned by hand, 2.3 and 1.5 (1.4 to 2.8) times_ ([results](../../bench/stream/RESULTS.md), [results](../../bench/demo/RESULTS.md)).
- **Holds less memory on data**: a dashboard over 4,000,000 rows, **0.23 of the memory** at its peak, **2.64 times the speed** (0.23 and 2.52 in November).  
  _Against TypeScript written plainly; TypeScript optimized by hand is 3.4 (3.4 to 4.0) times faster, and Peras ships 14.3 times the bytes_ ([results](../../bench/data/RESULTS.md)).
- **Uses every core in two lines**: a full frame on four cores, **1.3 times faster** than TypeScript, with `parallel for` (1.3 to 1.8 over the passes; 1.5 in November).  
  _Against TypeScript on one thread; against TypeScript split between Web Workers by hand, about 25 lines, 0.97 of its time (0.90 to 1.06)_ ([results](../../bench/frame/PARALLEL.md)).
- **Stops the bugs TypeScript lets through**: of 17 bugs of web applications, **1 silent** where TypeScript leaves 8; listeners and timers left running stopped at compile time (the same in November).  
  _Against TypeScript at its strictest with typescript-eslint; stopped at compile time 9 against 7, at run time 6 against 1_ ([results](../../bench/web-bugs/RESULTS.md)).

<!-- prettier-ignore-end -->

<!-- why:end -->

The table is written from the results files by `node examples/observatory/why.mts`, and a test fails when it no longer says what they say: when a decision changes a result, this page changes with it.

## Bugs it stops that TypeScript lets through

A listener that nothing removes keeps listening after its view is gone: in TypeScript it compiles, runs, and counts every click twice from the second view on. In Peras a listener is a resource, owned by one variable and released with it, and one that nothing owns is an error before the program runs:

```text
error[E0245]: this resource is released as soon as it is made
   --> bench/web-bugs/w02-listener-not-removed.apeiron:10:3
    |
 10 |   button.on("click", (e) => clicked(e));
    |   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ made here, kept by nothing
    |
    = fix: keep it in a variable, `const listener = …`, add it to a `Group`, or return it
```

A time is not a bare number. `Instant.now() - started > timeout`, with `timeout` a number, compiles in TypeScript whatever unit `timeout` was meant in; in Peras it is an error that names the fix:

```text
error[E0210]: a number is not a `Duration`: it says no unit
  --> time.apeiron:2:36
   |
 2 |   return Instant.now() - started > timeout;
   |                                    ^^^^^^^ a number, in no unit
   |
   = fix: say its unit: `Duration.ms(timeout)`, or `Duration.seconds`, `Duration.minutes`, `Duration.hours`
```

What comes from JavaScript is checked where it crosses: a library that returns the string `"42"` where a number is declared, an id above 2⁵³ that has lost its last digit, a JSON object missing a field. TypeScript trusts its declarations and gives a wrong result in silence; Peras stops at the boundary and says which call returned what ([the seventeen bugs](../../bench/web-bugs/RESULTS.md), [decision 0011](decisions/0011-what-to-build-next.md)).

## For whom Peras is today

- **Code where computation is critical**: images and pixels, simulation and physics, streams and tables of data, and the work of every core with `parallel for`. This is where the table above comes from.
- **Applications where a leak or a value of the wrong type costs dear**: long-lived pages, dashboards, tools that run for hours, code that talks to libraries it does not control.
- **Not yet, for an ordinary interface on one thread**: of four applications translated from TypeScript as written ([decision 0046](decisions/0046-what-to-build-next-again.md)), measured on 29 December 2026, a route finder takes 0.64 of its time, a list of notes 1.05 (5.80 in November), a ledger 1.53 and a scene of particles 2.42; [what the compiler gained](../../README.md#what-the-compiler-gained-version-by-version) says where speed is still to be won. A Peras module ships more bytes than the same TypeScript.

Energy is not measured directly: the time a core is kept busy is, its nearest measure here ([decision 0012](decisions/0012-cost-on-the-machine.md)).
