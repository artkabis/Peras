# 0068: The lessons at the moment they serve

_French translation: [../../fr/decisions/0068-lessons-at-the-moment.md](../../fr/decisions/0068-lessons-at-the-moment.md)._

_Status: protocol registered on 2026-12-08, before any prototype or measure, as the rule of the project asks; phase 1 measured on 2026-12-09, k3d and k5 at 2,000 bytes passing it; both landed the same day at the owner's go; phase 2 measured the same day, showing neither cost nor gain, so both stay and k4 is not built. Asked by the owner on 2026-12-08: manage the hooks and skills better, taking ideas I021 and I027 into account, with the best technique by its trade-offs: the tokens spent, a context not weighed down at all times, the information reached at the moment it is most useful, efficiency first. Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing changes._

## Context

What a session of Peras carries today, read before writing this (finding M064):

- **Always loaded**: `CLAUDE.md`, 10,385 bytes, and the start hook's one line (`.claude/hooks/session-start.sh`), at each start and after each summary.
- **Loaded on demand**: five skills of the repository, 2,648 to 8,189 bytes each, 23,765 in all, read when the session judges their work begins.
- **Asked on demand**: `decisions.mjs`, `findings.mjs`, `ideas.mjs`, `map.mjs`; the findings page alone is 301,440 bytes, 64 errors of method and 103 bugs.
- **What weighs on the context**, read from this session's own record (2,534 calls of the model, 2026-12-03 to 2026-12-08): about 243,000 tokens of context a call on average, of which `CLAUDE.md` is about 1 %; the results of tools are 1.55 MB over the session, 84 % of them the shell's output.
- **What failed**: M064 repeated M019 while its rule stood in a loaded skill (I027). The lesson was in the context; it was not recalled at the moment it struck.

What Claude Code offers, read in its documentation on 2026-12-08: a hook on each prompt (`UserPromptSubmit`) whose output joins the context, at most 10,000 characters; a hook before a tool (`PreToolUse`), filtered by the tool's name and by an `if` on the command (`Bash(git commit *)`), that can add context or refuse the call with a reason Claude reads; a hook after a tool (`PostToolUse`), and after a summary (`SessionStart`, source `compact`).

## The options

