---
name: peras-compiler
description: Change the Peras compiler or its runtime (crates/, lowering, passes, code generation, allocators) - the traps already fallen into and the tests a change must pass. Load before editing any crate, adding an operation or a type, or claiming what Peras can do.
---

# Changing the compiler

`node scripts/map.mjs` says where each part is; `node scripts/gaps.mjs` what a TypeScript developer still misses, asked of the compiler. A change that closes a gap moves its probe and updates `agents/today.md`, or `scripts/checks.sh` fails. What a program can rely on today is in `agents/today.md`; read it before writing Peras or saying what it can do. An optimization passes the differential test (`crates/perasc-driver/tests/differential.rs`) with `PERAS_DIFFERENTIAL_SEEDS=2000`, and fails it when broken on purpose (M015).

## Traps already fallen into

- **A lowering never drops a statement in silence**: a path it cannot build reports E0900. A write through an `Rc` returned with nothing written and nothing said, `w()` gave 3 (F016); then a step and a field of an `Rc` an element holds (F018). When a new kind of place is added, read every `else { return; }` of the paths that write: assignment, step, element, method.
- **A script that writes text goes in a quoted heredoc** (`<<'EOF'`), never `<<EOF`: unquoted, the shell runs each `` `…` `` of the text as a command and writes what it prints; two lines of the roadmap lost their code that way, `.apeiron` and `parallel for` gone (M044).
- **Edit by exact, unique replacements.** Never replace a slice between two markers: one script deleted every function between `keep_before` and the end of a file. After a scripted edit, `git diff --stat` and a build.
- **The release verifier is right until proven otherwise.** When it refuses code, reduce the case to a few lines, add it as a test that fails, then fix the lowering (F001, F002).
- **A test that passes here and fails in CI is a race until proven otherwise.** Reproduce it by changing the timing (a smaller or larger workload), trace the messages, and make the code wait for an explicit signal rather than raising a timeout (F106).
- **Profile by removing, not by guessing.** A profile that adds steps one at a time can blame the step added when the cost is in what it forces (F201: `parseI32` blamed, the copies of a stored `split` guilty). Compare variants that differ by one thing, and check that an optimization is taken before crediting it with a gain. A variant that removes a step and its calls together blames the step for the calls' cost (M013).
- **The end-to-end tests use `target/release/perasc`**: `cargo build --release -p perasc` before `pnpm run e2e`, or they test the compiler as it was (M018).
- **A round trip can hide a difference**: a test that compares what a module gives back passes through the loader both ways; compare what the module computes from each input too (F217).
- **A mutation must reach what it tests** (M024): a change of the lowering alone does nothing where the checker decides, and a change of both is caught by the checker first. Put the mutation where the rule is, and see the test fail. A mutation that passes is first a gap in the tests: widen the program until it reaches the rule; doing so found a bug (M027, F013).
- **The differential test sees the passes after lowering, not lowering itself** (M026): its oracle is the lowered IR, interpreted. A mutation of the lowering passes it; one of the generator or of the interpreter fails it. What lowering computes is held by the end-to-end tests against the managed module.
- **An optimization passes the differential test before it lands** (`crates/perasc-driver/tests/differential.rs`): once with `PERAS_DIFFERENTIAL_SEEDS=2000`, and once with the optimization broken on purpose, to see the test fail (M015). Extend its generator with what the optimization touches.
- **A prototype of the runtime is tested with its own runtime, and twice**: the differential test linked TLSF as it is, and ran nothing of decision 0043's arena (M034); a prototype that keeps state between calls is called twice on one instance, with a program that reaches that state, and compared with the reference (M035).
- **"Not assigned" is not "unchanged"** (M047): a string, an array or a map changes in place through a loan, `k += "b"`; a pass that relies on a local staying the same checks that nothing names it, not only that nothing assigns it.
- **A new operation or element type is looked for wherever its neighbours are matched**: `grep` every `BinOp::Div`, every `Elem::`, every size the runtime tests. An unsigned division was taken for one that cannot stop the program (F008), bytes for lanes of four (F007), and `reverse()` knew no element of two bytes (F009).
- **A pass over the text the compiler writes reads each text once** (F320): `used_helpers` tried every helper's name in every helper kept, a time that grows with the square of the helpers; decision 0065's six helpers more made each module 0.45 ms slower to compile and `check-regression` read 1.04 to 1.06. When the glue grows, time what walks it.
- **Write Peras as a user would before claiming what it can do.** The frictions found that way go to the findings, with the diagnostic as evidence.
