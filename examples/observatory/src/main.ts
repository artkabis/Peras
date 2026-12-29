// The observatory of Peras (docs/en/observatory.md): decision 0047's full
// frame drawn live by TypeScript and by Peras side by side, the visitor's
// measure, and the figures the repository has recorded, read from its
// results files when the page is built.
import { Plasma } from "../../../bench/frame/plasma.ts";
import { __perasHeap, draw } from "../../../bench/frame/canvas-f3.peras";
import { lines as rowLines, palette as rowPalette } from "../../../bench/frame/plasma-rows.ts";
import {
  __perasHeap as rowsHeap,
  draw as drawRows,
  prepare as prepareRows,
} from "../../../bench/frame/plasma-rows.peras";
import { BEFORE, PASSES, before, load } from "./wins.ts";
import { mount as mountMnemosyne, type Replay } from "./mnemosyne.ts";
import type { Job } from "./rows-worker.ts";
import { measure, summary, type Rounds } from "./measure.ts";
import {
  applications,
  bugs,
  candle,
  cores,
  demo,
  frames,
  kernels,
  machine,
  middleOf,
  since,
  stream,
  tally,
  type Measured,
  type Stop,
} from "./recorded.ts";

/** The pages of results the map and the wins are read from: the last pass, those before it, and November's. */
const pages = import.meta.glob<string>(
  [
    "../../../bench/{candle,browser,stream,demo,data,frame,web-bugs,next}/{RESULTS,PARALLEL}.md",
    "../../../bench/{candle,browser,stream,demo,data,frame,web-bugs,next}/2026-11/{RESULTS,PARALLEL}.md",
    "../../../bench/{candle,browser,stream,demo,data,frame,web-bugs,next}/2026-12/run-*/{RESULTS,PARALLEL}.md",
  ],
  { query: "?raw", import: "default", eager: true },
);
/** @param path a page's path in the repository */
function page(path: string): string {
  const found = pages[`../../../${path}`];
  if (found === undefined) throw new Error(`${path} is not a page of results`);
  return found;
}

const W = 640;
const H = 400;
const fr =
  new URLSearchParams(location.search).get("lang") === "fr" ||
  (!location.search.includes("lang=") && navigator.language.startsWith("fr"));
