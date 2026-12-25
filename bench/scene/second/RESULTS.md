# What a scene costs, measured

Decision 0092, by `node scripts/bench-scene.mjs`: 3 series of 21 rounds, a process each, the work done 10 times in each. AMD EPYC 9V74 80-Core Processor, 4 cores; Node v26.13.0; perasc 0.6.0; commit `537c77a`; 2026-12-25.

| Work, version       | Memory, MB | × `owned`           | Collections | Longest pause, ms | Processor, first, ms | × `owned`           | Processor, warm, ms | × `owned`           |
| ------------------- | ---------- | ------------------- | ----------- | ----------------- | -------------------- | ------------------- | ------------------- | ------------------- |
| land owned          | 62.6       | 1.00 (1.00 to 1.00) | 0           | 0.0               | 76.4                 | 1.00 (1.00 to 1.00) | 34.3                | 1.00 (1.00 to 1.00) |
| land owned again    | 62.6       | 1.00 (1.00 to 1.00) | 0           | 0.0               | 76.0                 | 1.00 (0.99 to 1.00) | 34.2                | 1.00 (0.99 to 1.00) |
| land managed        | 408.7      | 6.53 (6.51 to 6.55) | 71          | 31.0              | 314.1                | 4.09 (4.06 to 4.20) | 185.3               | 5.45 (5.38 to 5.47) |
| land speed          | 96.4       | 1.54 (1.54 to 1.54) | 132         | 3.1               | 120.6                | 1.58 (1.57 to 1.60) | 48.6                | 1.43 (1.42 to 1.44) |
| land usual          | 253.1      | 4.04 (4.02 to 4.07) | 315         | 16.2              | 424.9                | 5.59 (5.49 to 5.63) | 323.6               | 9.46 (9.40 to 9.58) |
| gravity owned       | 7.6        | 1.00 (1.00 to 1.00) | 0           | 0.0               | 49.6                 | 1.00 (1.00 to 1.00) | 17.6                | 1.00 (1.00 to 1.00) |
| gravity owned again | 7.5        | 1.00 (0.98 to 1.01) | 0           | 0.0               | 49.2                 | 0.99 (0.98 to 1.01) | 17.7                | 1.00 (1.00 to 1.00) |
| gravity speed       | 18.3       | 2.41 (2.39 to 2.45) | 21          | 3.3               | 95.6                 | 1.91 (1.86 to 1.95) | 30.0                | 1.70 (1.69 to 1.71) |
| tunnel owned        | 144.4      | 1.00 (1.00 to 1.00) | 12          | 4.6               | 77.9                 | 1.00 (1.00 to 1.00) | 24.2                | 1.00 (1.00 to 1.00) |
| tunnel owned again  | 144.5      | 1.00 (1.00 to 1.00) | 12          | 3.9               | 78.2                 | 1.01 (0.99 to 1.02) | 24.1                | 0.99 (0.98 to 1.01) |
| tunnel managed      | 450.2      | 3.12 (3.11 to 3.12) | 90          | 29.1              | 331.5                | 4.26 (4.20 to 4.29) | 158.1               | 6.54 (6.48 to 6.59) |
