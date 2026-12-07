---
name: peras-measure
description: Measure in Peras - protocols, benchmarks, A/B, floors, noise, verdicts, and the traps of every study so far. Load before registering a protocol, running a benchmark or an A/B, building a prototype or a floor, or giving any figure or verdict.
---

# Measuring in Peras

The rules are in `CLAUDE.md`: only a measure that meets decision 0054's lines G1 to G8 counts; a public claim also needs G9 and G10. These are the traps already fallen into, each a finding of `docs/en/findings.md` (`node scripts/findings.mjs <id or words>` gives its line).

- **Read the code before a design says what the compiler does**: a step planned on a cost not read (M019), a decision that claimed a pass that does not exist (M020).
- **Register the protocol before any measure**, and test its definitions against a first version before registering: two rules that disagree are found by code, not by reading (M003).
- **A value that could not be measured makes a verdict undetermined**, never a hypothesis that holds (M001).
- **Check every competitor against the rules of the project** before naming it in a protocol (M004).
- **Search the repository for a competitor before saying it cannot be measured** (M049): `package.json`, the lockfile, `scripts/` and `bench/`; decision 0053 called AssemblyScript citable only, while `scripts/bench-browser.mjs` had measured it since 2026-11-10.
- **A public claim names its measure, its date and its programs, and says no more than they show** (M050): the README said Peras runs at Rust's speed from eight kernels, where whole programs give 0.79 to 1.11; a claim found wrong is corrected the day it is found, and a rule is written with the check that enforces it (decision 0054).
- **Count alike**: what is left out of one version's count is left out of every version's (M006).
- **Name the build of every version a protocol measures**, and pass it explicitly: decision 0029 compared a debug managed module with TypeScript, 4.04 times its time where production gives 2.62 (M029).
- **Compare runs by their ratios, never by their milliseconds**: a new session may get another processor; read the machine in each `results.json` (M016).
- **Decide a change by an A/B in one process, not by two profiles**: the machine drifts within a session; `node scripts/ab-data.mjs <ref>` alternates both compilers and takes the ratio round by round (M017).
- **`check-regression` takes an option as an argument**, `node scripts/check-regression.mjs <ref> PERAS_PROTO_X=v`: it unsets every `PERAS_PROTO_*` of its environment, and one given there measures nothing; read the first line of its report, which names the options (M039).
- **Measure an option's floor before building it** (the owner, 2026-11-25, M041): a program written by hand with the layout and the work the option would have the compiler produce gives its least cost in minutes; when that floor already fails the criteria, the option is not built, and the decision records the floor as its measure. Arenas and pools failed on a memory their layout showed before any prototype.
- **Measure the noise in every protocol** (M042): an A/A control, a module timed against itself in the same rounds, and the compiler's time measured twice; a threshold inside that noise decides nothing, and the protocol says so. A module identical to the reference gave 1.025, and p1's compiler 1.025 then 1.056 for the same code.
- **A floor built by adding a cost to another language is checked against what the engine already does** (M046): F229 made Rust read each array's length at every access, which V8 keeps out of Peras's loops itself, as `bounds.rs` had written; the floor promised 0.89 and decision 0049 measured 0.985. Prefer a floor measured by removing from Peras.
- **A floor is measured again in the decision's own rounds, beside the options** (M048): F229's 0.927, measured in another session on another processor, was 0.969 in decision 0051's rounds, and the margin its criterion relied on was gone; keep a floor's source in the repository (`bench/frame/plasma-floor.peras`), never in a scratchpad.
- **A version measured is checked to do its work in the page measured** (M051): decision 0052 timed E for 21 rounds while its worker never received the conversation, an empty page of 58 nodes; the same HTML had been checked in Node only. Read what each version put in the page (its nodes, its text) before a verdict, and make the harness fail a journey that does not show its work rather than time it.
- **A criterion is written against what the user does without the option** (M053): decision 0057 compared MCP with `perasc serve`, which no agent uses, at a tenth of a millisecond, and the option a hundred times faster than an agent's shell failed it; name the baseline a user has, and give the unit they meet beside the ratio.
- **A bound is tried on the same code twice before it is registered** (M054): decision 0057's 1 ms bound sat inside `format`'s own noise of two to three milliseconds, and the same code passed in one run and failed in the next; a criterion that can fail an option against itself decides nothing.
- **A run bounds every call it makes, its checks too, and says where it is** (M055): decision 0056's series checked every version at 10⁶ before its timing, where the rule that bounded slow versions did not reach, and two runs were stopped with nothing written, one given a wrong cause by estimate; a cause not seen is said to be an estimate.
- **A way to reach a string's characters is judged on a program that copies text** (M056): W1 to W3 only read and passed options that could not cut text alike in both modes; W4, which cuts, found it.
- **Two changes made together are measured apart** (M043): each alone and both, when an option combines them; p4's check made once and its walk without an array were not, so neither can be credited with its gain (M013).
- **A protocol bounds memory as a ratio and in bytes**, at most 1.10 times or one page of 64 KiB more, and counts a module identical to the reference's at 1.000: a ratio alone made a fixed cost five times a one-page program's memory, and noise failed an identical module (M037).
- **Format, lint and commit before a measure**, so that the run is at a known commit; a run started on code that changes afterwards is stopped and run again (M002).
- **Nothing that uses the processor during a measure**: no build, no test. Write, read, plan. And nothing written in the repository while the checks run: they would check a tree that is no commit; write in the scratchpad (M032).
- **A build that reuses a cache must prove it rebuilt what changed.** Old sources extracted with their commit dates look older than the cache and are not recompiled; extract them dated now, or give each its own target (M009).
- **A flawed run is kept with its flaw**, archived, and its correction listed as a departure from the protocol.