const T = fr
  ? {
      title: "L’observatoire de Peras",
      lead: "La même image, dessinée en ce moment par votre navigateur deux fois : à gauche par TypeScript, à droite par Peras compilé en WebAssembly. Mêmes pixels, vérifiés pendant qu’elle tourne. Sous chacune, une bougie brûle comme le temps de calcul dépensé. Puis mesurez sur votre machine, et voyez tout ce que le dépôt a mesuré, le bon comme le moins bon.",
      pause: "Pause",
      play: "Reprendre",
      same: (n: number) => `mêmes pixels, ${String(n)} vérifications`,
      differ: "les pixels diffèrent",
      perFrame: (ms: number) => `${ms.toFixed(2)} ms par image`,
      spent: (s: number) => `${s.toFixed(1)} s de calcul`,
      candleNote: (r: number) =>
        `La cire fond comme le temps de calcul : la bougie la plus haute a dépensé le moins. Ici, Peras a dépensé ${r.toFixed(2)} fois le temps de TypeScript.`,
      sceneNote:
        "Les temps de la scène comprennent le dessin des deux canvas par la page : ce sont une image, pas une mesure. La mesure est ci-dessous.",
      measureTitle: "Mesurer sur votre machine",
      measureLead:
        "La scène s’arrête ; TypeScript, Peras, et TypeScript de nouveau (le contrôle A/A, qui mesure le bruit) dessinent 21 tours de 20 images sans canvas, l’ordre alterné à chaque tour.",
      measure: "Mesurer",
      save: "Enregistrer en JSON",
      round: (n: number) => `tour ${String(n)} sur 21`,
      version: "Version",
      ratio: "Temps / TypeScript, médiane (étendue)",
      ms: "ms par image, médiane",
      noisy: "contrôle hors de 0,95 à 1,05 : machine trop bruitée, le rapport ne décide rien",
      quiet: "contrôle dans 0,95 à 1,05",
      againName: "TypeScript, de nouveau (A/A)",
      winsTitle: "Là où Peras gagne, mesuré",
      winsNote:
        "Chaque chiffre est lu dans un fichier de résultats du dépôt quand la page est construite, avec le rival face auquel il est mesuré et sa limite. Là où Peras ne gagne pas encore est plus bas, sur la carte.",
      coresTitle: "Sur plusieurs cœurs",
      coresLead:
        "La même image, sur tous les cœurs que la page peut utiliser : à gauche, TypeScript réparti à la main entre des Web Workers, comme un développeur l’écrirait ; à droite, Peras avec parallel for sur ses lignes, deux lignes changées. Les deux dessinent l’une après l’autre, jamais en même temps.",
      tsCores: "TypeScript, workers",
      perasCores: "Peras, parallel for",
      perCoreFrame: (ms: number, n: number) => `${ms.toFixed(2)} ms par image, ${String(n)} fils`,
      coresSame: (n: number) =>
        `mêmes pixels entre elles et avec la scène sur un fil, ${String(n)} vérifications`,
      notIsolated:
        "Cette page n’est pas isolée des autres origines ici : les fils ne peuvent pas partager la mémoire, et la scène ne montre pas un chiffre sur un fil comme un chiffre sur plusieurs.",
      coresNote:
        "Sur un fil, Peras reste derrière TypeScript sur cette image ; sur plusieurs cœurs, il le dépasse, mais pas TypeScript réparti à la main entre des workers. Vos cœurs sont les vôtres : un téléphone en donne à la page moins qu’il n’en a.",
      measureCores: "Mesurer sur plusieurs cœurs",
      coresLeadMeasure:
        "TypeScript sur un fil, de nouveau (A/A), réparti entre des workers, et Peras avec parallel for ; 21 tours de 20 images, sans canvas.",
      coresRatioWorkers: "Temps / TypeScript avec workers, médiane",
      threads: "Fils",
      oneThread: "TypeScript, un fil",
      mapTitle: "Tout ce qui a été mesuré, d’un seul regard",
      againstUsual: "Face au TypeScript tel qu’on l’écrit d’habitude",
      againstTuned: "Face au TypeScript optimisé à la main, ou écrit par un expert",
      mapLead:
        "Le temps de Peras sur celui de TypeScript, échelle logarithmique. À gauche de 1, Peras est plus rapide ; à droite, plus lent. Lu dans les fichiers de résultats du dépôt quand cette page a été construite.",
      faster: "Peras plus rapide",
      equal: "égal, dans le bruit (0,95 à 1,05)",
      slower: "Peras plus lent",
      before: "en novembre 2026",
      band: "bande du contrôle A/A",
      measuredOn: "Mesuré sur",
      bugsTitle: "Les bogues arrêtés",
      bugsLead:
        "Dix-sept bogues d’applications web, écrits comme on les écrit naturellement, et le premier moment où chaque chaîne d’outils les arrête : TypeScript à son plus strict avec typescript-eslint, face à perasc.",
      stops: {
        compile: "compilation",
        run: "exécution",
        silent: "en silence",
        none: "pas un bogue",
      },
      tally: (ts: Record<Stop, number>, p: Record<Stop, number>) =>
        `Arrêtés à la compilation : TypeScript ${String(ts.compile)}, Peras ${String(p.compile)} ; à l’exécution : ${String(ts.run)} et ${String(p.run)} ; en silence : ${String(ts.silent)} et ${String(p.silent)}.`,
      footer:
        "Chaque chiffre a son protocole, enregistré avant la mesure, et ses scripts dans le dépôt. Votre machine n’est pas la nôtre : vos rapports sont les vôtres.",
    }
  : {
      title: "The observatory of Peras",
      lead: "The same frame, drawn right now by your browser twice: on the left by TypeScript, on the right by Peras compiled to WebAssembly. The same pixels, checked as it runs. Under each, a candle burns as the time it spent computing. Then measure on your machine, and see everything the repository has measured, the good and the less good.",
      pause: "Pause",
      play: "Resume",
      same: (n: number) => `same pixels, ${String(n)} checks`,
      differ: "the pixels differ",
      perFrame: (ms: number) => `${ms.toFixed(2)} ms a frame`,
      spent: (s: number) => `${s.toFixed(1)} s computing`,
      candleNote: (r: number) =>
        `The wax burns as the time spent computing: the taller candle spent the least. Here, Peras spent ${r.toFixed(2)} times TypeScript's time.`,
      sceneNote:
        "The scene's times include the page drawing both canvases: they are a picture, not a measure. The measure is below.",
      measureTitle: "Measure on your machine",
      measureLead:
        "The scene stops; TypeScript, Peras, and TypeScript again (the A/A control, which measures the noise) draw 21 rounds of 20 frames with no canvas, the order alternating round by round.",
      measure: "Measure",
      save: "Save as JSON",
      round: (n: number) => `round ${String(n)} of 21`,
      version: "Version",
      ratio: "Time / TypeScript, median (range)",
      ms: "ms a frame, median",
      noisy: "control outside 0.95 to 1.05: the machine was too noisy, the ratio decides nothing",
      quiet: "control within 0.95 to 1.05",
      againName: "TypeScript, again (A/A)",
      winsTitle: "Where Peras wins, measured",
      winsNote:
        "Each figure is read from a results file of the repository when the page is built, with the rival it is measured against and its limit. Where Peras does not win yet is further down, on the map.",
      coresTitle: "On several cores",
      coresLead:
        "The same frame, on every core the page may use: on the left, TypeScript split between Web Workers by hand, as a developer would write it; on the right, Peras with parallel for over its rows, two lines changed. They draw one after the other, never at once.",
      tsCores: "TypeScript, workers",
      perasCores: "Peras, parallel for",
      perCoreFrame: (ms: number, n: number) => `${ms.toFixed(2)} ms a frame, ${String(n)} threads`,
      coresSame: (n: number) =>
        `the same pixels, with each other and with the one-thread scene, ${String(n)} checks`,
      notIsolated:
        "This page is not isolated from other origins here: threads cannot share memory, and the scene does not show a figure on one thread as one on several.",
      coresNote:
        "On one thread, Peras is behind TypeScript on this frame; on several cores it passes it, but not TypeScript split between workers by hand. Your cores are yours: a phone gives the page fewer than it has.",
      measureCores: "Measure on several cores",
      coresLeadMeasure:
        "TypeScript on one thread, again (A/A), split between workers, and Peras with parallel for; 21 rounds of 20 frames, with no canvas.",
      coresRatioWorkers: "Time / TypeScript with workers, median",
      threads: "Threads",
      oneThread: "TypeScript, one thread",
      mapTitle: "Everything measured, at one glance",
      againstUsual: "Against TypeScript as it is usually written",
      againstTuned: "Against TypeScript tuned by hand, or written by an expert",
      mapLead:
        "Peras's time over TypeScript's, on a scale of logarithms. Left of 1, Peras is faster; right of it, slower. Read from the repository's results files when this page was built.",
      faster: "Peras faster",
      equal: "equal, within the noise (0.95 to 1.05)",
      slower: "Peras slower",
      before: "in November 2026",
      band: "the A/A control's band",
      measuredOn: "Measured on",
      bugsTitle: "Bugs stopped",
      bugsLead:
        "Seventeen bugs of web applications, written as they are naturally written, and the earliest point where each toolchain stops them: TypeScript at its strictest with typescript-eslint, against perasc.",
      stops: { compile: "compile", run: "run", silent: "silent", none: "no bug" },
      tally: (ts: Record<Stop, number>, p: Record<Stop, number>) =>
        `Stopped at compile time: TypeScript ${String(ts.compile)}, Peras ${String(p.compile)}; at run time: ${String(ts.run)} and ${String(p.run)}; in silence: ${String(ts.silent)} and ${String(p.silent)}.`,
      footer:
        "Every figure has its protocol, registered before the measure, and its scripts in the repository. Your machine is not ours: your ratios are yours.",
    };
