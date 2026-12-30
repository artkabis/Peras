# 0055: The method of the tests

_French translation: [../../fr/decisions/0055-method-of-the-tests.md](../../fr/decisions/0055-method-of-the-tests.md)._

_Status: **open**: the first part of its baseline is measured (`bench/tests-method`), the rest and the targets are to come. Protocol of the baseline registered on 2026-11-30, before any measure; its definitions tried on a first version (finding M003). Asked by the owner on 2026-11-30: can the tests and their rigour reach a measured level of stability and safety. As decision 0054 for the benchmarks: first what the tests are worth, measured; then targets, registered before any change; then each change, measured against the baseline._

## Context

What the repository has, counted on 2026-11-30 at `f0e4de3`:

- about 354 Rust tests in the crates and 30 files of tests; 131 files of UI tests; 46 JavaScript test files; 151 end-to-end tests in 38 files, 34 s here;
- the differential test (`crates/perasc-driver/tests/differential.rs`), four ways, 150 seeds in the CI, 2,000 by hand; its generator assembles 66 shapes of statement written by hand;
- three fuzz targets (`fuzz/fuzz_targets`: `lex`, `parse`, `pipeline`), 60 minutes every night;
- the release verifier of the IR, the debug allocator;
- mutations made by hand, three to five for each optimization (finding M015), twice found passing where the tests had a gap (findings M027, and decision 0051's two).

What is not measured: how many faults the tests would catch; which code no test runs; what each step of the checks costs (about 30 minutes a commit in this session, documentation commits included); how often a test fails without a fault (findings F106 and F226 found two races); what the generator can reach.

## The baseline, registered now

Each measure by a committed script or command, its output kept in `bench/tests-method/` with the commit and the machine (decision 0054, C1).

1. **Strength, by mutation** (Just, Jalali, Inozemtseva, Ernst, Holmes and Fraser, _Are Mutants a Valid Substitute for Real Faults in Software Testing?_, FSE 2014: a test suite's mutation score is correlated with the real faults it detects). `cargo mutants` 27.1.0, installed in the container from crates.io, a Rust tool the rule allows and no dependency of the repository. For `perasc-syntax`, `perasc-check`, `perasc-ir`, `perasc-codegen-wasm` and `perasc-codegen-js`, a systematic sample of one mutant in ten (`--shard 0/10`), 756 of the 7,533 they hold: sampling at random keeps the score's meaning at a fraction of its cost (Zhang, Gligoric, Marinov and Khurshid, _Operator-Based and Random Mutant Selection: Better Together_, ASE 2013). Each mutant tested by its crate's own tests; the mutants of `perasc-ir` and `perasc-codegen-wasm` that survive, tested again by the whole workspace's tests (`--test-workspace=true --iterate`), since the differential test lives in `perasc-driver`. The score is caught over caught and missed, with its 95 % Wilson interval; unviable mutants and timeouts reported apart. Each surviving mutant is listed: it is a place no test reaches.
2. **Coverage**: `cargo llvm-cov` 0.9.2, with the `llvm-tools` component, `--workspace`, the lines and regions each crate's tests run. Coverage says what runs, not what is checked: it is reported beside the mutation score, never in its place.
3. **Cost**: `scripts/time-checks.mjs`, every step of the checks a commit runs, in order, the cache warm, twice; each step's wall time.
4. **Stability**: the end-to-end suite run 20 times in a row, the release compiler built once before; each failure kept with its log. A test that fails once is a race until proven otherwise (`CLAUDE.md`), recorded as a finding; none is skipped or quarantined.
5. **The generator's reach**: `generator_reach`, an ignored test of `differential.rs` run on demand, counts the kinds of IR (each statement, expression and operator, numbers read as one kind) that 2,000 seeds produce, written and optimized, against those the repository's modules produce; the kinds missed are listed.

Nothing that uses the processor runs during measure 3 (finding M032); measures 1, 2, 4 and 5 time nothing that a verdict rests on, and run one after the other.

## What follows the baseline, said now

From the baseline, before any change, an amendment registers the targets and the date they are judged: a mutation score for each crate, the kinds the generator must reach, the share of end-to-end runs allowed to fail (zero, any failure being a finding), and the time the checks may take. Then each change, each measured against the baseline by the same scripts:

- **a generator from the grammar and the types of Peras**, beside the 66 shapes: random typed programs, as Csmith does for C (Yang, Chen, Eide and Regehr, _Finding and Understanding Bugs in C Compilers_, PLDI 2011), and programs equivalent modulo their inputs (Le, Afshari and Su, _Compiler Validation via Equivalence Modulo Inputs_, PLDI 2014);
- **a second oracle for lowering**: the same generated programs built as a managed module and as an owned one, two compilations of one source, their results compared (finding M026);
- **seeds that move**: a nightly run of the differential test whose seeds start at the date, on a budget of time, every seed that fails kept as a test;
- **stability followed**: the end-to-end suite run several times every night, its failures counted;
- **the checks' cost**, if the baseline shows a step that dominates: a change proposed to the owner, who decides, the CI's checks never reduced.

Not proposed, said now: translation validation of the optimizations (Necula, _Translation Validation for an Optimizing Compiler_, PLDI 2000; Lopes, Lee, Hur, Liu and Regehr, _Alive2_, PLDI 2021), the state of the art, needs an SMT solver; the ones that are mature are written in C++, which the rule of the dependencies forbids.

## What this cannot show, said now

A mutation score measures the tests against the faults a tool injects, not against the faults a person makes; a sample of one in ten gives the score within its interval, not each mutant. Coverage counts what runs. Twenty runs find a race that fails often, not one that fails once in a thousand. The references were not checked against their publishers in this session, whose network could not reach them: they are checked before being quoted elsewhere.

## Record

_To come: the baseline, then the targets._
