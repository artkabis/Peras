// The third scene: the spring of Mnemosyne (decision 0052, L3). It replays
// the median round of each version of the run recorded in
// bench/mnemosyne/scene.json, written by scripts/bench-mnemosyne.mjs, never
// an invented value; its sentences are computed from the rounds and their
// intervals. Image and sound follow one clock, the AudioContext's, so that a
// stone is heard when it falls. Every sound is synthesized, its noise drawn
// from lowbias32. The page where a visitor runs the journey on their own
// machine is examples/mnemosyne.
import { conversation } from "../../mnemosyne/src/conversation.ts";
import { render } from "../../mnemosyne/src/markdown.ts";
import data from "../../../bench/mnemosyne/scene.json";

export interface Interval {
  m: number;
  lo: number;
  hi: number;
}
interface Pick {
  round: number;
  usable: number;
  readable: number;
  tasks: number[][];
  windows: number[][];
  climbTasks: number[][];
  frames: number[];
  busyClimb: number;
  stats: Record<string, Interval | undefined>;
}
interface Size {
  pick: Record<string, Pick | undefined>;
  aa: Interval;
  ca: Interval;
  ed: Interval;
  workerED: Interval;
  readableED: Interval;
}
export interface Scene {
  commit: string;
  machine: string;
  chromium: string;
  node: string;
  sizes: number[];
  climb: number;
  rounds: number;
  bySize: Record<string, Size | undefined>;
  exponents: Record<string, Interval | undefined>;
  h10: { C: Interval; D: Interval };
}

export const recorded = data as Scene;
const IDS = ["A", "B", "C", "D", "E"] as const;
type Id = (typeof IDS)[number];
const NOTE: Record<Id, number> = { A: 146.83, B: 220.0, C: 293.66, D: 369.99, E: 659.25 };
const PAN: Record<Id, number> = { A: -0.6, B: -0.3, C: 0, D: 0.3, E: 0.6 };
const none: Interval = { m: Number.NaN, lo: Number.NaN, hi: Number.NaN };

/** A verdict: held, not held, or not shown when its interval straddles the threshold. */
export type Verdict = boolean | null;

/** The three verdicts, as decision 0052 registered them, from the recorded rounds. */
export function verdicts(s: Scene): { h9: Verdict; h10: Verdict; h11: Verdict; tie: boolean } {
  const at = s.bySize[String(s.climb)];
  const eA = s.exponents.A ?? none;
  const eC = s.exponents.C ?? none;
  const ca = at?.ca ?? none;
  const clauses: [boolean, boolean][] = [
    [ca.hi < 0.5, ca.lo >= 0.5],
    [eC.hi < 0.2, eC.lo >= 0.2],
    [eA.lo > 0.8, eA.hi <= 0.8],
  ];
  const h9 = clauses.every(([ok]) => ok) ? true : clauses.some(([, no]) => no) ? false : null;
  const h10 = s.h10.C.hi === 0 ? null : s.h10.D.hi <= 0.5 * s.h10.C.lo;
  const w = at?.workerED ?? none;
  const h11 = w.hi <= 0.9 ? true : w.lo > 0.9 ? false : null;
  const aa = at?.aa ?? none;
  const noise = Math.max(aa.hi - 1, 1 - aa.lo);
  const ed = at?.ed ?? none;
  return { h9, h10, h11, tie: ed.hi >= 1 - noise && ed.lo <= 1 + noise };
}

