# Decision 0062, perasc through npm: a project through Vite

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Node v24.22.3; pnpm 12.16.1; commit `09b68a2`; 21 rounds, the order turning. The project of create-peras's template (one `.peras`), `vite-plugin-peras` packed as it would be published and unpacked into its `node_modules`, Vite 8.3.5. First build: one `vite build` in a process of its own, timed from its start to its exit, after one of warm-up. Rebuild: Vite's watch, then 5 changes of `src/hello.peras`, each timed from the write to the end of its build, their median. CPU and peak of memory from a cgroup v1 each process runs in; a rebuild's CPU is the cgroup's over it. Written by `scripts/bench-npm.mjs --vite`.

Every option's dist: the bytes of native's (3 files, assets/hello-Da5OZCGy.wasm).

| Option   | First build (ms) | Ratio | 95 %           | CPU (ms) |       Peak | Rebuild (ms) | Ratio | 95 %           | CPU (ms) |       Peak |
| -------- | ---------------: | ----: | -------------- | -------: | ---------: | -----------: | ----: | -------------- | -------: | ---------: |
| native   |              216 | 1.000 | 1.000 to 1.000 |      249 |  69232 KiB |         16.7 | 1.000 | 1.000 to 1.000 |     20.6 |  79280 KiB |
| aa       |              225 | 1.006 | 0.953 to 1.137 |      258 |  66208 KiB |         17.1 | 0.983 | 0.945 to 1.044 |     22.0 |  79484 KiB |
| a        |              252 | 1.191 | 1.106 to 1.263 |      299 |  70364 KiB |         51.1 | 2.894 | 2.746 to 3.063 |     57.8 |  88644 KiB |
| a-direct |              216 | 1.007 | 0.931 to 1.028 |      253 |  68580 KiB |         17.4 | 0.975 | 0.928 to 1.049 |     21.5 |  77476 KiB |
| b1       |              259 | 1.181 | 1.152 to 1.261 |      346 | 111512 KiB |         16.7 | 0.942 | 0.873 to 1.049 |     27.9 | 118840 KiB |
| b2       |              311 | 1.435 | 1.359 to 1.478 |      402 | 110800 KiB |        113.6 | 6.560 | 5.961 to 6.817 |    159.4 | 130632 KiB |
| c        |              246 | 1.142 | 1.050 to 1.186 |      294 |  70320 KiB |         50.9 | 2.917 | 2.727 to 3.122 |     57.9 |  86688 KiB |
| cw       |              309 | 1.429 | 1.355 to 1.503 |      393 | 116488 KiB |        113.2 | 6.741 | 6.307 to 7.182 |    159.1 | 133220 KiB |
| d        |              225 | 1.056 | 0.973 to 1.080 |      267 |  68396 KiB |         22.3 | 1.309 | 1.153 to 1.433 |     26.5 |  80412 KiB |
| e        |              225 | 0.976 | 0.925 to 1.043 |      251 |  67980 KiB |         16.7 | 0.973 | 0.884 to 1.016 |     21.0 |  77708 KiB |
