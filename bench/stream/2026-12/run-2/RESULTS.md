# Decision 0015: results

Measured at commit `a62559f`, 2026-12-29, under [the protocol](../../../../docs/en/decisions/0015-stream-measured.md). Every number below is in [results.json](results.json), with every call's time.

- Machine: Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores, linux 6.18.44-fc-v5796; Chromium 158.0.8127.88; Node v24.22.3.
- Design: 10 browser processes; batches of 1000, 10000, 100000 rows; the calls in a Latin square of 4 orders; 95 % intervals by a hierarchical bootstrap of 10000 resamples, seed 15.
- Clock: cross-origin isolated true, its step at most 5.0 µs.
- Agreement: every batch of every pool gave the same digest in A, B and C, and C refused exactly the lines broken on purpose.

## Hypotheses

|     | Registered                                                             | Measured, 95 % interval              | Verdict      |
| --- | ---------------------------------------------------------------------- | ------------------------------------ | ------------ |
| H1  | C at least 1.5 times as fast as A, at 10,000 and 100,000 rows          | 3.56 [3.52, 3.61]; 4.03 [3.97, 4.08] | holds        |
| H2  | C at least 0.8 times as fast as B, at 10,000 and 100,000 rows          | 2.12 [2.09, 2.14]; 2.27 [2.23, 2.31] | holds        |
| H3  | C's rows per second at 1,000 rows at least 0.75 times those at 100,000 | 0.93 [0.85, 0.97]                    | holds        |
| H4  | The boundary at most 15 % of C's time at 100,000 rows                  | 0.13 [0.12, 0.13]                    | holds        |
| H5  | C's 99th percentile at most 1.5 times its median at 100,000 rows       | 1.68 [1.37, 1.73]                    | undetermined |

## Time per batch

The median over processes of each process's median, in ms; rows per second from it; the spread of the process medians; the percentiles of all calls pooled.

|    Rows | Version                 | Median ms |   Min–max ms |     CV | p95 ms | p99 ms |     Rows/s | ns/row |
| ------: | ----------------------- | --------: | -----------: | -----: | -----: | -----: | ---------: | -----: |
|   1,000 | A, TypeScript idiomatic |      0.89 |    0.83–1.35 | 15.9 % |   1.50 |   1.77 |  1,120,448 |  892.5 |
|   1,000 | B, TypeScript optimized |      0.54 |    0.50–0.80 | 15.5 % |   0.88 |   0.98 |  1,869,159 |  535.0 |
|   1,000 | C, Peras                |      0.27 |    0.24–0.42 | 17.3 % |   0.48 |   0.56 |  3,738,318 |  267.5 |
|   1,000 | X, the boundary alone   |      0.03 |    0.02–0.04 | 18.6 % |   0.05 |   0.08 | 39,999,999 |   25.0 |
|  10,000 | A, TypeScript idiomatic |      8.77 |    8.63–9.52 |  3.0 % |  10.47 |  13.99 |  1,140,251 |  877.0 |
|  10,000 | B, TypeScript optimized |      5.26 |    5.17–5.49 |  1.6 % |   6.05 |   8.06 |  1,902,045 |  525.7 |
|  10,000 | C, Peras                |      2.49 |    2.39–2.61 |  2.6 % |   2.94 |   4.16 |  4,020,101 |  248.7 |
|  10,000 | X, the boundary alone   |      0.25 |    0.23–0.27 |  5.1 % |   0.41 |   0.51 | 40,404,040 |   24.8 |
| 100,000 | A, TypeScript idiomatic |     99.19 | 95.87–107.17 |  3.6 % | 122.92 | 147.89 |  1,008,204 |  991.9 |
| 100,000 | B, TypeScript optimized |     56.42 |  53.75–58.86 |  3.2 % |  71.53 |  88.84 |  1,772,382 |  564.2 |
| 100,000 | C, Peras                |     24.77 |  23.81–25.86 |  2.4 % |  29.79 |  41.57 |  4,036,327 |  247.7 |
| 100,000 | X, the boundary alone   |      3.12 |    2.99–3.29 |  2.7 % |   3.72 |   4.59 | 32,025,620 |   31.2 |

## Ratios

|    Rows |          C over A |          C over B |          B over A | C's boundary share |     C's p99 / p50 |
| ------: | ----------------: | ----------------: | ----------------: | -----------------: | ----------------: |
|   1,000 | 3.31 [3.24, 3.39] | 1.98 [1.93, 2.03] | 1.67 [1.65, 1.71] |  0.10 [0.09, 0.10] | 2.09 [1.89, 2.20] |
|  10,000 | 3.56 [3.52, 3.61] | 2.12 [2.09, 2.14] | 1.68 [1.67, 1.70] |  0.10 [0.10, 0.10] | 1.67 [1.35, 1.94] |
| 100,000 | 4.03 [3.97, 4.08] | 2.27 [2.23, 2.31] | 1.78 [1.74, 1.81] |  0.13 [0.12, 0.13] | 1.68 [1.37, 1.73] |

## Figures

![Rows per second, by batch size](../../../../docs/assets/stream-throughput.svg)

![How many times faster C is, with 95 % intervals](../../../../docs/assets/stream-ratios.svg)

![The distribution of the time per row at 100,000 rows](../../../../docs/assets/stream-latency.svg)

![C's time per row, split into the boundary and the digest](../../../../docs/assets/stream-breakdown.svg)