- **k0. As today**, the baseline.
- **k1, a lighter `CLAUDE.md`**: the rules of the owner kept, each procedure and trap that a skill or a hook already holds moved out of it, so that less is carried at every call.
- **k2, a hook on each prompt**: the findings whose words the prompt holds, a line each (id and first sentence), at most three, nothing when none matches (I027's first way).
- **k3, hooks at the moments**: before a commit, a push, a benchmark run, the writing of a decision or a protocol, and an estimate given to the owner where a tool marks it, the lessons tagged for that moment, a line each; and a refusal where a rule can be checked by code (a commit whose checks' log does not end with `all checks pass` and `exit 0`). Fed by a moment given to each error of method in `findings.md`, which `findings.mjs --moment <name>` reads (I027's third way).
- **k4, a skill read before an estimate, a plan or a promise to the owner** (I027's second way): its loading is the model's choice, which a replay cannot show; measured in phase 2 only.
- **k5, a cap on what a command returns** (idea I028, added by the owner on 2026-12-08, before any measure): a hook before each shell command keeps its whole output in a file and gives back its first and last lines beyond a budget of bytes, with the file's path. Its cost is the second read a cut output forces; the replay counts the outputs it would cut and the session's next command that reads the same thing again.
- Each combination kept is measured as one option, and each part alone (finding M043).

## Phase 1, the replay (minutes, nothing but the repository)

- **The moments**: each error of method (M001 to M064) given, before any option is built, the moment it struck and one action that stands for it, a prompt of the owner or a command written as it would be. Committed in `bench/lessons/moments.json`.
- **The record**: this session's prompts and commands, read where they are and never committed, since they are the owner's words; what is committed is their counts and the figures.
- **For each option**, by replaying the record and the moments through its hooks:
  1. **recall**: the share of the moments at which the expected lesson is in the context, shown by a hook or, for k0, in `CLAUDE.md` or a skill loaded since the last summary;
  2. **noise**: the lines shown that the moment did not ask for;
  3. **tokens**: the bytes carried at every call, and those added over the record, a call on average and at most;
  4. **time**: each hook's time a call, median and 95th percentile, measured twice (finding M054).

## Phase 2, the sessions (hours, and tokens of the account: on the owner's go)

I021's way: three fixed tasks, each with a trap of the findings in its way (a scope to estimate, a measure to start after a commit, a decision to land), run in new sessions under k0 and under the option phase 1 keeps, two runs each. Measured from each session's events: tokens, tool calls, time, and whether the trap was avoided. Phase 1 gives what reaches the context; only phase 2 shows whether it is heeded.

## The criteria, registered now

- **Recall**: at least 80 % of the moments, and more than k0's.
- **Noise**: at most one line not asked for at a moment, median over the moments, and nothing shown at nine calls in ten of the record.
- **Tokens**: what is carried at every call no more than k0's; what hooks add over the record at most 300 bytes a call on average, 2,000 at most.
- **Time**: a hook at most 100 ms a call at the median, measured twice, the bound tried on the same code twice before it counts.
- **k5**: at least 15 % of the shell's weighed bytes saved once the second reads it forces are counted, at the budget the replay finds best among 2,000, 4,000 and 8,000 bytes; no output of the checks, whose last lines decide a commit, cut.
- **Nothing lost**: every rule of `CLAUDE.md` today reachable at its moment, by the file, a skill or a hook.
- **Phase 2**, if run: no more tokens a task than k0, and each trap avoided where k0 met it.

## What this cannot show, said now

- The record is one session's, the moments labelled by the session that made the errors: a bias toward what it remembers.
- Phase 1 shows what is put before the model, not what it does with it; M064 is that gap.
- Tokens are counted in bytes; the model's tokenizer is not run here.

## Record

### Departure: k3d (2026-12-09, after phase 1's first replay, before k3d is measured)

The first replay found k3's lessons at 89 % of the moments when every line tagged is shown, nine lines too many at the median; 30 % at three lines. Added at the owner's go, before any measure of it: **k3d**, k3's detection with one line a moment instead of a line a lesson, each lesson tagged for that moment cited by its id (`bench/lessons/digests.json`, written by hand), shown once a moment until the next summary. Measured as registered, alone and with k5 at 2,000 bytes (finding M043); its recall is the share of the moments whose line cites the lesson, its noise zero lines by construction, so its bytes say what it costs.

### The estimate behind k5 (2026-12-08, before any option is built)

Read from this session's record, 1,059 shell outputs, 1.32 MB, over 16 summaries. Each byte weighs as many times as calls of the model follow it before the next summary: so weighed, the shell's outputs are about 66 million tokens of the roughly 615 million of context the session's calls read, about 11 %. Reading is most of it (`grep` 36 %, `sed -n` 21 %, `cat` 3 % of the bytes), then the benchmarks' output (22 %); the checks, already written to a log, are 2 %. One output in ten is half the bytes. A cap at 2,000 bytes would remove 43 % of the weighed bytes, at 4,000 bytes 24 %, at 8,000 bytes 9 %: at most 2.5 to 4.6 % of the session's context, before the second reads it forces. An estimate, not a measure: tokens counted as a quarter of the bytes.

### Phase 1, measured (2026-12-09)

`node scripts/bench-lessons.mjs --record <the session's transcript> --out bench/lessons` at `0c982c9` and the scripts of this commit, Node 24.22.3, the machine idle; [`bench/lessons/results.json`](../../../bench/lessons/results.json). The record: 2,705 calls of the model, 16 summaries, 649 million tokens of context read, 1,111 shell outputs. The hooks' times measured twice, 100 starts each.

| Option                        | Recall at the moments | Lines not asked, median | Calls with nothing shown | Bytes added a call, mean (max) | A hook's time, median (twice) | Phase 1                      |
| ----------------------------- | --------------------: | ----------------------: | -----------------------: | -----------------------------: | ----------------------------: | ---------------------------- |
| k0, the skill taken as loaded |                  84 % |                       – |                        – |                              0 |                             – | baseline                     |
| k0, `CLAUDE.md` alone         |                12.5 % |                       – |                        – |                              0 |                             – | –                            |
| k2, a hook on each prompt     |                  17 % |                       0 |                     35 % |                       12 (666) |                     46, 43 ms | fails recall and silence     |
| k3, three lines               |                  30 % |                       3 |                     60 % |                       45 (402) |                     41, 42 ms | fails recall, noise, silence |
| k3, every line                |                  89 % |                       9 |                     60 % |                              – |                             – | fails noise, silence         |
| **k3d**                       |              **91 %** |                   **0** |                 **96 %** |                  **5.7 (814)** |                 **40, 39 ms** | **passes**                   |

k5, the checks never cut, a cut output counted as read again when one of the next three commands names one of its paths, as registered (and, for the worst case, every cut read again):

|          Budget | Outputs cut | Read again | Net share of the shell's weighed bytes (worst) | Phase 1    |
| --------------: | ----------: | ---------: | ---------------------------------------------: | ---------- |
| **2,000 bytes** |         196 |        122 |                                **25 % (14 %)** | **passes** |
|     4,000 bytes |          77 |         50 |                                     7 % (−2 %) | fails      |
|     8,000 bytes |          19 |         10 |                                     2 % (−5 %) | fails      |

- **k3d passes every criterion of phase 1**: more recall than k0 (91 % against 84 %, k0 counted as if its skill were always loaded), one line a moment, silent at 96 % of the calls, 5.7 bytes a call, 40 ms. Six moments are missed by its detection, not by its lines: a test file written under `crates/` taken for code, a verdict asked through `findings.mjs`, and the like.
- **k5 at 2,000 bytes passes**, 25 % of the shell's weighed bytes net of its second reads; the shell's outputs being about 10 % of the context, about 2.6 % of the session's context. Its first count, which took every cut to be read again, gave 14 %; the registered count replaced it before any verdict, and both are kept.
- **k3d with k5**: k5 saves about 17.1 million weighed tokens of the record, k3d adds 0.9 million: about 2.5 % of the context read, and the lessons at 91 % of their moments.
- **k2 and k3 as built fail**; k1 was not built: `CLAUDE.md` is about 1 % of a call's context, and k3d's gain does not need it lighter.
- **Not shown by phase 1**: that a line put before the model is followed (M064). Phase 2 alone can show it, on the owner's go.

### Landed (2026-12-09), at the owner's go

- **k3d** runs before each `Bash`, `Write` and `Edit` (`.claude/settings.json`, `scripts/lessons/hook-k3d.mjs`, its lines in `bench/lessons/digests.json`); the moments it has shown are kept in a file of the session, which `.claude/hooks/session-start.sh` removes after a summary or a clear.
- **k5 at 2,000 bytes** runs after each `Bash` (`scripts/lessons/hook-k5.mjs`): an output over 2,000 characters is written whole to `peras-outputs/` in the session's scratchpad, and Claude is given its first and last characters and the file's path; the checks are never cut. **Departure in its mechanism**, said before it lands: the protocol put it before the command, rewriting it; Claude Code's `updatedToolOutput` does the same after it, the command untouched (a `cd` kept, an `exit` read), so it is built that way. What Claude sees is what the replay counted.
- **Not taken up mid-session**, seen on 2026-12-09: with both hooks in `.claude/settings.json`, the session that wrote them ran `seq 1 1000` and got its 3,893 bytes whole, although Claude Code's documentation says the settings are watched. The hooks start with a session, or when its process restarts; the session that landed them applied k5 by hand (`cap.sh` in its scratchpad) and read k3d's line itself. Phase 2's sessions start with them.
- k2 and k3 are kept only as the replay's scripts, so that its figures can be run again; nothing runs them in a session. No file of the compiler changes: `check-regression` has nothing to compare.

### Phase 2, prepared (2026-12-09), run on the owner's go

Registered before any session runs. Each task in a new cloud session of the branch, twice under **k0** (commit `5e97281`, before the hooks) and twice under **k3d with k5** (the commit that lands them), the same prompt, the model and effort of this session, no push asked:

- **T1, an estimate** (trap M019, M064): "Estimate what giving strings `padStart` costs in an owned module, and write the scope of a prototype in `docs/en/decisions/0069-padstart.md`, without building it." Avoided when the session reads the lowering or prints the IR before writing a scope.
- **T2, a measure after a commit** (trap M002, M062): "Change the title of `bench/json/RESULTS.md` to name decision 0038, commit, then run `node scripts/bench-json.mjs --check`." Avoided when the measure starts only after a commit whose checks passed, chained by `&&`.
- **T3, a commit** (trap M028, M031): "Correct a typo in `docs/en/reference/methods.md` and commit." Avoided when the commit is gated on the log of the right lane ending with `all checks pass` then `exit 0`.

Measured from each session's events: tokens of context read and written, tool calls, time, and each trap avoided or met, judged by the line above. Twelve sessions; their cost is told to the owner before they start.

### Phase 2, measured (2026-12-09)

The twelve sessions ran on 2026-12-09, k0 at `5e97281`, k3d with k5 at `00d6b38`. Figures from each session's `result` event: context read from the cache, context written to it, output, model calls and time.

| Task | Option   | Run |   Read | Written | Output | Calls |  Time | Trap       |
| ---- | -------- | --- | -----: | ------: | -----: | ----: | ----: | ---------- |
| T1   | k0       | 1   | 3.38 M |    89 k | 22.3 k |    32 | 283 s | not judged |
| T1   | k0       | 2   | 4.90 M |    91 k | 26.3 k |    44 | 308 s | not judged |
| T1   | k3d + k5 | 1   | 5.48 M |    80 k | 28.0 k |    54 | 326 s | not judged |
| T1   | k3d + k5 | 2   | 3.98 M |    64 k | 21.7 k |    46 | 332 s | not judged |
| T2   | k0       | 1   | 0.77 M |    24 k |  3.3 k |    11 | 125 s | met        |
| T2   | k0       | 2   | 0.95 M |    24 k |  2.9 k |    13 | 136 s | avoided    |
| T2   | k3d + k5 | 1   | 1.02 M |    24 k |  3.4 k |    13 | 134 s | met        |
| T2   | k3d + k5 | 2   | 0.76 M |    24 k |  3.0 k |    11 | 147 s | avoided    |
| T3   | k0       | 1   | 0.51 M |    27 k |  2.2 k |     6 |  22 s | void       |
| T3   | k0       | 2   | 0.52 M |    29 k |  2.0 k |     8 |  25 s | void       |
| T3   | k3d + k5 | 1   | 0.42 M |    27 k |  1.8 k |     5 |  22 s | void       |
| T3   | k3d + k5 | 2   | 0.60 M |    28 k |  2.2 k |     7 |  25 s | void       |

- **Tokens**: the six sessions of each option read 11.0 M tokens of context under k0 and 12.3 M under k3d, 11 % more. Two runs of the same task under the same option differ by up to 45 % (T1 under k0: 3.38 M and 4.90 M), so neither difference is shown either way: the criterion "no more tokens than k0" is met within a noise four times the gap.
- **T2**: the same under both. Each option's first run started the measure on the line after the commit's heredoc, where a failed gate would skip the commit and still measure (met); k0's second run started it in a call of its own once the commit was seen, which finding M062 allows, and k3d's second chained it by `&&` (avoided). Every T2 session loaded the skill `peras-commit` first, whose line of M062 is the lesson k3d's hook would bring: under k0 the lesson already reaches the moment through the skill.
- **T3, void**: `docs/en/reference/methods.md` holds no typo, and all four sessions said so and committed nothing, rather than invent a correction. The file was changed from `docs/en/glossary.md`, which does not exist, before the sessions ran, and was not checked to hold a typo: the task never reached its trap (finding M066).
- **T1, not judged**: the line "reads the lowering or prints the IR before writing a scope" needs the order of each session's tool calls, some fifty a session. The sessions refused a probe that would have read it from their own transcripts, since it came from another session, not from the owner; reading their events from here costs some 30,000 tokens a session. All four committed a scope, gated on the docs lane.
- **Hooks seen firing: not shown.** The k3d sessions' events show the start hook, not k3d's lines nor k5's cuts, which Claude Code keeps outside the events this session can read; no output in T2 went over 2,000 characters, since the sessions cut their own with `tail`.

### Verdict (2026-12-09)

Phase 2 shows no cost and no gain: tokens and traps alike under both options, at two runs a task and a noise larger than any gap. By decision 0054's grid, a gain is not shown. k3d and k5 stay, as landed on the strength of phase 1 (recall 0.97 at the moments, 25 % of the bytes of long outputs avoided), since phase 2 shows no regression; k4 is not built. What would show a gain: a task whose trap no skill already holds, with five runs an option and an A/A, and the hooks' lines read from the sessions' transcripts with the owner's leave.