document.documentElement.lang = fr ? "fr" : "en";

const $ = (id: string): HTMLElement => {
  const e = document.getElementById(id);
  if (e === null) throw new Error(`#${id} is missing`);
  return e;
};
const text = (id: string, s: string) => {
  $(id).textContent = s;
};
text("title", T.title);
text("lead", T.lead);
text("scene-note", T.sceneNote);
text("measure-title", T.measureTitle);
text("measure-lead", T.measureLead);
text("measure", T.measure);
text("save", T.save);
text("cores-title", T.coresTitle);
text("wins-title", T.winsTitle);
text("wins-note", T.winsNote);
// --- Where Peras wins (src/wins.ts), read from the results files ------------
{
  const lang = fr ? "fr" : "en";
  /** A paragraph whose **bold** and `code` parts are shown as such. */
  const rich = (s: string, className?: string) => {
    const p = document.createElement("p");
    if (className !== undefined) p.className = className;
    for (const part of s.split(/(\*\*[^*]+\*\*|`[^`]+`)/)) {
      if (part.startsWith("**")) {
        const b = document.createElement("strong");
        b.textContent = part.slice(2, -2);
        p.append(b);
      } else if (part.startsWith("`")) {
        const c = document.createElement("code");
        c.textContent = part.slice(1, -1);
        p.append(c);
      } else p.append(part);
    }
    return p;
  };
  const cards = $("wins-cards");
  const { now, then } = load(page);
  for (const w of now) {
    const card = document.createElement("article");
    card.className = "card";
    const h = document.createElement("h3");
    h.textContent = w.what[lang];
    card.append(h, rich(`${w.figure[lang]}${before(w, then, lang)}`), rich(w.limit[lang], "limit"));
    cards.append(card);
  }
  document.body.dataset.wins = String(cards.childElementCount);
}
text("cores-lead", T.coresLead);
text("ts-cores-who", T.tsCores);
text("peras-cores-who", T.perasCores);
text("measure-cores", T.measureCores);
text("save-cores", T.save);
text("cores-note", T.coresNote);
text("map-title", T.mapTitle);
text("map-lead", T.mapLead);
text("bugs-title", T.bugsTitle);
text("bugs-lead", T.bugsLead);
text("footer", T.footer);

