---
name: peras-decision
description: Write or land a decision of Peras (docs/*/decisions/NNNN-*.md) - number, protocol, English then French, READMEs, check-regression, findings. Load before registering a protocol, before a decision lands, and before saying a step of a plan is done.
---

# A decision of Peras

The rules are in `CLAUDE.md` (options compared by measure, every decision an improvement, a cost accepted is an open finding, decision 0054's grid). Measures follow the skill `peras-measure`.

## The procedure

1. Ask what is known before writing: `node scripts/decisions.mjs <words>` (the decisions' verdicts), `node scripts/findings.mjs <words>` (the open findings), `node scripts/map.mjs` (where the code is). Read the code the design relies on (M019, M020) and search the repository for every competitor (M049).
2. The number is the next free one: `ls docs/en/decisions | tail -1`.
3. Write `docs/en/decisions/NNNN-<slug>.md` first, then `docs/fr/` with the same file name; each opens with its title, the link to the other language and a `_Status: …_` line (`_Statut : …_`), which `decisions.mjs` reads. While the decision leaves something to do, that line opens by **open** (**ouverte**) and says what; `decisions.mjs --check` fails otherwise (M130).
4. A protocol is registered, committed, before any prototype or measure: options (those not chosen included), the baseline a user has without it (M053), the criteria on the four axes, noise and bounds; and, for each option that touches the compiler, a budget of bytes for `perasc`, estimated by building a skeleton of it (M069), never by counting lines (M078). Each prototype commit is weighed against its budget (`node scripts/check-compiler-size.mjs`, and `size.mjs` at each release build); an option over its budget stops and is measured piece by piece (M013) before it goes on, and its excess is said in the decision.
5. Link it from `README.md` and `README.fr.md`, its benchmark from both bench READMEs (`scripts/check-readme.mjs` fails otherwise).
6. Before it lands: `node scripts/check-regression.mjs <the commit before it>` (an option as an argument, M039), and its result written in the decision. It compares the modules' bytes and the compiler's time, never the programs' time: when it says that a module changed, or the runtime did, `node scripts/bench-history.mjs --against <the commit before it>` times 17 programs by both compilers in one page, and fails on one slower by over 5 % (M111).
7. A growth accepted is an open finding (F231's rule); an option not chosen is removed from the compiler the day the decision lands, its figures kept, with the code only it kept alive (F328: eleven options left in place cost 42,072 bytes, not the 9,296 their switches alone weighed). Its measure script builds it with perasc at the last commit that held it, as `scripts/proto-compiler.mjs` does; never keep a `PERAS_PROTO_*` for a script.
8. Commit with the skill `peras-commit`.

## Traps already fallen into

- **A decision lands in the READMEs too**: linked from `README.md` and `README.fr.md`, its benchmark named in both bench READMEs, and the status of `README.md` said again when it changes what Peras can do; `pnpm run check` fails otherwise (`scripts/check-readme.mjs`, M040).
- **A decision that lands updates every page that said it was missing** (M070): search `README.md`, `agents/today.md`, `docs/en/architecture.md`, `docs/en/guide/` and `docs/en/reference/` for `planned`, `not yet`, `next` and `E0900` on what it closes; managed modules, SIMD loops and the playground were still "planned" there long after they landed. Figures those pages quote are run again, never edited by hand.
- **A decision that answers a finding updates that finding's status in the commit where it lands** (M058): F229 kept "a decision on the checks first, its floor 0.85" a week after decisions 0049 and 0051 had measured both its levers, and the owner was told to start there; before recommending a finding as work, ask `node scripts/decisions.mjs --body <its id>`. Search its id in `scripts/` and `bench/` too: a check may expect the bug (M105).
- **A prototype's scope and cost are said after its programs' IR is read** (M064): decision 0066's departure for h2 promised hours of work on strings kept as `externref`, and the IR, printed afterwards (`perasc_driver::compile_ir`, then `perasc_ir::optimize`), had no place for one: two to four sessions. Print the IR of the programs a prototype changes, unoptimized and optimized, before registering what it covers or telling the owner what it costs.
- **A step of a plan meets the plan's criteria too**: before saying it landed, read the criteria of the decision that orders it, not only its own; decision 0021's roadmap was missed three times (M025).
