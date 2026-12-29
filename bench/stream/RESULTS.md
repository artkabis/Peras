# Decision 0015: results

Measured at commit `a62559f`, 2026-12-29, under [the protocol](../../docs/en/decisions/0015-stream-measured.md). Every number below is in [results.json](results.json), with every call's time.

- Machine: Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores, linux 6.18.44-fc-v5796; Chromium 158.0.8127.88; Node v24.22.3.
- Design: 10 browser processes; batches of 1000, 10000, 100000 rows; the calls in a Latin square of 4 orders; 95 % intervals by a hierarchical bootstrap of 10000 resamples, seed 15.
- Clock: cross-origin isolated true, its step at most 5.0 µs.
- Agreement: every batch of every pool gave the same digest in A, B and C, and C refused exactly the lines broken on purpose.

## Hypotheses

| | Registered | Measured, 95 % interval | Verdict |
| --- | --- | --- | --- |
| H1 | C at least 1.5 times as fast as A, at 10,000 and 100,000 rows | 3.53 [3.50, 3.57]; 4.18 [4.06, 4.35] | holds |
| H2 | C at least 0.8 times as fast as B, at 10,000 and 100,000 rows | 2.08 [2.06, 2.10]; 2.36 [2.28, 2.44] | holds |
| H3 | C's rows per second at 1,000 rows at least 0.75 times those at 100,000 | 0.92 [0.78, 0.95] | holds |
| H4 | The boundary at most 15 % of C's time at 100,000 rows | 0.13 [0.12, 0.13] | holds |
| H5 | C's 99th percentile at most 1.5 times its median at 100,000 rows | 1.75 [1.68, 1.88] | refuted |

## Time per batch

The median over processes of each process's median, in ms; rows per second from it; the spread of the process medians; the percentiles of all calls pooled.

| Rows | Version | Median ms | Min–max ms | CV | p95 ms | p99 ms | Rows/s | ns/row |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | A, TypeScript idiomatic | 0.91 | 0.88–1.56 | 21.9 % | 1.61 | 1.89 | 1,098,901 | 910.0 |
| 1,000 | B, TypeScript optimized | 0.54 | 0.53–0.91 | 20.2 % | 0.93 | 1.03 | 1,839,080 | 543.8 |
| 1,000 | C, Peras | 0.28 | 0.27–0.49 | 23.8 % | 0.52 | 0.58 | 3,636,364 | 275.0 |
| 1,000 | X, the boundary alone | 0.03 | 0.03–0.05 | 27.0 % | 0.06 | 0.09 | 39,999,999 | 25.0 |
| 10,000 | A, TypeScript idiomatic | 8.98 | 8.64–16.50 | 30.4 % | 16.72 | 17.29 | 1,114,206 | 897.5 |
| 10,000 | B, TypeScript optimized | 5.34 | 5.20–9.26 | 27.9 % | 9.42 | 9.71 | 1,873,536 | 533.8 |
| 10,000 | C, Peras | 2.54 | 2.46–4.54 | 29.6 % | 4.70 | 4.91 | 3,931,204 | 254.4 |
| 10,000 | X, the boundary alone | 0.27 | 0.24–0.53 | 34.9 % | 0.55 | 0.61 | 36,697,248 | 27.3 |
| 100,000 | A, TypeScript idiomatic | 104.24 | 99.78–118.06 | 5.2 % | 153.08 | 170.51 | 959,348 | 1042.4 |
| 100,000 | B, TypeScript optimized | 58.66 | 57.11–66.97 | 5.7 % | 88.25 | 93.94 | 1,704,776 | 586.6 |
| 100,000 | C, Peras | 25.43 | 24.12–27.34 | 3.4 % | 41.05 | 44.28 | 3,931,977 | 254.3 |
| 100,000 | X, the boundary alone | 3.21 | 3.13–3.35 | 2.2 % | 4.55 | 4.91 | 31,152,648 | 32.1 |

## Ratios

| Rows | C over A | C over B | B over A | C's boundary share | C's p99 / p50 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1,000 | 3.26 [3.22, 3.31] | 1.95 [1.91, 1.98] | 1.67 [1.65, 1.70] | 0.10 [0.09, 0.10] | 2.05 [1.93, 2.16] |
| 10,000 | 3.53 [3.50, 3.57] | 2.08 [2.06, 2.10] | 1.70 [1.68, 1.73] | 0.11 [0.10, 0.11] | 1.90 [1.19, 1.93] |
| 100,000 | 4.18 [4.06, 4.35] | 2.36 [2.28, 2.44] | 1.77 [1.73, 1.83] | 0.13 [0.12, 0.13] | 1.75 [1.68, 1.88] |

## Figures

![Rows per second, by batch size](../../docs/assets/stream-throughput.svg)

![How many times faster C is, with 95 % intervals](../../docs/assets/stream-ratios.svg)

![The distribution of the time per row at 100,000 rows](../../docs/assets/stream-latency.svg)

![C's time per row, split into the boundary and the digest](../../docs/assets/stream-breakdown.svg)

