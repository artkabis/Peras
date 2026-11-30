// Decision 0055: the mutation score of each crate, from the outcome files
// cargo-mutants wrote, copied to bench/tests-method/mutants/<crate> (the
// crate's own tests) and bench/tests-method/mutants-workspace/<crate> (its
// survivors tested again by the whole workspace's tests).
//
// A score is caught over caught and missed, with its 95 % Wilson interval;
// timeouts and unviable mutants are counted apart. The workspace's outcomes
// are read only for the survivors of the crate's own pass: a mutant whose
// name another shares, tested again by the regex that selects survivors,
// is left out.
//
// Usage: node scripts/mutation-score.mjs [--json file]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const base = join(root, "bench", "tests-method");
const crates = [
  "perasc-syntax",
  "perasc-check",
  "perasc-ir",
  "perasc-codegen-wasm",
  "perasc-codegen-js",
];
const at = process.argv.indexOf("--json");
const out = at > 0 ? process.argv[at + 1] : undefined;

/** @param {string} dir @param {string} kind @returns {string[]} */
function names(dir, kind) {
  const file = join(dir, `${kind}.txt`);
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "");
}

/** Wilson's interval at 95 %. @param {number} k @param {number} n @returns {[number, number]} */
function wilson(k, n) {
  if (n === 0) return [Number.NaN, Number.NaN];
  const z = 1.959964;
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [c - h, c + h];
}

/** @param {number} x */
const pct = (x) => `${(100 * x).toFixed(1)} %`;

/** @type {Record<string, unknown>} */
const result = {};
const lines = [
  "| Crate | Sample | Unviable | Own tests: caught / missed (timeouts) | Own score (95 %) | Workspace: caught / missed (timeouts) | Workspace score (95 %) |",
  "| --- | ---: | ---: | --- | --- | --- | --- |",
];
for (const crate of crates) {
  const own = join(base, "mutants", crate);
  const ws = join(base, "mutants-workspace", crate);
  const caught = names(own, "caught");
  const missed = names(own, "missed");
  const timeout = names(own, "timeout");
  const unviable = names(own, "unviable");
  const survivors = new Set([...missed, ...timeout]);
  const wsCaught = names(ws, "caught").filter((n) => survivors.has(n));
  const wsMissed = names(ws, "missed").filter((n) => survivors.has(n));
  const wsTimeout = names(ws, "timeout").filter((n) => survivors.has(n));
  const tested = existsSync(join(ws, "outcomes.json"));
  const ownScore = caught.length / (caught.length + missed.length);
  const allCaught = caught.length + wsCaught.length;
  const wsScore = allCaught / (allCaught + wsMissed.length);
  const [ol, oh] = wilson(caught.length, caught.length + missed.length);
  const [wl, wh] = wilson(allCaught, allCaught + wsMissed.length);
  const sample = caught.length + missed.length + timeout.length + unviable.length;
  result[crate] = {
    sample,
    unviable: unviable.length,
    own: {
      caught: caught.length,
      missed: missed.length,
      timeout: timeout.length,
      score: ownScore,
      interval95: [ol, oh],
    },
    workspace: tested
      ? {
          caught: allCaught,
          missed: wsMissed.length,
          timeout: wsTimeout.length,
          score: wsScore,
          interval95: [wl, wh],
          missedNames: wsMissed,
        }
      : null,
  };
  lines.push(
    `| ${crate} | ${String(sample)} | ${String(unviable.length)} | ${String(caught.length)} / ${String(missed.length)} (${String(timeout.length)}) | ${pct(ownScore)} (${pct(ol)} to ${pct(oh)}) | ${tested ? `${String(allCaught)} / ${String(wsMissed.length)} (${String(wsTimeout.length)})` : "not run"} | ${tested ? `${pct(wsScore)} (${pct(wl)} to ${pct(wh)})` : "–"} |`,
  );
}
console.log(lines.join("\n"));
if (out !== undefined) writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`);
