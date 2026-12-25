# What a scene costs, measured

Decision 0092, by `node scripts/bench-scene.mjs`: 3 series of 21 rounds, a process each, the work done 10 times in each. Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores; Node v24.22.3; perasc 0.6.0; commit `ff51bf7`; 2026-12-24.

| Work, version       | Memory, MB | × `owned`           | Collections | Longest pause, ms | Processor, first, ms | × `owned`           | Processor, warm, ms | × `owned`              |
| ------------------- | ---------- | ------------------- | ----------- | ----------------- | -------------------- | ------------------- | ------------------- | ---------------------- |
| land owned          | 59.1       | 1.00 (1.00 to 1.00) | 1           | 7.5               | 85.9                 | 1.00 (1.00 to 1.00) | 45.1                | 1.00 (1.00 to 1.00)    |
| land owned again    | 59.1       | 1.00 (1.00 to 1.00) | 1           | 6.1               | 86.2                 | 0.99 (0.95 to 1.03) | 44.8                | 1.00 (0.99 to 1.02)    |
| land managed        | 485.5      | 8.21 (8.15 to 8.43) | 34          | 23.6              | 394.0                | 4.36 (4.28 to 4.54) | 263.9               | 5.77 (5.68 to 5.98)    |
| land speed          | 96.2       | 1.63 (1.62 to 1.64) | 181         | 8.6               | 171.9                | 1.92 (1.85 to 2.00) | 72.9                | 1.59 (1.54 to 1.67)    |
| land usual          | 327.1      | 5.53 (5.53 to 5.55) | 192         | 12.3              | 526.8                | 6.04 (5.81 to 6.16) | 470.0               | 10.22 (10.04 to 10.57) |
| gravity owned       | 6.2        | 1.00 (1.00 to 1.00) | 0           | 0.0               | 64.2                 | 1.00 (1.00 to 1.00) | 29.2                | 1.00 (1.00 to 1.00)    |
| gravity owned again | 6.2        | 1.00 (0.96 to 1.02) | 0           | 0.0               | 65.8                 | 1.01 (0.98 to 1.05) | 29.2                | 1.00 (0.98 to 1.01)    |
| gravity speed       | 18.1       | 2.95 (2.90 to 2.99) | 25          | 4.6               | 132.0                | 2.02 (1.91 to 2.08) | 43.5                | 1.49 (1.47 to 1.51)    |
| tunnel owned        | 143.2      | 1.00 (1.00 to 1.00) | 13          | 11.6              | 84.3                 | 1.00 (1.00 to 1.00) | 27.8                | 1.00 (1.00 to 1.00)    |
| tunnel owned again  | 143.2      | 1.00 (1.00 to 1.00) | 13          | 7.5               | 85.1                 | 1.01 (0.98 to 1.02) | 27.7                | 1.00 (0.99 to 1.03)    |
| tunnel managed      | 609.3      | 4.25 (4.25 to 4.26) | 57          | 23.0              | 396.1                | 4.61 (4.51 to 4.70) | 182.7               | 6.48 (6.30 to 6.77)    |