// --- The scene --------------------------------------------------------------

const tsCtx = ($("ts") as HTMLCanvasElement).getContext("2d");
const perasCtx = ($("peras") as HTMLCanvasElement).getContext("2d");
if (tsCtx === null || perasCtx === null) throw new Error("no 2d canvas");
const plasma = new Plasma(W, H);
const lent = __perasHeap.array("u32", W * H);
const perasBytes = () => {
  const v = lent.view();
  // A view of the module's memory, an ArrayBuffer (no threads here).
  return new Uint8ClampedArray(v.buffer as ArrayBuffer, v.byteOffset, v.byteLength);
};

const recent = { ts: [] as number[], peras: [] as number[] };
const spent = { ts: 0, peras: 0 };
let frameNo = 0;
let checks = 0;
let differ = false;
let running = true;

const drawTs = (f: number) => {
  const t0 = performance.now();
  plasma.draw(f * 0.05);
  const ms = performance.now() - t0;
  tsCtx.putImageData(new ImageData(plasma.pixels as Uint8ClampedArray<ArrayBuffer>, W, H), 0, 0);
  return ms;
};
const drawPeras = (f: number) => {
  const t0 = performance.now();
  draw(lent, W, H, f * 0.05);
  const ms = performance.now() - t0;
  perasCtx.putImageData(new ImageData(perasBytes(), W, H), 0, 0);
  return ms;
};
const next = () => {
  void tick();
};
const keep = (xs: number[], x: number) => {
  xs.push(x);
  if (xs.length > 120) xs.shift();
};

async function tick() {
  if (!running) return;
  const f = frameNo++;
  // The one that starts alternates frame by frame.
  let a: number;
  let b: number;
  if (f % 2 === 0) {
    a = drawTs(f);
    b = drawPeras(f);
  } else {
    b = drawPeras(f);
    a = drawTs(f);
  }
  keep(recent.ts, a);
  keep(recent.peras, b);
  spent.ts += a;
  spent.peras += b;
  if (f % 30 === 0) {
    const p = perasBytes();
    const t = plasma.pixels;
    let same = p.length === t.length;
    for (let i = 0; same && i < t.length; i++) if (p[i] !== t[i]) same = false;
    if (!same) differ = true;
    checks++;
  }
  if (f % 10 === 0) show();
  await coresFrame(f);
  requestAnimationFrame(next);
}

function show() {
  text("ts-stats", T.perFrame(summary(recent.ts).median));
  text("peras-stats", T.perFrame(summary(recent.peras).median));
  text("ts-spent", T.spent(spent.ts / 1000));
  text("peras-spent", T.spent(spent.peras / 1000));
  const most = Math.max(spent.ts, spent.peras, 1);
  // The wax left: all of it for no time spent, a fifth for the larger time.
  for (const who of ["ts", "peras"] as const) {
    const wax = Math.max(6, 100 - (80 * spent[who]) / most);
    $(`${who}-wax`).style.height = `${String(wax)}%`;
    $(`${who}-flame`).style.bottom = `${String(wax)}%`;
  }
  if (spent.ts > 0) text("candle-note", T.candleNote(spent.peras / spent.ts));
  const same = $("same");
  same.textContent = differ ? T.differ : T.same(checks);
  same.className = `same ${differ ? "ko" : "ok"}`;
  document.body.dataset.frames = String(frameNo);
  document.body.dataset.same = String(!differ && checks > 0);
}

const pause = $("pause") as HTMLButtonElement;
pause.textContent = T.pause;
pause.addEventListener("click", () => {
  running = !running;
  pause.textContent = running ? T.pause : T.play;
  if (running) requestAnimationFrame(next);
});

