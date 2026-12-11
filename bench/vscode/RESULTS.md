# Decision 0061, measured

Run on 2026-12-11 at commit `af9f5dd` by `node scripts/bench-vscode.mjs`, the three options built: A, the extension asking `perasc serve`; B, `crates/perasc-lsp`, a language server in Rust, the extension its client (removed once not chosen, in git at `af9f5dd`); C, the grammar alone (`none`). Highlighting read three ways: P1a, the script's own reading; P1b, VS Code's TextMate engine; P1c, shiki's JavaScript engine (P1b and P1c removed once not chosen). Raw rounds in [results.json](results.json). The verdict is in [decision 0061](../../docs/en/decisions/0061-an-open-editor-extension.md).

Machine: Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores; Node v24.22.3; VS Code 1.150.0 under xvfb-run; 21 rounds; perasc and perasc-lsp built for release.

### 6. The answers through the extension

- A, perasc serve: 50 of 50 right.
- B, perasc-lsp: 50 of 50 right.

### 5. Highlighting: the grammar's class against the lexer's

| Reading                        | Tokens | Mismatches |    Time | Needs              |
| ------------------------------ | -----: | ---------: | ------: | ------------------ |
| P1a, this script               | 127603 |          0 |   0.3 s | nothing            |
| P1b, VS Code                   | 127603 |          0 | 157.2 s | VS Code downloaded |
| P1c, shiki's JavaScript engine | 127603 |          0 |   0.3 s | shiki              |

### 1. A keystroke to the error drawn

| File               | A, serve | B, perasc-lsp |  A again | perasc check |                 B/A |     A again/A (A/A) |             A/check |
| ------------------ | -------: | ------------: | -------: | -----------: | ------------------: | ------------------: | ------------------: |
| 1-pond-bands.peras | 47.39 ms |      60.58 ms | 47.08 ms |     14.67 ms | 1.118 (0.321–1.294) | 0.995 (0.927–1.050) | 3.321 (2.981–3.499) |
| 2-pond-bands.peras | 47.61 ms |      58.73 ms | 46.55 ms |     14.78 ms | 1.123 (1.028–1.290) | 0.973 (0.786–1.017) | 3.147 (3.070–3.507) |
| 3-pond-floor.peras | 48.21 ms |      50.28 ms | 48.65 ms |     13.13 ms | 1.045 (0.908–1.086) | 1.013 (0.954–1.075) | 3.768 (3.546–3.984) |

### 2. CPU: 60 s typed, then 10 s at rest

| Option      | Keystrokes | Typing: host | Typing: backend | Rest: host | Rest: backend |
| ----------- | ---------: | -----------: | --------------: | ---------: | ------------: |
| serve       |        391 |      2040 ms |         2400 ms |      20 ms |          0 ms |
| lsp         |        391 |      1510 ms |         2590 ms |      20 ms |          0 ms |
| none        |        392 |       700 ms |            0 ms |      20 ms |          0 ms |
| serve again |        392 |      1340 ms |         2250 ms |      10 ms |          0 ms |

### 3. Memory with six files open, and bytes

| Option      | Extension host | Backend |  Together |
| ----------- | -------------: | ------: | --------: |
| serve       |      221.6 MiB | 6.3 MiB | 227.8 MiB |
| lsp         |      223.3 MiB | 8.8 MiB | 232.1 MiB |
| none        |      224.5 MiB | 0.0 MiB | 224.5 MiB |
| serve again |      224.1 MiB | 6.3 MiB | 230.4 MiB |

- The .vsix of A and B: 44 KiB (45448 bytes); of C, the grammar alone: 30 KiB (31196 bytes).
- B's binary, perasc-lsp, beside perasc: 601 KiB (615304 bytes); perasc: 5094 KiB.