const T = {
  en: {
    title: "The spring of Mnemosyne",
    question: "How long before one can speak?",
    lead: "A long conversation with an AI opens five ways in Chromium, measured by the repository. Each lane replays the round whose opening is the median of its rounds; the figures beneath are the medians of all of them.",
    translation: "“You will find another: from the lake of Memory, cold water flowing.”",
    cite: "Gold tablet of Petelia, 4th century BC. Greek given from memory, to be checked against Bernabé, OF 476; the project’s translation.",
    messages: "messages",
    play: "See and hear",
    mute: "See without sound",
    names: {
      A: ["All at once", "every message parsed and placed"],
      B: ["The browser forgets", "A + content-visibility"],
      C: ["A window", "only the messages in view"],
      D: ["The reading aside", "C + parsing in a JavaScript worker"],
      E: ["The reading in Peras", "D, the worker compiled by Peras"],
    },
    opening: "1. The opening",
    holds: "2. What the page holds",
    climbing: "3. The climb",
    lead1: (n: string, r: number, slow: number) =>
      `A conversation of ${n} messages opens. <b>The black water lasts while the page can take nothing</b>; the lamp is lit when the field takes a key, and the light line after it when the newest message can be read. Each stone is a task that blocked the page. ${slow > 1 ? `Slowed ×${String(slow)}` : "In real time"}; the scale is in measured milliseconds; ${String(r)} rounds.`,
    lead2:
      "The whole conversation at scale, the first message at the top. <b>What is lit is in the page</b>, as the probe read it when it read it. The lens shows what the eye reads at the bottom: the same messages, the real conversation generated, in every version.",
    lead3: (n: string, s: string) =>
      `The conversation of ${n} messages, open, is climbed to its first message and back down, in ${s} seconds, replayed in real time. <b>Each mark is a dropped frame</b>, each orange mark a long task; the candle melts with the time the main thread was busy.`,
    measured: "measured time",
    median: "median of the rounds",
    inPage: "in the page",
    nodes: "nodes",
    readableAt: "readable at",
    lens: "The lens: the last four messages, lit when E’s text appears",
    you: "you",
    model: "model",
    dropped: "dropped frames",
    done: "End of the replayed round. Every figure under the images is the median of all the rounds, with its interval.",
    ready:
      "The figures of the median round are placed. “See and hear” replays the measure, image and sound on one clock.",
    openingAt: (t: string, slow: number) =>
      `The opening — ${t} measured${slow > 1 ? ` (slowed ×${String(slow)})` : ""}`,
    climbAt: (t: string) => `The climb — ${t} s, in real time`,
    climbFast: (t: string, k: number) =>
      `The climb — ${t} s measured, shown ${String(k)} times as fast`,
    tag: (h: string, v: Verdict) => `${h} ${v === null ? "not shown" : v ? "held" : "not held"}`,
    h9: (ca: string, iv: string, eA: string, eC: string, why: boolean, lo: string) =>
      `At 5,000 messages, <b>the window (C) gives speech back in ${ca} of the time of holding everything (A)</b>, ${iv}, threshold 0.50. A’s time grows with the conversation, exponent ${eA}; C’s, ${eC}${why ? `: the clause on A’s growth, above 0.8, is not shown, its interval reaching down to ${lo}` : ""}.`,
    h10: (d: string, c: string, unshown: boolean) =>
      `While climbing, D’s long tasks take ${d}, C’s ${c}${unshown ? ": with no long task in C there is nothing to halve, as was said before the run" : "; threshold: D at most half of C"}.`,
    h11: (
      w: string,
      iv: string,
      e: string,
      d: string,
      tie: boolean,
      ed: string,
      noise: string,
      rd: string,
    ) =>
      `<b>The worker in Peras reads the conversation in ${w} of the JavaScript worker’s time</b>, ${iv}, threshold 0.90 (${e} against ${d}). For the user: ${tie ? "Peras (E) and JavaScript (D) open <b>in the same time</b>, their difference within the noise" : "E and D differ beyond the noise"}, E/D = ${ed}, A/A noise ±${noise}; the text appears in ${rd} of D’s time.`,
    small:
      "Sentences computed by the page from the rounds and their 95 % intervals (a bootstrap of 10,000 resamples, seed 54); the poetry decides nothing. The gain is the window’s, which a page in JavaScript writes as well: that was the prior registered before the measure.",
    legend: [
      "<b>The black water</b>, and a rising drone: the time to a usable field.",
      "<b>A stone</b> falling into water: a long task (≥ 50 ms), at its start, its size its duration.",
      "<b>The lamp</b> lit, a note of the chord: the field takes a key. <b>The light line</b>: the newest message readable.",
      "<b>A mark of the climb</b>, a ripple: a dropped frame (an interval over 1.5 times the median).",
      "<b>The candle</b>, a muffled beat: the main thread’s busy time while climbing.",
    ],
    footer: (s: Scene, picks: string, aa: string) =>
      `Measured by <code>scripts/bench-mnemosyne.mjs</code> at <code>${s.commit}</code>, ${String(s.rounds)} rounds alternated by size, one journey of each version discarded first; Chromium ${s.chromium}, Node ${s.node}, ${s.machine}. Rounds replayed: ${picks}. A run twice in each round gives the noise: A/A = ${aa}. What this cannot show: the model’s time on its server, the network, another product’s page, Firefox and Safari, your machine. <a href="https://github.com/artkabis/Peras/blob/main/docs/en/decisions/0052-beside-javascript.md">Decision 0052</a>; the journey itself, to run on your machine, is <code>examples/mnemosyne</code>.`,
  },
  fr: {
    title: "La source de Mnémosyne",
    question: "Combien de temps avant de pouvoir parler ?",
    lead: "Une longue conversation avec une IA s’ouvre de cinq façons dans Chromium, mesurées par le dépôt. Chaque piste rejoue le tour dont l’ouverture est la médiane de ses tours ; les chiffres dessous sont les médianes de tous.",
    translation: "« Tu en trouveras une autre : du lac de Mémoire, une eau froide qui s’écoule. »",
    cite: "Tablette d’or de Petelia, IVe s. av. J.-C. Grec donné de mémoire, à collationner sur Bernabé, OF 476 ; traduction du projet.",
    messages: "messages",
    play: "Voir et écouter",
    mute: "Voir sans le son",
    names: {
      A: ["Tout à la fois", "chaque message analysé et posé"],
      B: ["Le navigateur oublie", "A + content-visibility"],
      C: ["Une fenêtre", "seuls les messages en vue"],
      D: ["La lecture à l’écart", "C + analyse dans un worker JavaScript"],
      E: ["La lecture en Peras", "D, le worker compilé par Peras"],
    },
    opening: "1. L’ouverture",
    holds: "2. Ce que la page tient",
    climbing: "3. La remontée",
    lead1: (n: string, r: number, slow: number) =>
      `Une conversation de ${n} messages s’ouvre. <b>L’eau noire dure tant que la page ne peut rien recevoir</b> ; la lampe s’allume quand le champ accepte une touche, et le trait clair après elle quand le message le plus récent se lit. Chaque pierre est une tâche qui a bloqué la page. ${slow > 1 ? `Au ralenti ×${String(slow)}` : "En temps réel"} ; l’échelle est en millisecondes mesurées ; ${String(r)} tours.`,
    lead2:
      "La conversation entière, à l’échelle, le premier message en haut. <b>Ce qui est éclairé est dans la page</b>, tel que la sonde l’a lu au moment où elle l’a lu. La loupe montre ce que l’œil lit en bas : les mêmes messages, la vraie conversation générée, dans chaque version.",
    lead3: (n: string, s: string) =>
      `La conversation de ${n} messages, ouverte, est remontée jusqu’au premier message puis redescendue, en ${s} secondes, rejouées en temps réel. <b>Chaque trait est une image perdue</b>, chaque trait orangé une longue tâche ; la bougie fond du temps que le fil principal a été occupé.`,
    measured: "temps mesuré",
    median: "médiane des tours",
    inPage: "dans la page",
    nodes: "nœuds",
    readableAt: "lisible à",
    lens: "La loupe : les quatre derniers messages, éclairés quand le texte de E paraît",
    you: "vous",
    model: "modèle",
    dropped: "images perdues",
    done: "Fin du tour rejoué. Chaque chiffre sous les images est la médiane de tous les tours, avec son intervalle.",
    ready:
      "Les figures du tour médian sont posées. « Voir et écouter » rejoue la mesure, image et son sur la même horloge.",
    openingAt: (t: string, slow: number) =>
      `L’ouverture — ${t} mesurées${slow > 1 ? ` (ralenti ×${String(slow)})` : ""}`,
    climbAt: (t: string) => `La remontée — ${t} s, en temps réel`,
    climbFast: (t: string, k: number) =>
      `La remontée — ${t} s mesurées, montrées ${String(k)} fois plus vite`,
    tag: (h: string, v: Verdict) =>
      `${h} ${v === null ? "non montrée" : v ? "tenue" : "non tenue"}`,
    h9: (ca: string, iv: string, eA: string, eC: string, why: boolean, lo: string) =>
      `À 5 000 messages, <b>la fenêtre (C) rend la parole en ${ca} du temps de tout tenir (A)</b>, ${iv}, seuil 0,50. Le temps de A grandit avec la conversation, exposant ${eA} ; celui de C, ${eC}${why ? ` : la clause sur la croissance de A, au-dessus de 0,8, n’est pas montrée, son intervalle descendant à ${lo}` : ""}.`,
    h10: (d: string, c: string, unshown: boolean) =>
      `Pendant la remontée, les longues tâches de D font ${d}, celles de C ${c}${unshown ? " : sans longue tâche dans C, il n’y a rien à diviser par deux, comme il était dit avant la série" : " ; seuil : D au plus la moitié de C"}.`,
    h11: (
      w: string,
      iv: string,
      e: string,
      d: string,
      tie: boolean,
      ed: string,
      noise: string,
      rd: string,
    ) =>
      `<b>Le worker en Peras lit la conversation en ${w} du temps du worker JavaScript</b>, ${iv}, seuil 0,90 (${e} contre ${d}). Pour l’utilisateur : ${tie ? "Peras (E) et JavaScript (D) ouvrent <b>dans le même temps</b>, leur écart reste dans le bruit" : "E et D diffèrent au-delà du bruit"}, E/D = ${ed}, bruit A/A ±${noise} ; le texte paraît en ${rd} du temps de D.`,
    small:
      "Phrases calculées par la page à partir des tours et de leurs intervalles à 95 % (bootstrap de 10 000 tirages, graine 54) ; la poésie ne décide de rien. Le gain vient de la fenêtre, qu’une page en JavaScript peut écrire aussi : c’était le pronostic enregistré avant la mesure.",
    legend: [
      "<b>L’eau noire</b>, et un bourdon qui monte : le temps jusqu’au champ utilisable.",
      "<b>Une pierre</b> qui tombe dans l’eau : une longue tâche (≥ 50 ms), à l’instant où elle commence, sa taille sa durée.",
      "<b>La lampe</b> allumée, une note de l’accord : le champ accepte une touche. <b>Le trait clair</b> : le message le plus récent se lit.",
      "<b>Un trait de la remontée</b>, une ride : une image perdue (intervalle de plus de 1,5 fois la médiane).",
      "<b>La bougie</b>, un battement sourd : le temps occupé du fil principal pendant la remontée.",
    ],
    footer: (s: Scene, picks: string, aa: string) =>
      `Mesuré par <code>scripts/bench-mnemosyne.mjs</code> au commit <code>${s.commit}</code>, ${String(s.rounds)} tours alternés par taille, un parcours de chaque version écarté d’abord ; Chromium ${s.chromium}, Node ${s.node}, ${s.machine}. Tours rejoués : ${picks}. A rejouée deux fois dans chaque tour donne le bruit : A/A = ${aa}. Ce que ceci ne montre pas : le temps du modèle sur son serveur, le réseau, la page d’un autre produit, Firefox et Safari, votre machine. <a href="https://github.com/artkabis/Peras/blob/main/docs/fr/decisions/0052-beside-javascript.md">Décision 0052</a> ; le parcours lui-même, à faire sur votre machine, est <code>examples/mnemosyne</code>.`,
  },
};

