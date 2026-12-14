# Decision 0062, perasc through npm: results

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Node v24.22.3; pnpm 12.16.1; commit `de85c30`; 21 rounds of a series of 219 builds (every .peras with --allocator tlsf and every .apeiron that native perasc builds), the order turning, one series of warm-up each; CPU and peak of memory from a cgroup v1 each series runs in. Written by `scripts/bench-npm.mjs`.

## The bounds

- B-1: a 406 identical, 170 refused by both; b1 406 identical, 170 refused by both; b2 406 identical, 170 refused by both; c 406 identical, 170 refused by both; cw 406 identical, 170 refused by both; d 406 identical, 170 refused by both; a-direct's binary is native's, e's binary is native's, d's binary is native's.
- B-4: install scripts a/perasc: none; a/perasc-linux-x64: none; b/perasc-wasm: none; c/perasc: none; d/perasc: postinstall. Faults: integrity: ERR_PNPM_TARBALL_INTEGRITY; e-archive: http://127.0.0.1:41845/release/perasc-0.5.0-linux-x64.gz: its signature does not hold; e-index: the index: its signature does not hold. D without its build allowed: `perasc --version` exits 1.

## Installed from an empty folder

| Option    | Time (ms) | Downloaded |  On disk | Commands                                                                   |
| --------- | --------: | ---------: | -------: | -------------------------------------------------------------------------- |
| a         |       400 |   2136 KiB | 5126 KiB | `pnpm add -D perasc`                                                       |
| b         |       406 |   1167 KiB | 3661 KiB | `pnpm add -D perasc-wasm`                                                  |
| c         |       429 |   3303 KiB | 8786 KiB | `pnpm add -D perasc`                                                       |
| cw        |       404 |   3303 KiB | 3666 KiB | `pnpm add -D perasc`                                                       |
| d-refused |       416 |      2 KiB |    6 KiB | `pnpm add -D perasc`                                                       |
| d         |       657 |   5121 KiB | 5125 KiB | `allow perasc's build in pnpm-workspace.yaml`, `pnpm add -D perasc`        |
| e         |       125 |   2111 KiB | 5120 KiB | `download install.mjs`, `node install.mjs`, `put ~/.peras/bin on the PATH` |

## A build of every file

| Option   | Series (ms) | Per file (ms) | Ratio to native | 95 %             | CPU (ms) | Peak memory |
| -------- | ----------: | ------------: | --------------: | ---------------- | -------: | ----------: |
| native   |         956 |          4.36 |           1.000 | 1.000 to 1.000   |      968 |   68960 KiB |
| aa       |         932 |          4.25 |           0.972 | 0.955 to 1.001   |      956 |   68684 KiB |
| a        |        8111 |         37.04 |           8.417 | 8.027 to 8.750   |     8478 |   78796 KiB |
| a-direct |         908 |          4.14 |           0.963 | 0.926 to 0.992   |      924 |   68732 KiB |
| b1       |         965 |          4.41 |           1.027 | 0.973 to 1.060   |     1705 |  201924 KiB |
| b2       |       22138 |        101.09 |          23.357 | 22.633 to 23.883 |    37259 |  160356 KiB |
| c        |        7977 |         36.42 |           8.357 | 7.815 to 8.768   |     8389 |   78880 KiB |
| cw       |       22808 |        104.15 |          24.055 | 22.924 to 24.519 |    37056 |  154480 KiB |
| d        |        1990 |          9.08 |           2.087 | 1.991 to 2.198   |     2037 |   69880 KiB |
| e        |         964 |          4.40 |           1.004 | 0.979 to 1.034   |      982 |   68880 KiB |
