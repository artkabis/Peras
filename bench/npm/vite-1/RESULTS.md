# Decision 0062, perasc through npm: a project through Vite

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Node v24.22.3; pnpm 12.16.1; commit `09b68a2`; 21 rounds, the order turning. The project of create-peras's template (one `.peras`), `vite-plugin-peras` packed as it would be published and unpacked into its `node_modules`, Vite 8.3.5. First build: one `vite build` in a process of its own, timed from its start to its exit, after one of warm-up. Rebuild: Vite's watch, then 5 changes of `src/hello.peras`, each timed from the write to the end of its build, their median. CPU and peak of memory from a cgroup v1 each process runs in; a rebuild's CPU is the cgroup's over it. Written by `scripts/bench-npm.mjs --vite`.

Every option's dist: the bytes of native's (3 files, assets/hello-Da5OZCGy.wasm).

| Option   | First build (ms) | Ratio | 95 %           | CPU (ms) |       Peak | Rebuild (ms) | Ratio | 95 %           | CPU (ms) |       Peak |
| -------- | ---------------: | ----: | -------------- | -------: | ---------: | -----------: | ----: | -------------- | -------: | ---------: |
| native   |              212 | 1.000 | 1.000 to 1.000 |      243 |  69160 KiB |         16.0 | 1.000 | 1.000 to 1.000 |     20.3 |  77324 KiB |
| aa       |              214 | 1.002 | 0.963 to 1.032 |      248 |  69460 KiB |         15.9 | 0.987 | 0.948 to 0.999 |     20.4 |  79704 KiB |
| a        |              236 | 1.119 | 1.047 to 1.157 |      277 |  70364 KiB |         47.6 | 3.010 | 2.875 to 3.114 |     53.7 |  88308 KiB |
| a-direct |              218 | 1.022 | 0.973 to 1.041 |      248 |  66684 KiB |         15.6 | 0.932 | 0.918 to 1.063 |     20.3 |  80764 KiB |
| b1       |              250 | 1.178 | 1.115 to 1.216 |      336 | 114224 KiB |         15.2 | 0.959 | 0.869 to 1.001 |     26.1 | 118948 KiB |
| b2       |              296 | 1.377 | 1.336 to 1.448 |      374 | 111928 KiB |        104.3 | 6.472 | 6.368 to 6.725 |    148.0 | 128980 KiB |
| c        |              236 | 1.106 | 1.090 to 1.134 |      285 |  70096 KiB |         48.0 | 3.075 | 2.870 to 3.096 |     54.1 |  87676 KiB |
| cw       |              300 | 1.384 | 1.324 to 1.452 |      380 | 115316 KiB |        109.5 | 6.851 | 6.650 to 7.109 |    153.9 | 132868 KiB |
| d        |              216 | 1.018 | 0.984 to 1.038 |      249 |  68636 KiB |         20.6 | 1.329 | 1.258 to 1.400 |     24.9 |  81104 KiB |
| e        |              215 | 1.012 | 0.917 to 1.066 |      249 |  69032 KiB |         15.6 | 0.975 | 0.944 to 1.008 |     19.9 |  80352 KiB |