const CSS = `
.mn{--night:#0b0906;--lethe:#050403;--ink:#120b03;--gold:#c4973f;--gold-light:#d8b265;--gold-face:#b38633;--gold-high:#d4a94e;--gold-soft:#b58e4a;--gold-worn:#7a5418;--gold-dim:#3d2c10;--flame:#ffb347;background:var(--night);color:var(--gold);font-family:"GFS Didot","FreeSerif",Georgia,serif;border-radius:8px;padding:24px 16px;margin:24px 0;color-scheme:dark}
.mn *{box-sizing:border-box}.mn .mn-sans,.mn .mn-lead,.mn small,.mn .mn-count,.mn .mn-clock,.mn .mn-legend,.mn .mn-foot,.mn button,.mn select{font-family:Inter,system-ui,sans-serif}
.mn header{text-align:center}.mn h3{font-weight:normal;letter-spacing:.08em;font-size:26px;margin:0;color:var(--gold-light)}
.mn .mn-question{font-size:clamp(22px,4.5vw,34px);color:var(--gold-high);margin:10px 0 6px;font-style:italic}
.mn .mn-epigraph{font-size:15px;line-height:1.5;max-width:760px;margin:0 auto}.mn .mn-epigraph cite{display:block;font:11.5px/1.5 Inter,sans-serif;color:var(--gold-soft);font-style:normal;margin-top:4px}
.mn .mn-controls{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;align-items:center;margin:18px 0 4px;font-size:13px}
.mn button,.mn select{font-weight:600;font-size:13px;color:var(--ink);background:linear-gradient(180deg,var(--gold-high),var(--gold-face));border:0;border-radius:4px;padding:9px 14px;cursor:pointer}
.mn button.mn-quiet,.mn select{background:transparent;color:var(--gold-light);box-shadow:inset 0 0 0 1px var(--gold-worn)}.mn select option{color:var(--ink)}
.mn button:focus-visible,.mn select:focus-visible{outline:2px solid var(--flame);outline-offset:2px}
.mn .mn-clock{text-align:center;font-size:12.5px;color:var(--gold-soft);min-height:1.4em}
.mn h4{font-weight:normal;font-size:21px;color:var(--gold-light);margin:28px 0 4px;border-bottom:1px solid var(--gold-dim);padding-bottom:6px}
.mn .mn-lead{font-size:13.5px;line-height:1.55;margin:6px 0 14px;color:var(--gold);max-width:none}.mn header .mn-lead{max-width:760px;margin:12px auto 0}.mn .mn-lead b{color:var(--gold-light);font-weight:600}
.mn .mn-race{display:grid;grid-template-columns:190px 1fr 116px;gap:12px 14px;align-items:center}
.mn .mn-name{font-size:15px;color:var(--gold-light)}.mn .mn-name small{display:block;font-size:11.5px;color:var(--gold-soft)}.mn .mn-peras{color:var(--flame)}
.mn .mn-track{position:relative;height:46px;border-radius:3px;background:rgba(196,151,63,.06);box-shadow:inset 0 0 0 1px rgba(92,61,16,.35)}
.mn .mn-lethe{position:absolute;left:0;top:0;bottom:0;width:0;background:repeating-linear-gradient(180deg,#040302 0 5px,#0c0905 5px 6px);box-shadow:inset 0 0 0 1px rgba(122,84,24,.45)}
.mn .mn-glow{position:absolute;top:0;bottom:0;right:0;opacity:0;background:linear-gradient(90deg,rgba(212,169,78,.5),rgba(212,169,78,.08));transition:opacity .5s}.mn .mn-lit .mn-glow{opacity:1}
.mn .mn-lamp{position:absolute;top:-8px;width:12px;height:19px;margin-left:-6px;border-radius:50% 50% 50% 50%/70% 70% 30% 30%;background:var(--gold-dim)}.mn .mn-lit .mn-lamp{background:var(--flame);box-shadow:0 0 18px 5px rgba(255,179,71,.55)}
.mn .mn-read{position:absolute;top:4px;bottom:4px;width:2px;margin-left:-1px;background:var(--gold-light);opacity:0}.mn .mn-read.mn-on{opacity:1;box-shadow:0 0 8px rgba(216,178,101,.8)}
.mn .mn-stone{position:absolute;bottom:5px;border-radius:45% 55% 50% 50%;background:radial-gradient(circle at 35% 30%,#a07a30,#2a1e0b 72%);transform:translateY(-34px);opacity:0;transition:transform .45s cubic-bezier(.5,0,.9,.6),opacity .15s}.mn .mn-stone.mn-fallen{transform:none;opacity:1}
.mn .mn-band{position:absolute;bottom:0;height:3px;background:rgba(122,84,24,.8);opacity:0}.mn .mn-band.mn-shown{opacity:1}
.mn .mn-fig{text-align:right;font-size:24px;color:var(--gold-high)}.mn .mn-fig small{display:block;font-size:11px;color:var(--gold-soft)}
.mn .mn-axis{grid-column:2;position:relative;height:16px;font:11px Inter,sans-serif;color:var(--gold-soft)}.mn .mn-axis span{position:absolute;transform:translateX(-50%);white-space:nowrap}.mn .mn-axis span:first-child{transform:none}
.mn .mn-holds{display:grid;grid-template-columns:repeat(5,minmax(0,1fr)) minmax(220px,2fr);gap:14px;align-items:end}.mn .mn-col{text-align:center}
.mn .mn-scroll{position:relative;height:280px;width:42px;margin:0 auto;background:repeating-linear-gradient(180deg,#24190a 0 2px,#0f0b05 2px 3px);box-shadow:inset 0 0 0 1px rgba(92,61,16,.5);overflow:hidden}
.mn .mn-scroll .mn-on{position:absolute;left:0;right:0;bottom:0;height:0;min-height:7px;background:repeating-linear-gradient(180deg,var(--gold-high) 0 2px,#8f6522 2px 3px);box-shadow:0 0 14px 3px rgba(212,169,78,.7);opacity:0}.mn .mn-scroll .mn-on.mn-shown{opacity:1}
.mn .mn-scroll .mn-on.mn-skipped{background:repeating-linear-gradient(135deg,var(--gold-worn) 0 3px,#3a2a10 3px 7px);box-shadow:none}
.mn .mn-col .mn-label{font-size:15px;color:var(--gold-light);margin-top:8px}.mn .mn-count{font-size:11.5px;line-height:1.45;min-height:5.8em}
.mn .mn-lens{border:1px solid var(--gold-worn);border-radius:6px;padding:10px;align-self:stretch;display:flex;flex-direction:column;justify-content:flex-end}.mn .mn-lens .mn-title{font:11.5px Inter,sans-serif;color:var(--gold-soft);margin-bottom:6px}
.mn .mn-tablet{color:var(--ink);padding:7px 9px;margin-top:7px;font-size:13.5px;line-height:1.4;max-height:6.2em;overflow:hidden;border-radius:2px 4px 3px 5px;background:linear-gradient(100deg,rgba(255,236,190,0) 36%,rgba(255,236,190,.22) 46%,rgba(255,236,190,0) 56%),linear-gradient(180deg,var(--gold-high),var(--gold) 30%,var(--gold-face) 70%,#bd8f3a);box-shadow:inset 0 0 6px 2px rgba(92,61,16,.5),0 3px 8px rgba(0,0,0,.7);transition:filter .6s}
.mn .mn-tablet p{margin:0 0 4px}.mn .mn-tablet ol{margin:0;padding-left:18px}.mn .mn-tablet code{font-family:"JetBrains Mono",monospace;font-size:11.5px}
.mn .mn-tablet .mn-who{font:9.5px Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;display:block}
.mn .mn-dark .mn-tablet{filter:brightness(.16) saturate(.4);color:transparent}.mn .mn-dark .mn-tablet *{color:transparent}
.mn .mn-climb{display:grid;grid-template-columns:190px 1fr 116px 30px;gap:10px 14px;align-items:center}
.mn .mn-frames{position:relative;height:24px;background:#0b0805;border-radius:3px;box-shadow:inset 0 0 0 1px rgba(92,61,16,.45);overflow:hidden}
.mn .mn-frames .mn-cursor{position:absolute;top:0;bottom:0;width:0;background:rgba(196,151,63,.1);border-right:1px solid rgba(196,151,63,.5)}
.mn .mn-frames i{position:absolute;top:3px;bottom:3px;width:2px;margin-left:-1px;background:var(--gold-high)}.mn .mn-frames b{position:absolute;bottom:0;height:4px;background:var(--flame)}
.mn .mn-candle{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:44px}.mn .mn-candle .mn-wick{width:5px;height:8px;border-radius:50%;background:var(--flame);box-shadow:0 0 6px var(--flame)}.mn .mn-candle .mn-wax{width:14px;height:34px;background:linear-gradient(90deg,#a8905e,#d9c48f,#a8905e)}
.mn .mn-verdict{margin:28px 0 10px;padding:16px;border:1px solid var(--gold-worn);border-radius:6px;font-size:16.5px;line-height:1.6;color:var(--gold-light)}.mn .mn-verdict p{margin:0 0 10px}.mn .mn-verdict small{display:block;font-size:12px;color:var(--gold-soft)}
.mn .mn-tag{font:600 11px Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:2px 6px;border-radius:3px;margin-right:6px}.mn .mn-tag.mn-yes{background:var(--gold-high);color:var(--ink)}.mn .mn-tag.mn-no{box-shadow:inset 0 0 0 1px var(--gold-worn)}.mn .mn-tag.mn-unk{box-shadow:inset 0 0 0 1px var(--flame);color:var(--flame)}
.mn .mn-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px 18px;font-size:12px;line-height:1.5}.mn .mn-legend b{color:var(--gold-light)}
.mn .mn-foot{font-size:12px;line-height:1.6;color:var(--gold-soft);margin-top:14px}.mn .mn-foot a{color:var(--gold-light)}
@media (max-width:760px){.mn .mn-race,.mn .mn-climb{grid-template-columns:1fr 104px}.mn .mn-race .mn-name,.mn .mn-climb .mn-name{grid-column:1/-1;margin-bottom:-6px}.mn .mn-climb .mn-candle{display:none}.mn .mn-axis{grid-column:1}.mn .mn-holds{grid-template-columns:repeat(5,minmax(0,1fr))}.mn .mn-lens{grid-column:1/-1}.mn .mn-scroll{height:200px;width:34px}}
@media (prefers-reduced-motion:reduce){.mn .mn-stone,.mn .mn-glow,.mn .mn-tablet{transition:none}}
`;

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const k = s.length;
  return k % 2 ? (s[(k - 1) / 2] ?? 0) : ((s[k / 2 - 1] ?? 0) + (s[k / 2] ?? 0)) / 2;
};
const nice = (x: number): number => {
  const p = 10 ** Math.floor(Math.log10(x));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= x) return m * p;
  return 10 * p;
};

