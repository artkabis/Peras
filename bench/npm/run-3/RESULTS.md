# Decision 0062, perasc through npm: results

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Node v24.22.3; pnpm 12.16.1; commit `de85c30`; 21 rounds of a series of 219 builds (every .peras with --allocator tlsf and every .apeiron that native perasc builds), the order turning, one series of warm-up each; CPU and peak of memory from a cgroup v1 each series runs in. Written by `scripts/bench-npm.mjs`.

## The bounds

- B-1: a 406 identical, 170 refused by both; b1 406 identical, 170 refused by both; b2 406 identical, 170 refused by both; c 406 identical, 170 refused by both; cw 406 identical, 170 refused by both; d 406 identical, 170 refused by both; a-direct's binary is native's, e's binary is native's, d's binary is native's.
- B-4: install scripts a/perasc: none; a/perasc-linux-x64: none; b/perasc-wasm: none; c/perasc: none; d/perasc: postinstall. Faults: integrity: ERR_PNPM_TARBALL_INTEGRITY; e-archive: http://127.0.0.1:35335/release/perasc-0.5.0-linux-x64.gz: its signature does not hold; e-index: the index: its signature does not hold. D without its build allowed: `perasc --version` exits 1.

## Installed from an empty folder

| Option    | Time (ms) | Downloaded |  On disk | Commands                                                                   |
| --------- | --------: | ---------: | -------: | -------------------------------------------------------------------------- |
| a         |       421 |   2136 KiB | 5126 KiB | `pnpm add -D perasc`                                                       |
| b         |       406 |   1167 KiB | 3661 KiB | `pnpm add -D perasc-wasm`                                                  |
| c         |       441 |   3303 KiB | 8786 KiB | `pnpm add -D perasc`                                                       |
| cw        |       428 |   3303 KiB | 3666 KiB | `pnpm add -D perasc`                                                       |
| d-refused |       388 |      2 KiB |    6 KiB | `pnpm add -D perasc`                                                       |
| d         |       644 |   5121 KiB | 5125 KiB | `allow perasc's build in pnpm-workspace.yaml`, `pnpm add -D perasc`        |
| e         |       116 |   2111 KiB | 5120 KiB | `download install.mjs`, `node install.mjs`, `put ~/.peras/bin on the PATH` |

## A build of every file

| Option   | Series (ms) | Per file (ms) | Ratio to native | 95 %             | CPU (ms) | Peak memory |
| -------- | ----------: | ------------: | --------------: | ---------------- | -------: | ----------: |
| native   |         951 |          4.34 |           1.000 | 1.000 to 1.000   |      973 |   68964 KiB |
| aa       |         954 |          4.36 |           1.003 | 0.983 to 1.024   |      961 |   68552 KiB |
| a        |        8272 |         37.77 |           8.361 | 8.069 to 8.703   |     8657 |   78300 KiB |
| a-direct |         942 |          4.30 |           0.994 | 0.909 to 1.052   |      950 |   68700 KiB |
| b1       |         961 |          4.39 |           1.035 | 0.949 to 1.085   |     1728 |  191656 KiB |
| b2       |       22233 |        101.52 |          23.209 | 22.412 to 23.922 |    37295 |  158728 KiB |
| c        |        8193 |         37.41 |           8.439 | 8.193 to 8.584   |     8539 |   78664 KiB |
| cw       |       22656 |        103.45 |          23.728 | 22.806 to 24.534 |    36877 |  155988 KiB |
| d        |        2032 |          9.28 |           2.142 | 2.076 to 2.196   |     2070 |   69696 KiB |
| e        |         946 |          4.32 |           0.981 | 0.971 to 1.023   |      941 |   68772 KiB |
