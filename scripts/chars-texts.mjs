// The texts of decision 0056's benchmarks, drawn from a seed: W1's CSV, in
// printable ASCII; W2's French and code mixed, letters outside ASCII and
// emoji included; W3's Peras source, from the files given. Shared by
// scripts/bench-chars.mjs and scripts/bench-chars-options.mjs.

import { draws } from "./stats.mjs";

const NAMES = ["alba", "brune", "cedre", "dune", "erable", "fjord", "givre", "houle"];
const CITIES = ["Lyon", "Brest", "Arles", "Nancy", "Laval", "Dax", "Sens", "Vire"];
const WORDS = [
  "été",
  "forêt",
  "garçon",
  "naïve",
  "cœur",
  "œuvre",
  "âme",
  "noël",
  "Éloïse",
  "ÀÇÉÈ",
  "maïs",
  "ÿ",
];
const CODE = ["let x = 42;", "fn f(a: i32)", "xs[i] += 1", "{ return 0; }", "a == b"];
const EMOJI = ["🌊", "✨", "🦉", "🌿", "☕"];
const MARKS = ["&", "<", ">", '"', "*", "a & b", "x < y"];

/**
 * W1 to W4's texts of about `bytes` UTF-16 units, drawn from seed 56 in
 * this order, W3's cut from `sources` repeated; W4's inline Markdown last,
 * so that the others are the same as before it.
 * @param {number} bytes
 * @param {string} sources
 * @returns {{ csv: string, text: string, source: string, markdown: string }}
 */
export function texts(bytes, sources) {
  const draw = draws(56);
  /** @param {readonly string[]} xs */
  const pick = (xs) => xs[Math.floor(draw() * xs.length)] ?? "";
  let csv = "";
  for (let id = 1; csv.length < bytes; id++)
    csv += `${String(id)},${pick(NAMES)},${pick(CITIES)},${(draw() * 1e4).toFixed(2)}\n`;
  let text = "";
  while (text.length < bytes) {
    const r = draw();
    text +=
      r < 0.5
        ? pick(WORDS)
        : r < 0.8
          ? pick(CODE)
          : r < 0.9
            ? pick(EMOJI)
            : String(Math.floor(draw() * 1000));
    text += draw() < 0.1 ? "\n" : " ";
  }
  let source = "";
  while (source.length < bytes) source += sources;
  source = source.slice(0, bytes);
  let markdown = "";
  while (markdown.length < bytes) {
    const r = draw();
    markdown +=
      r < 0.4
        ? pick(WORDS)
        : r < 0.6
          ? pick(CODE)
          : r < 0.7
            ? pick(EMOJI)
            : r < 0.82
              ? "`"
              : r < 0.92
                ? "**"
                : pick(MARKS);
    markdown += draw() < 0.5 ? " " : "";
  }
  return { csv, text, source, markdown };
}