// --- The second scene, on several cores (docs/en/observatory.md) -----------

/** TypeScript split between Web Workers by hand, over SharedArrayBuffers. */
interface Split {
  pixels: Uint8ClampedArray;
  threads: number;
  draw(t: number): Promise<void>;
}
function split(): Split {
  const threads = navigator.hardwareConcurrency;
  const buffers = {
    pixels: new SharedArrayBuffer(W * H * 4),
    palette: new SharedArrayBuffer(768),
    columns: new SharedArrayBuffer(W * 8),
    rows: new SharedArrayBuffer(H * 8),
  };
  rowPalette(new Uint8ClampedArray(buffers.palette));
  const columns = new Float64Array(buffers.columns);
  const rows = new Float64Array(buffers.rows);
  const pool = Array.from(
    { length: threads },
    () => new Worker(new URL("./rows-worker.ts", import.meta.url), { type: "module" }),
  );
  const band = Math.ceil(H / threads);
  return {
    pixels: new Uint8ClampedArray(buffers.pixels),
    threads,
    draw: async (t) => {
      rowLines(columns, rows, W, H, t);
      await Promise.all(
        pool.map(
          (worker, k) =>
            new Promise<void>((done) => {
              worker.onmessage = () => {
                done();
              };
              const job: Job = {
                ...buffers,
                width: W,
                t,
                top: k * band,
                bottom: Math.min(H, (k + 1) * band) - 1,
              };
              worker.postMessage(job);
            }),
        ),
      );
    },
  };
}

/** Peras with `parallel for`, its arrays in the module's shared memory. */
const par = {
  pixels: rowsHeap.array("u32", W * H),
  palette: rowsHeap.array("f64", 768),
  columns: rowsHeap.array("f64", W),
  rows: rowsHeap.array("f64", H),
};
prepareRows(par.palette);
const drawPar = (t: number) => {
  drawRows(par.pixels, par.palette, par.columns, par.rows, W, H, t);
};
const parBytes = () => {
  const v = par.pixels.view();
  return new Uint8ClampedArray(v.buffer, v.byteOffset, v.byteLength);
};
const isolated = globalThis.crossOriginIsolated;
const workers = isolated ? split() : undefined;
const tsCoresCtx = ($("ts-cores") as HTMLCanvasElement).getContext("2d");
const perasCoresCtx = ($("peras-cores") as HTMLCanvasElement).getContext("2d");
// A canvas takes no view of shared memory: each frame is copied to be shown,
// outside the time measured.
const plainTs = new Uint8ClampedArray(W * H * 4);
const plainPeras = new Uint8ClampedArray(W * H * 4);
const coresRecent = { ts: [] as number[], peras: [] as number[] };
let coresChecks = 0;
let coresDiffer = false;
if (!isolated) {
  text("cores-same", T.notIsolated);
  ($("measure-cores") as HTMLButtonElement).disabled = true;
}
document.body.dataset.isolated = String(isolated);

async function coresFrame(f: number) {
  if (workers === undefined || tsCoresCtx === null || perasCoresCtx === null) return;
  const t = f * 0.05;
  const timeTs = async () => {
    const t0 = performance.now();
    await workers.draw(t);
    return performance.now() - t0;
  };
  const timePeras = () => {
    const t0 = performance.now();
    drawPar(t);
    return performance.now() - t0;
  };
  let a: number;
  let b: number;
  if (f % 2 === 0) {
    a = await timeTs();
    b = timePeras();
  } else {
    b = timePeras();
    a = await timeTs();
  }
  keep(coresRecent.ts, a);
  keep(coresRecent.peras, b);
  plainTs.set(workers.pixels);
  plainPeras.set(parBytes());
  tsCoresCtx.putImageData(new ImageData(plainTs, W, H), 0, 0);
  perasCoresCtx.putImageData(new ImageData(plainPeras, W, H), 0, 0);
  if (f % 30 === 0) {
    // The one-thread scene drew the same frame just before.
    const one = plasma.pixels;
    let same = one.length === plainTs.length;
    for (let i = 0; same && i < one.length; i++) {
      if (plainTs[i] !== one[i] || plainPeras[i] !== one[i]) same = false;
    }
    if (!same) coresDiffer = true;
    coresChecks++;
  }
  if (f % 10 === 0) {
    text("ts-cores-stats", T.perCoreFrame(summary(coresRecent.ts).median, workers.threads));
    text(
      "peras-cores-stats",
      T.perCoreFrame(summary(coresRecent.peras).median, rowsHeap.threads()),
    );
    const same = $("cores-same");
    same.textContent = coresDiffer ? T.differ : T.coresSame(coresChecks);
    same.className = `same ${coresDiffer ? "ko" : "ok"}`;
    document.body.dataset.coresSame = String(!coresDiffer && coresChecks > 0);
    document.body.dataset.coresThreads = String(rowsHeap.threads());
  }
}

