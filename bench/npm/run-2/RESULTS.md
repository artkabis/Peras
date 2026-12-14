# Decision 0062, perasc through npm: results

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Node v24.22.3; pnpm 12.16.1; commit `de85c30`; 21 rounds of a series of 219 builds (every .peras with --allocator tlsf and every .apeiron that native perasc builds), the order turning, one series of warm-up each; CPU and peak of memory from a cgroup v1 each series runs in. Written by `scripts/bench-npm.mjs`.

## The bounds

- B-1: a 406 identical, 170 refused by both; b1 406 identical, 170 refused by both; b2 406 identical, 170 refused by both; c 406 identical, 170 refused by both; cw 406 identical, 170 refused by both; d 406 identical, 170 refused by both; a-direct's binary is native's, e's binary is native's, d's binary is native's.
- B-4: install scripts a/perasc: none; a/perasc-linux-x64: none; b/perasc-wasm: none; c/perasc: none; d/perasc: postinstall. Faults: integrity: ERR_PNPM_TARBALL_INTEGRITY; e-archive: http://127.0.0.1:36491/release/perasc-0.5.0-linux-x64.gz: its signature does not hold; e-index: the index: its signature does not hold. D without its build allowed: `perasc --version` exits 1.

## Installed from an empty folder

| Option    | Time (ms) | Downloaded |  On disk | Commands                                                                   |
| --------- | --------: | ---------: | -------: | -------------------------------------------------------------------------- |
| a         |       393 |   2136 KiB | 5126 KiB | `pnpm add -D perasc`                                                       |
| b         |       372 |   1167 KiB | 3661 KiB | `pnpm add -D perasc-wasm`                                                  |
| c         |       388 |   3303 KiB | 8786 KiB | `pnpm add -D perasc`                                                       |
| cw        |       362 |   3303 KiB | 3666 KiB | `pnpm add -D perasc`                                                       |
| d-refused |       323 |      2 KiB |    6 KiB | `pnpm add -D perasc`                                                       |
| d         |       568 |   5121 KiB | 5125 KiB | `allow perasc's build in pnpm-workspace.yaml`, `pnpm add -D perasc`        |
| e         |       110 |   2111 KiB | 5120 KiB | `download install.mjs`, `node install.mjs`, `put ~/.peras/bin on the PATH` |

## A build of every file

| Option   | Series (ms) | Per file (ms) | Ratio to native | 95 %             | CPU (ms) | Peak memory |
| -------- | ----------: | ------------: | --------------: | ---------------- | -------: | ----------: |
| native   |         950 |          4.34 |           1.000 | 1.000 to 1.000   |      960 |   68768 KiB |
| aa       |         953 |          4.35 |           0.976 | 0.958 to 1.035   |      972 |   68716 KiB |
| a        |        8251 |         37.67 |           8.581 | 8.315 to 8.833   |     8612 |   78888 KiB |
| a-direct |         953 |          4.35 |           0.993 | 0.943 to 1.073   |      961 |   68712 KiB |
| b1       |        1029 |          4.70 |           1.025 | 0.979 to 1.124   |     1741 |  223176 KiB |
| b2       |       22256 |        101.62 |          22.698 | 22.081 to 23.602 |    37483 |  161704 KiB |
| c        |        8057 |         36.79 |           8.362 | 8.032 to 8.551   |     8445 |   78392 KiB |
| cw       |       22782 |        104.03 |          23.288 | 22.686 to 24.144 |    37281 |  155032 KiB |
| d        |        2071 |          9.46 |           2.193 | 2.060 to 2.235   |     2137 |   69572 KiB |
| e        |         969 |          4.42 |           1.005 | 0.948 to 1.031   |      985 |   68540 KiB |
