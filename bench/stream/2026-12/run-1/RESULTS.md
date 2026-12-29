# Decision 0015: results

Measured at commit `3625fd2`, 2026-12-29, under [the protocol](../../../../docs/en/decisions/0015-stream-measured.md). Every number below is in [results.json](results.json), with every call's time.

- Machine: Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores, linux 6.18.44-fc-v5796; Chromium 158.0.8127.88; Node v24.22.3.
- Design: 10 browser processes; batches of 1000, 10000, 100000 rows; the calls in a Latin square of 4 orders; 95 % intervals by a hierarchical bootstrap of 10000 resamples, seed 15.
- Clock: cross-origin isolated true, its step at most 5.0 µs.
- Agreement: every batch of every pool gave the same digest in A, B and C, and C refused exactly the lines broken on purpose.

## Hypotheses

|     | Registered                                                             | Measured, 95 % interval              | Verdict      |
| --- | ---------------------------------------------------------------------- | ------------------------------------ | ------------ |
| H1  | C at least 1.5 times as fast as A, at 10,000 and 100,000 rows          | 3.60 [3.52, 3.74]; 4.00 [3.91, 4.13] | holds        |
| H2  | C at least 0.8 times as fast as B, at 10,000 and 100,000 rows          | 2.12 [2.09, 2.14]; 2.21 [2.19, 2.26] | holds        |
| H3  | C's rows per second at 1,000 rows at least 0.75 times those at 100,000 | 0.92 [0.89, 0.94]                    | holds        |
| H4  | The boundary at most 15 % of C's time at 100,000 rows                  | 0.12 [0.12, 0.13]                    | holds        |
| H5  | C's 99th percentile at most 1.5 times its median at 100,000 rows       | 1.18 [1.11, 1.62]                    | undetermined |

## Time per batch

The median over processes of each process's median, in ms; rows per second from it; the spread of the process medians; the percentiles of all calls pooled.

|    Rows | Version                 | Median ms |   Min–max ms |     CV | p95 ms | p99 ms |     Rows/s | ns/row |
| ------: | ----------------------- | --------: | -----------: | -----: | -----: | -----: | ---------: | -----: |
|   1,000 | A, TypeScript idiomatic |      0.83 |    0.81–1.00 |  6.5 % |   1.13 |   1.30 |  1,197,605 |  835.0 |
|   1,000 | B, TypeScript optimized |      0.50 |    0.48–0.52 |  2.4 % |   0.57 |   0.78 |  1,980,198 |  505.0 |
|   1,000 | C, Peras                |      0.25 |    0.25–0.26 |  2.0 % |   0.29 |   0.36 |  4,000,000 |  250.0 |
|   1,000 | X, the boundary alone   |      0.02 |    0.02–0.02 | 11.7 % |   0.04 |   0.06 | 50,000,000 |   20.0 |
|  10,000 | A, TypeScript idiomatic |      8.26 |    7.96–9.91 |  6.8 % |   9.94 |  10.51 |  1,211,204 |  825.6 |
|  10,000 | B, TypeScript optimized |      4.97 |    4.75–5.10 |  2.7 % |   5.35 |   5.57 |  2,012,072 |  497.0 |
|  10,000 | C, Peras                |      2.33 |    2.25–2.42 |  2.3 % |   2.55 |   2.73 |  4,282,655 |  233.5 |
|  10,000 | X, the boundary alone   |      0.22 |    0.21–0.24 |  4.3 % |   0.34 |   0.43 | 45,977,011 |   21.8 |
| 100,000 | A, TypeScript idiomatic |     89.68 | 87.14–105.21 |  5.9 % | 106.58 | 125.82 |  1,115,091 |  896.8 |
| 100,000 | B, TypeScript optimized |     50.45 |  48.99–53.04 |  2.6 % |  57.41 |  60.54 |  1,982,111 |  504.5 |
| 100,000 | C, Peras                |     22.97 |  22.35–23.72 |  2.2 % |  24.43 |  26.91 |  4,354,215 |  229.7 |
| 100,000 | X, the boundary alone   |      2.83 |    2.76–2.93 |  2.0 % |   3.10 |   3.29 | 35,382,574 |   28.3 |

## Ratios

|    Rows |          C over A |          C over B |          B over A | C's boundary share |     C's p99 / p50 |
| ------: | ----------------: | ----------------: | ----------------: | -----------------: | ----------------: |
|   1,000 | 3.39 [3.31, 3.52] | 2.01 [1.98, 2.03] | 1.69 [1.65, 1.75] |  0.09 [0.08, 0.10] | 1.44 [1.36, 1.55] |
|  10,000 | 3.60 [3.52, 3.74] | 2.12 [2.09, 2.14] | 1.70 [1.66, 1.76] |  0.09 [0.09, 0.10] | 1.17 [1.14, 1.20] |
| 100,000 | 4.00 [3.91, 4.13] | 2.21 [2.19, 2.26] | 1.81 [1.76, 1.86] |  0.12 [0.12, 0.13] | 1.18 [1.11, 1.62] |

## Figures

![Rows per second, by batch size](../../../../docs/assets/stream-throughput.svg)

![How many times faster C is, with 95 % intervals](../../../../docs/assets/stream-ratios.svg)

![The distribution of the time per row at 100,000 rows](../../../../docs/assets/stream-latency.svg)

![C's time per row, split into the boundary and the digest](../../../../docs/assets/stream-breakdown.svg)
