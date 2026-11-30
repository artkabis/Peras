// The conversation of the spring of Mnemosyne (decision 0052, L3): the same
// for every version, generated from a seed by the garden's hash, lowbias32
// (Wellons, 2018), so that a run can be made again exactly. Its messages
// use every construct of the subset of docs/en/mnemosyne.md, and characters
// that must be escaped, and letters outside ASCII.

export function lowbias32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** A stream of draws from a seed. */
export class Draws {
  private n = 0;
  private readonly seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  next(): number {
    this.n += 1;
    return lowbias32((this.seed * 2654435761 + this.n * 40503) >>> 0);
  }
  below(k: number): number {
    return this.next() % k;
  }
  pick<T>(items: readonly T[]): T {
    const item = items[this.below(items.length)];
    if (item === undefined) throw new Error("no item");
    return item;
  }
}

const subjects = [
  "la mémoire d’un tableau",
  "un parcours de graphe",
  "la fenêtre visible",
  "un tri stable",
  "le ramasse-miettes",
  "une boucle chaude",
  "le flux de capteurs",
  "la grille des lucioles",
  "l’allocateur TLSF",
  "une table de hachage",
];
const verbs = ["Explique", "Mesure", "Compare", "Réécris", "Vérifie", "Résume"];
const words = [
  "la",
  "mesure",
  "donne",
  "une",
  "médiane",
  "stable",
  "sur",
  "chaque",
  "tour",
  "et",
  "l’intervalle",
  "reste",
  "étroit",
  "quand",
  "la",
  "machine",
  "ne",
  "fait",
  "rien",
  "d’autre",
  "pendant",
  "ce",
  "temps",
];
const idents = ["frame", "render", "xs", "len", "heap", "split", "median", "rounds"];

function sentence(d: Draws): string {
  const k = 6 + d.below(14);
  const out: string[] = [];
  for (let i = 0; i < k; i++) {
    const r = d.below(20);
    if (r === 0) out.push(`\`${d.pick(idents)}()\``);
    else if (r === 1) out.push(`**${d.pick(words)}**`);
    else if (r === 2) out.push(`${String(d.below(100))} < ${String(d.below(100))} & vrai`);
    else out.push(d.pick(words));
  }
  const s = out.join(" ");
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

function paragraph(d: Draws): string {
  const k = 1 + d.below(4);
  return Array.from({ length: k }, () => sentence(d)).join(" ");
}

function code(d: Draws): string {
  const k = 2 + d.below(6);
  const body = Array.from(
    { length: k },
    (_, i) =>
      `  let ${d.pick(idents)}${String(i)} = ${String(d.below(1000))} < ${String(d.below(1000))};`,
  );
  return ["```peras", `fn ${d.pick(idents)}() {`, ...body, "}", "```"].join("\n");
}

function table(d: Draws): string {
  const rows = 2 + d.below(5);
  const out = ["| Version | Médiane | Intervalle |", "| --- | ---: | --- |"];
  for (let i = 0; i < rows; i++) {
    out.push(
      `| ${d.pick(["A", "B", "C", "D", "E"])} | ${(0.8 + d.below(400) / 1000).toFixed(3)} | \`${String(d.below(9))}\` |`,
    );
  }
  return out.join("\n");
}

function list(d: Draws, numbered: boolean): string {
  const k = 2 + d.below(5);
  return Array.from(
    { length: k },
    (_, i) => `${numbered ? `${String(i + 1)}.` : "-"} ${sentence(d)}`,
  ).join("\n");
}

export interface Message {
  readonly who: "user" | "model";
  readonly text: string;
}

/** Message `i` of the conversation of `seed`: a question, then an answer. */
export function message(seed: number, i: number): Message {
  const d = new Draws(seed * 1000003 + i);
  if (i % 2 === 0) {
    return { who: "user", text: `${d.pick(verbs)} **${d.pick(subjects)}**, avec ses chiffres.` };
  }
  const blocks: string[] = [paragraph(d)];
  const extra = d.below(4);
  for (let b = 0; b < extra; b++) {
    const r = d.below(5);
    if (r === 0) blocks.push(code(d));
    else if (r === 1) blocks.push(table(d));
    else if (r === 2) blocks.push(list(d, false));
    else if (r === 3) blocks.push(list(d, true));
    else blocks.push(paragraph(d));
  }
  return { who: "model", text: blocks.join("\n\n") };
}

export function conversation(seed: number, n: number): Message[] {
  return Array.from({ length: n }, (_, i) => message(seed, i));
}
