# Decision 0062, perasc through npm: a project through Vite

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Node v24.22.3; pnpm 12.16.1; commit `09b68a2`; 21 rounds, the order turning. The project of create-peras's template (one `.peras`), `vite-plugin-peras` packed as it would be published and unpacked into its `node_modules`, Vite 8.3.5. First build: one `vite build` in a process of its own, timed from its start to its exit, after one of warm-up. Rebuild: Vite's watch, then 5 changes of `src/hello.peras`, each timed from the write to the end of its build, their median. CPU and peak of memory from a cgroup v1 each process runs in; a rebuild's CPU is the cgroup's over it. Written by `scripts/bench-npm.mjs --vite`.

Every option's dist: the bytes of native's (3 files, assets/hello-Da5OZCGy.wasm).

| Option   | First build (ms) | Ratio | 95 %           | CPU (ms) |       Peak | Rebuild (ms) | Ratio | 95 %           | CPU (ms) |       Peak |
| -------- | ---------------: | ----: | -------------- | -------: | ---------: | -----------: | ----: | -------------- | -------: | ---------: |
| native   |              219 | 1.000 | 1.000 to 1.000 |      255 |  68956 KiB |         16.6 | 1.000 | 1.000 to 1.000 |     21.1 |  81944 KiB |
| aa       |              218 | 1.003 | 0.960 to 1.044 |      252 |  66848 KiB |         16.5 | 0.989 | 0.940 to 1.046 |     20.9 |  79688 KiB |
| a        |              250 | 1.120 | 1.093 to 1.169 |      287 |  70020 KiB |         48.8 | 3.021 | 2.834 to 3.143 |     55.7 |  88140 KiB |
| a-direct |              218 | 0.980 | 0.968 to 1.023 |      249 |  67304 KiB |         17.2 | 0.993 | 0.974 to 1.068 |     21.2 |  77028 KiB |
| b1       |              251 | 1.136 | 1.111 to 1.202 |      338 | 111304 KiB |         15.8 | 0.949 | 0.886 to 1.025 |     26.9 | 118016 KiB |
| b2       |              302 | 1.391 | 1.324 to 1.449 |      383 | 112900 KiB |        107.2 | 6.377 | 6.120 to 6.671 |    151.1 | 132104 KiB |
| c        |              236 | 1.137 | 1.035 to 1.169 |      284 |  70296 KiB |         48.4 | 2.914 | 2.827 to 3.038 |     55.4 |  88652 KiB |
| cw       |              309 | 1.404 | 1.377 to 1.453 |      386 | 114836 KiB |        112.2 | 6.653 | 6.251 to 6.939 |    156.6 | 132392 KiB |
| d        |              223 | 1.039 | 1.011 to 1.074 |      257 |  65688 KiB |         21.8 | 1.310 | 1.265 to 1.364 |     26.5 |  80036 KiB |
| e        |              217 | 0.996 | 0.979 to 1.015 |      251 |  68436 KiB |         16.7 | 0.998 | 0.914 to 1.021 |     21.0 |  80368 KiB |