// ---- the sound: every voice synthesized, its noise from lowbias32 ----
function lowbias32(x: number): number {
  x >>>= 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}
let draw = 54;
const rand = (): number => lowbias32(++draw * 2654435761) / 4294967296;
function noise(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const b = ctx.createBuffer(1, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
  return b;
}
function cave(ctx: BaseAudioContext): ConvolverNode {
  const len = Math.floor(3.2 * ctx.sampleRate);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      lp += (rand() * 2 - 1 - lp) * (0.55 - 0.4 * Math.min(1, t / 3));
      d[i] = lp * Math.exp(-t / 0.9) * (i < 0.012 * ctx.sampleRate ? 0.3 : 1);
    }
  }
  const conv = ctx.createConvolver();
  conv.buffer = ir;
  return conv;
}
function drone(ctx: BaseAudioContext, out: AudioNode, t0: number, wait: number): void {
  const base = 55;
  const partials = 6;
  const steps = 64;
  for (let k = 0; k < partials; k++) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    const freqs = new Float32Array(steps);
    const gains = new Float32Array(steps);
    const cut = new Float32Array(steps);
    for (let s = 0; s < steps; s++) {
      const x = s / (steps - 1);
      const oct = (k + x) % partials;
      freqs[s] = base * 2 ** oct;
      gains[s] =
        0.035 *
        Math.exp(-((oct - partials / 2) ** 2) / 2.2) *
        Math.min(1, x * 3) *
        (0.55 + 0.45 * x);
      cut[s] = 300 + 2200 * x;
    }
    osc.frequency.setValueCurveAtTime(freqs, t0, wait);
    g.gain.setValueAtTime(0, t0);
    g.gain.setValueCurveAtTime(gains, t0, wait);
    g.gain.setTargetAtTime(0, t0 + wait, 0.25);
    f.frequency.setValueCurveAtTime(cut, t0, wait);
    osc.connect(f).connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + wait + 2);
  }
}
function stone(
  ctx: BaseAudioContext,
  dry: AudioNode,
  wet: AudioNode,
  t: number,
  size: number,
  pan: number,
): void {
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(dry);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  const f0 = 190 - 90 * size;
  const len = 0.18 + 0.5 * size;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(f0 * 0.32, t + len);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(0.3 * (0.4 + size), t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  osc.connect(g);
  g.connect(p);
  g.connect(wet);
  osc.start(t);
  osc.stop(t + len + 0.05);
  const n = ctx.createBufferSource();
  n.buffer = noise(ctx, 0.4);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 900 + 600 * (1 - size);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(0.1 * (0.5 + size), t + 0.01);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  n.connect(bp).connect(ng);
  ng.connect(wet);
  ng.connect(p);
  n.start(t);
  n.stop(t + 0.4);
}
function note(
  ctx: BaseAudioContext,
  dry: AudioNode,
  wet: AudioNode,
  at: number,
  hz: number,
  strings: number,
): void {
  for (const [h, a] of [
    [1, 1],
    [2, 0.42],
    [3, 0.18],
    [4, 0.08],
  ] as const) {
    const o = ctx.createOscillator();
    o.frequency.value = hz * h * (1 + 0.0006 * h * h);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.07 * a, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0005, at + 3.8 / h);
    o.connect(g);
    g.connect(dry);
    g.connect(wet);
    o.start(at);
    o.stop(at + 4);
  }
  const s = ctx.createOscillator();
  s.type = "sawtooth";
  s.frequency.value = hz;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 900;
  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0, at);
  sg.gain.linearRampToValueAtTime(0.016, at + 1.2);
  sg.gain.linearRampToValueAtTime(0, at + strings);
  s.connect(lp).connect(sg);
  sg.connect(wet);
  sg.connect(dry);
  s.start(at);
  s.stop(at + strings + 0.1);
}
function ripple(
  ctx: BaseAudioContext,
  dry: AudioNode,
  wet: AudioNode,
  t: number,
  pan: number,
): void {
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(dry);
  const n = ctx.createBufferSource();
  n.buffer = noise(ctx, 0.15);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2400 + 1600 * rand();
  bp.Q.value = 6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.07, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  n.connect(bp).connect(g);
  g.connect(wet);
  g.connect(p);
  n.start(t);
  n.stop(t + 0.15);
}
function pulse(
  ctx: BaseAudioContext,
  dry: AudioNode,
  start: number,
  seconds: number,
  busy: number,
): void {
  for (let t = start; t < start + seconds; t += 0.9) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(62, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16 * busy, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
    o.connect(g).connect(dry);
    o.start(t);
    o.stop(t + 0.35);
  }
}