// --- The visitor's measure on several cores ---------------------------------

let lastCores: Rounds | undefined;
const coresButton = $("measure-cores") as HTMLButtonElement;
const saveCores = $("save-cores") as HTMLButtonElement;
coresButton.addEventListener("click", () => {
  if (workers === undefined) return;
  void (async () => {
    const wasRunning = running;
    running = false;
    coresButton.disabled = true;
    const one = new Plasma(W, H);
    const again = new Plasma(W, H);
    lastCores = await measure(
      [
        {
          name: T.oneThread,
          draw: (f) => {
            one.draw(f * 0.05);
          },
        },
        {
          name: T.againName,
          draw: (f) => {
            again.draw(f * 0.05);
          },
        },
        { name: T.tsCores, draw: (f) => workers.draw(f * 0.05) },
        {
          name: T.perasCores,
          draw: (f) => {
            drawPar(f * 0.05);
          },
        },
      ],
      21,
      20,
      () => performance.now(),
      async (n) => {
        text("progress-cores", T.round(n));
        await new Promise((r) => setTimeout(r, 0));
      },
    );
    const table = $("measured-cores") as HTMLTableElement;
    table.hidden = false;
    table.replaceChildren();
    const head = table.insertRow();
    for (const h of [T.version, T.threads, T.ratio, T.coresRatioWorkers, T.ms]) {
      const th = document.createElement("th");
      th.textContent = h;
      head.append(th);
    }
    const byWorkers = lastCores.times[T.tsCores] ?? [];
    const threadsOf: Record<string, number> = {
      [T.tsCores]: workers.threads,
      [T.perasCores]: rowsHeap.threads(),
    };
    for (const [name, ratios] of Object.entries(lastCores.ratios)) {
      const r = summary(ratios);
      const times = lastCores.times[name] ?? [];
      const w = summary(times.map((t, i) => t / (byWorkers[i] ?? Number.NaN)));
      const ms = summary(times.map((t) => t / 20));
      const row = table.insertRow();
      row.insertCell().textContent = name;
      for (const value of [
        String(threadsOf[name] ?? 1),
        `${r.median.toFixed(3)} (${r.low.toFixed(3)} – ${r.high.toFixed(3)})`,
        w.median.toFixed(3),
        ms.median.toFixed(2),
      ]) {
        const c = row.insertCell();
        c.className = "n";
        c.textContent = value;
      }
    }
    const control = summary(lastCores.ratios[T.againName] ?? []).median;
    text(
      "progress-cores",
      `${/(Chrome|Firefox|Safari)\/[\d.]+/.exec(navigator.userAgent)?.[0] ?? ""}, ${String(navigator.hardwareConcurrency)} · ${control >= 0.95 && control <= 1.05 ? T.quiet : T.noisy}`,
    );
    document.body.dataset.measuredCores = "true";
    coresButton.disabled = false;
    saveCores.disabled = false;
    running = wasRunning;
    if (running) requestAnimationFrame(next);
  })();
});
saveCores.addEventListener("click", () => {
  if (lastCores === undefined) return;
  const blob = new Blob(
    [
      JSON.stringify(
        {
          protocol: "docs/en/observatory.md, the second scene",
          browser: navigator.userAgent,
          processors: navigator.hardwareConcurrency,
          threads: { workers: workers?.threads ?? 1, peras: rowsHeap.threads() },
          rounds: 21,
          frames: 20,
          ...lastCores,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "peras-observatory-cores.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

// --- The visitor's measure --------------------------------------------------

let last: Rounds | undefined;
const button = $("measure") as HTMLButtonElement;
const save = $("save") as HTMLButtonElement;
button.addEventListener("click", () => {
  void (async () => {
    const wasRunning = running;
    running = false;
    button.disabled = true;
    const again = new Plasma(W, H);
    last = await measure(
      [
        {
          name: "TypeScript",
          draw: (f) => {
            plasma.draw(f * 0.05);
          },
        },
        {
          name: "Peras",
          draw: (f) => {
            draw(lent, W, H, f * 0.05);
          },
        },
        {
          name: T.againName,
          draw: (f) => {
            again.draw(f * 0.05);
          },
        },
      ],
      21,
      20,
      () => performance.now(),
      async (n) => {
        text("progress", T.round(n));
        await new Promise((r) => setTimeout(r, 0));
      },
    );
    const table = $("measured") as HTMLTableElement;
    table.hidden = false;
    table.replaceChildren();
    const head = table.insertRow();
    for (const h of [T.version, T.ratio, T.ms]) {
      const th = document.createElement("th");
      th.textContent = h;
      head.append(th);
    }
    for (const [name, ratios] of Object.entries(last.ratios)) {
      const r = summary(ratios);
      const ms = summary((last.times[name] ?? []).map((t) => t / 20));
      const row = table.insertRow();
      row.insertCell().textContent = name;
      const c = row.insertCell();
      c.className = "n";
      c.textContent = `${r.median.toFixed(3)} (${r.low.toFixed(3)} – ${r.high.toFixed(3)})`;
      const d = row.insertCell();
      d.className = "n";
      d.textContent = ms.median.toFixed(2);
    }
    const control = summary(last.ratios[T.againName] ?? []).median;
    text(
      "progress",
      `${/(Chrome|Firefox|Safari)\/[\d.]+/.exec(navigator.userAgent)?.[0] ?? ""}, ${String(navigator.hardwareConcurrency)} · ${control >= 0.95 && control <= 1.05 ? T.quiet : T.noisy}`,
    );
    document.body.dataset.measured = "true";
    button.disabled = false;
    save.disabled = false;
    running = wasRunning;
    if (running) requestAnimationFrame(next);
  })();
});
save.addEventListener("click", () => {
  if (last === undefined) return;
  const blob = new Blob(
    [
      JSON.stringify(
        {
          protocol: "docs/en/observatory.md",
          browser: navigator.userAgent,
          processors: navigator.hardwareConcurrency,
          rounds: 21,
          frames: 20,
          ...last,
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "peras-observatory.json";
  a.click();
  URL.revokeObjectURL(a.href);
});

// --- The recorded figures ---------------------------------------------------

// Each figure against the TypeScript it was measured against: as it is
// usually written, then tuned by hand, since they are not the same rival.
const measured = (folder: string): Measured[] => {
  const of = (name: string, file = "RESULTS.md") => page(`bench/${name}/${folder}${file}`);
  return [
    ...stream(of("stream")).map((m) => ({ ...m, label: `${m.label} · 0015` })),
    ...candle(of("candle")).map((m) => ({ ...m, label: `${m.label} · 0013` })),
    ...demo(of("demo")),
    ...frames(of("frame")).map((m) => ({ ...m, label: `${m.label} · 0047` })),
    // A3 is decision 0047's row, with its framebuffer.
    ...applications(of("next"))
      .filter((m) => !m.label.startsWith("A3"))
      .map((m) => ({ ...m, label: `${m.label} · 0046` })),
    ...kernels(of("browser")),
    ...cores(of("frame", "PARALLEL.md")),
  ];
};
// The median of the passes, and the figure of November each replaced.
const recorded = since(middleOf(PASSES.map(measured)), measured(BEFORE));
type Row = Measured | { heading: string };
const rows: Row[] = [
  { heading: T.againstUsual },
  ...recorded.filter((m) => (m.against ?? "usual") === "usual"),
  { heading: T.againstTuned },
  ...recorded.filter((m) => m.against === "tuned"),
];
const svgNs = "http://www.w3.org/2000/svg";
function mapChart() {
  const svg = $("map") as unknown as SVGSVGElement;
  const rowH = 34;
  const left = 260;
  const width = 860;
  const height = 40 + rows.length * rowH + 30;
  svg.setAttribute("viewBox", `0 0 ${String(width)} ${String(height)}`);
  svg.setAttribute("width", String(width));
  svg.setAttribute("aria-label", T.mapTitle);
  const lo = Math.log(0.0625);
  const hi = Math.log(8);
  const x = (v: number) => left + ((Math.log(v) - lo) / (hi - lo)) * (width - left - 20);
  const el = (name: string, attrs: Record<string, string | number>, body?: string) => {
    const e = document.createElementNS(svgNs, name);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
    if (body !== undefined) e.textContent = body;
    svg.append(e);
    return e;
  };
  for (const v of [0.0625, 0.125, 0.25, 0.5, 1, 2, 4, 8]) {
    el("line", { x1: x(v), x2: x(v), y1: 24, y2: height - 24, class: v === 1 ? "one" : "axis" });
    const tick = v < 0.2 ? `1/${String(1 / v)}` : String(v);
    el("text", { x: x(v), y: 16, "text-anchor": "middle" }, tick);
  }
  el("text", { x: x(0.0625), y: height - 6 }, `← ${T.faster}`);
  el("text", { x: x(8), y: height - 6, "text-anchor": "end" }, `${T.slower} →`);
  rows.forEach((row, i) => {
    const y = 40 + i * rowH;
    if ("heading" in row) {
      el("text", { x: 0, y: y + 4, "font-weight": 600 }, row.heading);
      return;
    }
    const m = row;
    el("text", { x: 0, y: y + 4 }, m.label);
    const c = m.control;
    if (c !== undefined) {
      const a = Math.min(c.low ?? c.median, c.median);
      const b = Math.max(c.high ?? c.median, c.median);
      el("rect", {
        x: x(Math.max(a, 0.0625)),
        y: y - 9,
        width: Math.max(2, x(Math.min(b, 8)) - x(Math.max(a, 0.0625))),
        height: 18,
        rx: 4,
        fill: "var(--line)",
        opacity: 0.6,
      });
    }
    const p = m.peras;
    if (p.low !== undefined && p.high !== undefined) {
      el("line", {
        x1: x(Math.max(p.low, 0.0625)),
        x2: x(Math.min(p.high, 8)),
        y1: y,
        y2: y,
        stroke: "var(--peras)",
        "stroke-width": 2,
      });
    }
    if (m.before !== undefined) {
      el("circle", { cx: x(m.before.median), cy: y, r: 5, fill: "none", stroke: "var(--muted)" });
      el("line", {
        x1: x(m.before.median),
        x2: x(p.median),
        y1: y,
        y2: y,
        stroke: "var(--muted)",
        "stroke-dasharray": "2 3",
      });
    }
    // As it is written beside the dot: within 0.95 to 1.05, the noise an A/A
    // control measures (M042), equal.
    const said = Number(p.median.toFixed(2));
    el("circle", {
      cx: x(p.median),
      cy: y,
      r: 7,
      fill: said < 0.95 ? "var(--good)" : said > 1.05 ? "var(--bad)" : "var(--muted)",
    });
    // The figure to the right of everything drawn on the row.
    const right = Math.max(p.median, p.high ?? 0, Math.min(m.before?.median ?? 0, 8));
    el("text", { x: Math.min(x(right) + 12, width - 40), y: y + 4 }, p.median.toFixed(2));
  });
  $("map-legend").innerHTML = "";
  for (const [color, label] of [
    ["var(--good)", T.faster],
    ["var(--bad)", T.slower],
    ["var(--muted)", T.equal],
    ["var(--muted)", T.before],
    ["var(--line)", T.band],
  ] as const) {
    const s = document.createElement("span");
    const d = document.createElement("span");
    d.className = "dot";
    d.style.background = color;
    s.append(d, label);
    $("map-legend").append(s);
  }
  text(
    "map-source",
    `${T.measuredOn} ${machine(page("bench/frame/RESULTS.md"))} — bench/frame/RESULTS.md, bench/next/RESULTS.md.`,
  );
}

function bugMatrix() {
  const list = bugs(page("bench/web-bugs/RESULTS.md"));
  const grid = $("bugs");
  grid.replaceChildren();
  for (const h of ["", "TypeScript", "Peras"]) {
    const s = document.createElement("strong");
    s.textContent = h;
    grid.append(s);
  }
  const cells: HTMLElement[] = [];
  for (const b of list) {
    const name = document.createElement("span");
    name.textContent = `${b.name} (${b.kind})`;
    grid.append(name);
    for (const who of [b.typescript, b.peras]) {
      const c = document.createElement("span");
      c.className = `cell ${who}`;
      c.textContent = T.stops[who];
      grid.append(c);
      cells.push(c);
    }
  }
  // The cells come in one by one when the matrix is seen.
  const reveal = () => {
    cells.forEach((c, i) =>
      setTimeout(() => {
        c.classList.add("shown");
      }, i * 40),
    );
  };
  if ("IntersectionObserver" in window) {
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        reveal();
        seen.disconnect();
      }
    });
    seen.observe(grid);
  } else reveal();
  text("bugs-tally", T.tally(tally(list, "typescript"), tally(list, "peras")));
}

// The third scene; its replay, drawn at a chosen instant, is what
// scripts/mnemosyne-showcase.mjs records for the READMEs.
(globalThis as unknown as { __mnemosyne: Replay }).__mnemosyne = mountMnemosyne($("mnemosyne"), fr);
mapChart();
bugMatrix();
show();
document.body.dataset.ready = "true";
requestAnimationFrame(next);
