# The harmony of the spheres: results

Decision 0075's protocol, [docs/en/decisions/0075-harmony-of-the-spheres.md](../../docs/en/decisions/0075-harmony-of-the-spheres.md). Written by `node scripts/bench-spheres.mjs`; every round's figures are in `results.json`.

Machine: Intel(R) Xeon(R) Processor @ 2.30GHz, 4 cores; Chromium 158.0.8127.88; Node v24.22.3; perasc 0.5.0; commit `8721523`; 2026-12-15T06:31:13.626Z. 3 runs of 7 rounds.

Same samples (G8): every version's second rendered offline has the SHA-256 `da10bfb5a3402d4d56e2d4cc13a8de037dd9504c196c18424c21e684335537e9`.

## Per version, medians over every round

| Version | Voices held (P1) | Median quantum (ms) | Worst quantum (ms) | Worst, first second (ms) | 99.9th percentile (ms) | Deadlines missed | Dropouts | Collector's events in the probe (sum, ms), and while loading | Memory (KiB) | Lines | Bytes gzip |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| A | 325 | 1.163 | 7.719 | 1.684 | 4.642 | 1474 | 84 | 678 (101.323), 0 while loading | 2304 | 102 | 930 |
| A2 | 326 | 1.151 | 8.104 | 1.518 | 4.359 | 1421 | 77 | 672 (96.742), 0 while loading | 2304 | 102 | 930 |
| B | 704 | 0.534 | 5.524 | 1.007 | 2.783 | 199 | 0 | 63 (17.050), 0 while loading | 3072 | 100 | 937 |
| C | 703 | 0.531 | 4.784 | 0.707 | 2.645 | 181 | 1 | 126 (34.452), 0 while loading | 4160 | 143 | 6139 |
| C2 | 704 | 0.533 | 5.376 | 0.789 | 2.645 | 175 | 0 | 126 (30.750), 0 while loading | 4160 | 143 | 6139 |
| F | 750 | 0.533 | 5.148 | 0.451 | 2.564 | 181 | 2 | 0 (0.000), 0 while loading | 3904 | 194 | 1761 |

P2 at 163, 140, 158 spheres (half of A's median voices held, run by run); deadlines missed, dropouts and the collector's events are summed over every round.

## The noise

| Figure | Smallest detectable effect |
| --- | ---: |
| held | 0.391 |
| worst | 1.235 |
| median | 0.236 |
| p999 | 0.294 |
| memory | 0.429 |

## The hypotheses

| | Claim | Per run: median [95 % interval] | Verdict |
| --- | --- | --- | --- |
| H1 | held C/A ≥ 1.1 | 2.251 [2.143, 2.302]; 1.857 [1.669, 2.836]; 2.581 [2.218, 3.004] | undetermined |
| H2 | held C/B ≥ 1.05 | 0.936 [0.869, 1.059]; 0.933 [0.625, 1.003]; 1.067 [1.012, 1.136] | undetermined |
| H3a | worst C/A ≤ 0.8 | 0.487 [0.283, 1.393]; 0.603 [0.496, 0.721]; 0.691 [0.573, 1.113] | undetermined |
| H3b | worst C/B ≤ 0.8 | 0.866 [0.730, 1.692]; 0.827 [0.669, 1.037]; 0.853 [0.466, 0.968] | undetermined |
| H4 | C: no deadline missed, no dropout, in any P2 round |  | refuted |
| H5 | C: no collector's event on the audio thread in any P2 probe |  | refuted |
| H6 | median C/A ≤ 0.9 | 0.440 [0.435, 0.470]; 0.470 [0.446, 0.476]; 0.457 [0.421, 0.470] | undetermined |
| H7 | median C/F ≤ 1.1 | 1.009 [0.996, 1.042]; 1.017 [0.998, 1.028]; 1.007 [0.987, 1.015] | undetermined |
| H8 | C's memory (4259840 B) ≤ 1.10 × A's (2359296 B) or A's + 64 KiB |  | refuted |
| H9 | C's lines (143) ≤ 1.25 × A's (102) |  | refuted |

Reported, not judged: C/B median quantum 1.007 [0.989, 1.030]; 0.994 [0.990, 1.007]; 0.993 [0.983, 1.004]; C/F worst quantum 0.851 [0.559, 0.995]; 0.961 [0.679, 1.229]; 0.886 [0.558, 0.987]; B/A voices held 2.290 [2.125, 2.507]; 2.317 [2.146, 2.829]; 2.369 [2.009, 2.970]; C/F voices held 0.989 [0.837, 1.201]; 0.865 [0.666, 1.070]; 1.121 [0.937, 1.332].