interface Track {
  el: HTMLElement;
  lethe: HTMLElement;
  read: HTMLElement | null;
  fig: HTMLElement;
  usable: number;
  readable: number;
  lit: boolean;
  stones: { node: HTMLElement; at: number; done: boolean }[];
}
interface Column {
  on: HTMLElement;
  count: HTMLElement;
  windows: number[][];
  shown: number;
}
interface Strip {
  el: HTMLElement;
  cursor: HTMLElement;
  fig: HTMLElement;
  wax: HTMLElement;
  drops: { t: number; f: number }[];
  total: number;
  busy: number;
  shown: number;
  late: Interval;
}

/** Builds the scene in `root` and plays it on demand. */
/**
 * The replay drawn at a chosen instant, with no clock: what
 * scripts/mnemosyne-showcase.mjs records, a frame at a time.
 */
export interface Replay {
  /** The opening's duration as measured, in ms, and its slowing. */
  span: number;
  slow: number;
  /** The climb's duration as measured, in ms. */
  climb: number;
  /** Draws the opening at `real` measured ms. */
  opening(real: number): void;
  /** Draws the climb at `real` measured ms, shown `speed` times as fast. */
  climbing(real: number, speed: number): void;
  /** Draws the end. */
  end(): void;
}

export function mount(root: HTMLElement, fr: boolean, s: Scene = recorded): Replay {
  const t = fr ? T.fr : T.en;
  const locale = fr ? "fr-FR" : "en-GB";
  const nf = (x: number, d = 0) =>
    x.toLocaleString(locale, { minimumFractionDigits: d, maximumFractionDigits: d });
  const ms = (x: number) => (x >= 1000 ? `${nf(x / 1000, 2)} s` : `${nf(x)} ms`);
  const ci = (v: Interval | undefined) => {
    const i = v ?? none;
    return `${ms(i.m)} [${ms(i.lo)} ; ${ms(i.hi)}]`;
  };
  const r3 = (x: number) => nf(x, 3);
  const rci = (i: Interval) => `${r3(i.m)} [${r3(i.lo)} ; ${r3(i.hi)}]`;
  const iv3 = (i: Interval) => `${fr ? "IC 95 %" : "95 % CI"} ${r3(i.lo)}–${r3(i.hi)}`;

  const style = document.createElement("style");
  style.textContent = CSS;
  root.append(style);
  const box = document.createElement("div");
  box.className = "mn";
  root.append(box);
  const el = (tag: string, cls = "", html = ""): HTMLElement => {
    const e = document.createElement(tag);
    if (cls !== "") e.className = cls;
    if (html !== "") e.innerHTML = html;
    return e;
  };
  const header = el("header");
  header.append(
    el("h3", "", t.title),
    el("p", "mn-question", t.question),
    el(
      "div",
      "mn-epigraph",
      `<span lang="grc">εὑρήσεις δ᾽ ἑτέραν, τῆς Μνημοσύνης ἀπὸ λίμνης ψυχρὸν ὕδωρ προρέον</span><br>${t.translation}<cite>${t.cite}</cite>`,
    ),
    el("p", "mn-lead", t.lead),
  );
  const controls = el("div", "mn-controls");
  const select = document.createElement("select");
  select.setAttribute("aria-label", t.messages);
  for (const n of s.sizes) {
    const o = document.createElement("option");
    o.value = String(n);
    o.textContent = `${nf(n)} ${t.messages}`;
    o.selected = n === s.climb;
    select.append(o);
  }
  const play = el("button", "", t.play) as HTMLButtonElement;
  const mute = el("button", "mn-quiet", t.mute) as HTMLButtonElement;
  controls.append(select, play, mute);
  const clock = el("p", "mn-clock");
  clock.setAttribute("aria-live", "polite");
  header.append(controls, clock);
  const lead1 = el("p", "mn-lead");
  const race = el("div", "mn-race");
  const holds = el("div", "mn-holds");
  const lead3 = el("p", "mn-lead");
  const climb = el("div", "mn-climb");
  const verdict = el("div", "mn-verdict");
  verdict.id = "mn-verdict";
  const legend = el("div", "mn-legend", t.legend.map((x) => `<div>${x}</div>`).join(""));
  const foot = el("p", "mn-foot");
  box.append(
    header,
    el("h4", "", t.opening),
    lead1,
    race,
    el("h4", "", t.holds),
    el("p", "mn-lead", t.lead2),
    holds,
    el("h4", "", t.climbing),
    lead3,
    climb,
    verdict,
    legend,
    foot,
  );

  let size = s.climb;
  let tracks: Record<string, Track> = {};
  let cols: Record<string, Column> = {};
  let strips: Record<string, Strip> = {};
  let lens: HTMLElement = el("div");
  let span = 1;
  let slow = 1;
  let tc = 1;
  let total = 1;

  const build = (): void => {
    const S = s.bySize[String(size)];
    const C5 = s.bySize[String(s.climb)];
    if (S === undefined || C5 === undefined) return;
    const pickOf = (z: Size, id: Id): Pick => {
      const p = z.pick[id];
      if (p === undefined) throw new Error(`no ${id} in the scene`);
      return p;
    };
    const max = Math.max(...IDS.map((id) => pickOf(S, id).usable));
    span = nice(max * 1.06);
    slow = Math.max(1, Math.min(25, Math.round(4500 / max)));
    lead1.innerHTML = t.lead1(nf(size), s.rounds, slow);
    race.innerHTML = "";
    tracks = {};
    for (const id of IDS) {
      const p = pickOf(S, id);
      const [name = "", desc = ""] = t.names[id];
      const pc = (x: number) => `${String((100 * x) / span)}%`;
      const stones = p.tasks
        .map(([at = 0, d = 0]) => {
          const z = 9 + 24 * Math.sqrt(Math.min(d, 3000) / 3000);
          return `<span class="mn-band" style="left:${pc(at)};width:${pc(Math.min(d, span - at))}"></span><i class="mn-stone" data-at="${String(at)}" style="left:calc(${pc(at)} - ${String(z / 2)}px);width:${String(z)}px;height:${String(z * 0.72)}px"></i>`;
        })
        .join("");
      const st = p.stats.usable ?? none;
      race.insertAdjacentHTML(
        "beforeend",
        `<div class="mn-name${id === "E" ? " mn-peras" : ""}">${id} — ${name}<small>${desc}</small></div><div class="mn-track" role="img" aria-label="${id}: ${ms(p.usable)}"><div class="mn-lethe"></div><div class="mn-glow" style="left:${pc(p.usable)}"></div>${stones}<span class="mn-lamp" style="left:${pc(p.usable)}"></span>${p.readable > p.usable + 1 ? `<span class="mn-read" style="left:${pc(p.readable)}"></span>` : ""}</div><div class="mn-fig">${ms(st.m)}<small>${t.median}<br>${fr ? "IC 95 %" : "95 % CI"} ${nf(st.lo)}–${nf(st.hi)} ms</small></div>`,
      );
      const tracksEls = race.querySelectorAll<HTMLElement>(".mn-track");
      const tr = tracksEls[tracksEls.length - 1];
      const figs = race.querySelectorAll<HTMLElement>(".mn-fig");
      const fig = figs[figs.length - 1];
      if (tr === undefined || fig === undefined) continue;
      tracks[id] = {
        el: tr,
        lethe: tr.querySelector<HTMLElement>(".mn-lethe") ?? tr,
        read: tr.querySelector<HTMLElement>(".mn-read"),
        fig,
        usable: p.usable,
        readable: p.readable,
        lit: false,
        stones: [...tr.querySelectorAll<HTMLElement>(".mn-stone")].map((node) => ({
          node,
          at: Number(node.dataset.at),
          done: false,
        })),
      };
    }
    const ticks: number[] = [];
    for (let x = 0; x <= span + 1e-9; x += span / 5) ticks.push(x);
    race.insertAdjacentHTML(
      "beforeend",
      `<div class="mn-name mn-sans" style="font-size:11px;color:var(--gold-soft)">${t.measured}</div><div class="mn-axis">${ticks.map((x) => `<span style="left:${String((100 * x) / span)}%">${ms(x)}</span>`).join("")}</div><div></div>`,
    );

    holds.innerHTML = "";
    cols = {};
    const conv = conversation(54, size);
    total = conv.length;
    for (const id of IDS) {
      const col = el(
        "div",
        "mn-col",
        `<div class="mn-scroll"><div class="mn-on${id === "B" ? " mn-skipped" : ""}"></div></div><div class="mn-label">${id}</div><div class="mn-count">—</div>`,
      );
      holds.append(col);
      cols[id] = {
        on: col.querySelector<HTMLElement>(".mn-on") ?? col,
        count: col.querySelector<HTMLElement>(".mn-count") ?? col,
        windows: pickOf(S, id).windows,
        shown: -1,
      };
    }
    lens = el(
      "div",
      "mn-lens mn-dark",
      `<div class="mn-title">${t.lens}</div>${conv
        .slice(-4)
        .map(
          (m) =>
            `<div class="mn-tablet"><span class="mn-who">${m.who === "user" ? t.you : t.model}</span>${render(m.text)}</div>`,
        )
        .join("")}`,
    );
    holds.append(lens);

    climb.innerHTML = "";
    strips = {};
    tc = Math.max(...IDS.map((id) => pickOf(C5, id).frames.reduce((a, f) => a + f, 0)));
    lead3.innerHTML = t.lead3(nf(s.climb), nf(tc / 1000, 1));
    for (const id of IDS) {
      const p = pickOf(C5, id);
      const m = median(p.frames);
      let at = 0;
      const drops: { t: number; f: number }[] = [];
      for (const f of p.frames) {
        at += f;
        if (f > 1.5 * m) drops.push({ t: at, f });
      }
      const row = el("div");
      row.style.display = "contents";
      row.innerHTML = `<div class="mn-name${id === "E" ? " mn-peras" : ""}" style="font-size:14.5px">${id} — ${t.names[id][0] ?? ""}</div><div class="mn-frames" role="img" aria-label="${id}: ${String(drops.length)} ${t.dropped}"><span class="mn-cursor"></span>${p.climbTasks.map(([x = 0, d = 0]) => `<b style="left:${String((100 * x) / tc)}%;width:${String(Math.max(0.3, (100 * d) / tc))}%"></b>`).join("")}</div><div class="mn-fig" style="font-size:19px">0<small>${t.dropped}</small></div><div class="mn-candle"><span class="mn-wick"></span><span class="mn-wax"></span></div>`;
      climb.append(row);
      const strip = row.querySelector<HTMLElement>(".mn-frames") ?? row;
      strips[id] = {
        el: strip,
        cursor: strip.querySelector<HTMLElement>(".mn-cursor") ?? strip,
        fig: row.querySelector<HTMLElement>(".mn-fig") ?? row,
        wax: row.querySelector<HTMLElement>(".mn-wax") ?? row,
        drops,
        total: at,
        busy: p.busyClimb,
        shown: 0,
        late: p.stats.framesLate ?? none,
      };
    }

    const v = verdicts(s);
    const tag = (h: string, x: Verdict) =>
      `<span class="mn-tag ${x === null ? "mn-unk" : x ? "mn-yes" : "mn-no"}">${t.tag(h, x)}</span>`;
    const ca = C5.ca;
    const eA = s.exponents.A ?? none;
    const eC = s.exponents.C ?? none;
    const aa = C5.aa;
    const noiseAA = Math.max(aa.hi - 1, 1 - aa.lo);
    verdict.innerHTML = `<p>${tag("H9", v.h9)}${t.h9(r3(ca.m), iv3(ca), rci(eA), rci(eC), v.h9 === null, r3(eA.lo))}</p><p>${tag("H10", v.h10)}${t.h10(ci(s.h10.D), ci(s.h10.C), v.h10 === null)}</p><p>${tag("H11", v.h11)}${t.h11(r3(C5.workerED.m), iv3(C5.workerED), ci(pickOf(C5, "E").stats.workerParse), ci(pickOf(C5, "D").stats.workerParse), v.tie, rci(C5.ed), nf(noiseAA, 2), rci(C5.readableED))}</p><small>${t.small}</small>`;
    foot.innerHTML = t.footer(
      s,
      IDS.map((id) => `${id} ${String(pickOf(S, id).round)}`).join(", "),
      rci(S.aa),
    );
  };

  const drawOpening = (real: number): void => {
    for (const id of IDS) {
      const k = tracks[id];
      if (k === undefined) continue;
      k.lethe.style.width = `${String((100 * Math.min(real, k.usable)) / span)}%`;
      if (!k.lit && real >= k.usable) {
        k.lit = true;
        k.el.classList.add("mn-lit");
      }
      if (real >= k.readable) {
        k.read?.classList.add("mn-on");
        if (id === "E") lens.classList.remove("mn-dark");
      }
      for (const st of k.stones)
        if (!st.done && real >= st.at) {
          st.done = true;
          st.node.classList.add("mn-fallen");
          st.node.previousElementSibling?.classList.add("mn-shown");
        }
      const c = cols[id];
      if (c === undefined) continue;
      let w = -1;
      c.windows.forEach(([at = 0], i) => {
        if (at <= real) w = i;
      });
      if (w !== c.shown && w >= 0) {
        c.shown = w;
        const [, first = 0, last = 0] = c.windows[w] ?? [];
        c.on.classList.add("mn-shown");
        c.on.style.bottom = `${String((100 * (total - 1 - last)) / total)}%`;
        c.on.style.height = `${String((100 * (last - first + 1)) / total)}%`;
        const st = s.bySize[String(size)]?.pick[id]?.stats;
        c.count.innerHTML = `${nf(last - first + 1)} / ${nf(total)} ${t.inPage}<br>${nf(st?.nodes?.m ?? 0)} ${t.nodes}<br>${t.readableAt} ${ms(st?.readable?.m ?? 0)}`;
      }
    }
  };
  const drawClimb = (real: number): void => {
    for (const id of IDS) {
      const k = strips[id];
      if (k === undefined) continue;
      k.cursor.style.width = `${String((100 * Math.min(real, k.total)) / tc)}%`;
      while (k.shown < k.drops.length && (k.drops[k.shown]?.t ?? Infinity) <= real) {
        const d = k.drops[k.shown++];
        if (d !== undefined)
          k.el.insertAdjacentHTML("beforeend", `<i style="left:${String((100 * d.t) / tc)}%"></i>`);
      }
      if (k.fig.firstChild !== null) k.fig.firstChild.textContent = nf(k.shown);
      k.wax.style.height = `${String(34 * (1 - Math.min(1, real / k.total) * (k.busy / k.total)))}px`;
    }
  };
  const finish = (): void => {
    drawOpening(Infinity);
    drawClimb(Infinity);
    clock.textContent = t.done;
  };

  let audio: AudioContext | null = null;
  let t0 = 0;
  let raf = 0;
  let now = (): number => performance.now() / 1000;
  const TAIL = 2.2;
  const GAP = 1.2;
  const frame = (): void => {
    const x = now() - t0;
    const openLen = (span / 1000) * slow;
    if (x >= 0 && x < openLen + TAIL) {
      const real = (x / slow) * 1000;
      drawOpening(real);
      clock.textContent = t.openingAt(ms(Math.min(real, span)), slow);
    } else if (x >= openLen + TAIL) {
      drawOpening(Infinity);
      const real = (x - openLen - TAIL - GAP) * 1000;
      if (real >= 0) {
        drawClimb(real);
        clock.textContent = t.climbAt(nf(Math.min(real, tc) / 1000, 1));
      }
      if (real > tc + 300) {
        finish();
        return;
      }
    }
    raf = requestAnimationFrame(frame);
  };
  const score = (ctx: AudioContext, start: number): void => {
    const S = s.bySize[String(size)];
    if (S === undefined) return;
    const master = ctx.createGain();
    master.gain.value = 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
    const dry = ctx.createGain();
    dry.gain.value = 0.7;
    dry.connect(master);
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    wet.connect(cave(ctx)).connect(master);
    const at = (real: number) => start + (real / 1000) * slow;
    const last = Math.max(...IDS.map((id) => S.pick[id]?.usable ?? 0));
    drone(ctx, wet, start, Math.max(0.4, (last / 1000) * slow));
    drone(ctx, dry, start, Math.max(0.4, (last / 1000) * slow));
    for (const id of IDS) {
      const p = S.pick[id];
      if (p === undefined) continue;
      for (const [x = 0, d = 0] of p.tasks)
        stone(ctx, dry, wet, at(x), Math.sqrt(Math.min(d, 3000) / 3000), PAN[id]);
      note(ctx, dry, wet, at(p.usable), NOTE[id], p.usable === last ? 5.5 : 3);
    }
    const c0 = start + (span / 1000) * slow + TAIL + GAP;
    let busy = 0;
    for (const id of IDS) {
      const k = strips[id];
      if (k === undefined) continue;
      for (const d of k.drops) ripple(ctx, dry, wet, c0 + d.t / 1000, PAN[id]);
      busy = Math.max(busy, k.busy / k.total);
    }
    pulse(ctx, dry, c0, tc / 1000, Math.min(1, busy));
  };
  const reset = (): void => {
    cancelAnimationFrame(raf);
    build();
  };
  const start = async (sound: boolean): Promise<void> => {
    reset();
    if (audio !== null) {
      await audio.close();
      audio = null;
    }
    if (sound) {
      const ctx = new AudioContext();
      audio = ctx;
      await ctx.resume();
      now = () => ctx.currentTime;
      t0 = ctx.currentTime + 0.35;
      score(ctx, t0);
    } else {
      now = () => performance.now() / 1000;
      t0 = now() + 0.2;
    }
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else raf = requestAnimationFrame(frame);
  };
  play.addEventListener("click", () => void start(true));
  mute.addEventListener("click", () => void start(false));
  select.addEventListener("change", () => {
    size = Number(select.value);
    void audio?.close();
    audio = null;
    reset();
    finish();
  });
  build();
  finish();
  clock.textContent = t.ready;
  return {
    span,
    slow,
    climb: tc,
    opening(real) {
      if (real <= 0) build();
      drawOpening(real);
      clock.textContent = t.openingAt(ms(Math.min(real, span)), slow);
    },
    climbing(real, speed) {
      drawOpening(Infinity);
      drawClimb(real);
      clock.textContent = t.climbFast(nf(Math.min(real, tc) / 1000, 1), speed);
    },
    end: finish,
  };
}
