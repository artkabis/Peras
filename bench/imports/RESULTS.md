# Decision 0080: managed modules that import each other

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Node v24.22.3 and Chromium; commit `c4e01a1`; 3 runs of 21 rounds, the order alternated, 2 rounds of warm-up; built by `perasc build --allocator tlsf` (Node) and `vite build` (Chromium). Written by `node scripts/bench-imports.mjs`, the raw rounds in `results.json`.

## W1, P1, the notes, n = 2000

The floor of m3 and m2: no runtime helper is written in more than one file, 0 bytes to save at best.

| Engine   | m1 / a0, median [95 %] of each run                               | A/A margin | bound | Verdict |
| -------- | ---------------------------------------------------------------- | ---------: | ----: | ------- |
| Node     | 1.026 [1.015, 1.045]; 1.006 [0.997, 1.033]; 1.017 [1.012, 1.037] |      0.072 | 1.092 | passes  |
| Chromium | 1.029 [1.002, 1.083]; 1.012 [0.980, 1.052]; 1.009 [0.992, 1.057] |      0.212 | 1.232 | passes  |

Bytes, `vite build`: a0 14336 (4523 gzipped), m1 14725 (4613 gzipped). Heap retained by a result (Node): a0 -32584, m1 -25952, a0 again 1928 bytes. CPU load, median: a0 1.030, m1 1.020.

## W2, P2, the orders, n = 20000

The floor of m3 and m2: no runtime helper is written in more than one file, 0 bytes to save at best.

| Engine   | m1 / a0, median [95 %] of each run                               | A/A margin | bound | Verdict |
| -------- | ---------------------------------------------------------------- | ---------: | ----: | ------- |
| Node     | 1.006 [0.994, 1.012]; 1.004 [1.000, 1.007]; 1.007 [1.002, 1.010] |      0.016 | 1.036 | passes  |
| Chromium | 1.002 [0.994, 1.010]; 1.000 [0.990, 1.008]; 1.004 [0.992, 1.012] |      0.019 | 1.039 | passes  |

Bytes, `vite build`: a0 4369 (1788 gzipped), m1 4380 (1779 gzipped). Heap retained by a result (Node): a0 -760, m1 -10800, a0 again 696 bytes. CPU load, median: a0 1.002, m1 1.002.

## Verdicts

| Workload                     | Verdict |
| ---------------------------- | ------- |
| W1, P1, the notes, Node      | passes  |
| W1, P1, the notes, Chromium  | passes  |
| W2, P2, the orders, Node     | passes  |
| W2, P2, the orders, Chromium | passes  |
