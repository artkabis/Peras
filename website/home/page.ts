// The home page in HTML: what Peras is, shown by itself, and the way to
// everything the site holds. One page in each language, the same parts.
import { createHighlighter, type Highlighter, type LanguageRegistration } from "shiki";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Race } from "../../examples/observatory/src/races.ts";
import type { Lang } from "../nav.ts";
import { address, googleVerification, repository, served } from "../site.ts";
import { facts, home, type Entry, type Facts, type Shown } from "./data.ts";
import { homeWords, type HomeWords, type Lab } from "./words.ts";

/** A file of the repository, on GitHub. */
const source = (path: string): string => `${repository}/blob/main/${path}`;

const escape = (text: string): string =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** French writes a space no line breaks at before `: ; ! ?`, inside « » and in
 * its numbers; the words are written with plain ones. */
const spaced = (text: string, lang: Lang): string =>
  lang === "fr"
    ? text
        .replace(/ ([:;!?»])/g, "\u00a0$1")
        .replace(/« /g, "«\u00a0")
        .replace(/(\d) (?=\d{3}\b)/g, "$1\u202f")
    : text;

/** A text of ours: escaped, spaced, its `code` and **strong** parts marked. */
const prose = (text: string, lang: Lang): string =>
  escape(spaced(text, lang))
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

const fill = (text: string, values: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));

let ready: Promise<Highlighter> | undefined;
/** The site's own grammar and colours for Peras, both themes at once. */
const highlighter = (): Promise<Highlighter> =>
  (ready ??= createHighlighter({
    themes: ["github-light", "github-dark"],
    langs: [
      JSON.parse(
        readFileSync(join(home, "..", "src", "peras.tmLanguage.json"), "utf8"),
      ) as LanguageRegistration,
    ],
  }));

const coloured = async (code: string): Promise<string> =>
  (await highlighter()).codeToHtml(code, {
    lang: "peras",
    themes: { light: "github-light", dark: "github-dark" },
    defaultColor: false,
  });

/** One declaration of a file, from the line that opens it to the `}` that ends it. */
function cut(file: string, from: string): string {
  const lines = readFileSync(join(home, "src", file), "utf8").split("\n");
  const at = lines.findIndex((line) => line.startsWith(from));
  const end = lines.indexOf("}", at);
  if (at < 0 || end < 0) throw new Error(`${file}: no ${from}`);
  return lines.slice(at, end + 1).join("\n");
}

/** A bug: its code, the place the compiler refuses under it, and what it says. */
async function bug(shown: Shown, name: string, text: string, w: HomeWords, lang: Lang) {
  const { refusal } = shown;
  const id = shown.file.replace(/^.*\/|\.\w+$/g, "");
  const lines = shown.source.trimEnd().split("\n");
  // The refused line, with what holds it: a few lines before and after.
  const first = Math.max(1, Math.min(refusal.line - 6, lines.length - 9));
  const last = Math.min(lines.length, first + 10);
  const code = await coloured(lines.slice(first - 1, last).join("\n"));
  let line = first - 1;
  const marked = code.replace(/<span class="line">/g, (span) => {
    line += 1;
    return line === refusal.line
      ? span.replace(
          'class="line"',
          `class="line refused" style="--from:${String(refusal.from - 1)};--wide:${String(refusal.to - refusal.from)}"`,
        )
      : span;
  });
  return `<div class="bug" role="tabpanel" id="bug-${id}" aria-labelledby="tab-${id}">
  <p class="bug-what"><strong>${prose(name, lang)}.</strong> ${prose(text, lang)}</p>
  <div class="bug-code" style="--first:${String(first)}">${marked}</div>
  <div class="bug-said">
    <p class="bug-title"><span class="code">${refusal.code}</span> ${prose(refusal.said, lang)}</p>
    <p class="bug-place">${escape(shown.file.replace(/^.*\//, ""))}:${String(refusal.line)}:${String(refusal.from)} · ${prose(refusal.label, lang)}</p>
    <dl><dt>${w.bugs.why}</dt><dd>${prose(firstSentences(refusal.why), lang)}</dd><dt>${w.bugs.fix}</dt><dd>${prose(refusal.fix, lang)}</dd></dl>
    <ul class="bug-verdicts"><li class="${shown.typescript === "silent" ? "bad" : "even"}">${w.bugs.typescript[shown.typescript]}</li><li class="good">${w.bugs.peras}</li></ul>
  </div>
</div>`;
}

/** The first sentences of a cause, as many as fit in a few lines. */
function firstSentences(text: string): string {
  const sentences = text.match(/[^.]+\.(?=\s|$)/g) ?? [text];
  let out = "";
  for (const sentence of sentences) {
    if (out !== "" && out.length + sentence.length > 260) break;
    out += sentence;
  }
  return out;
}

const card = (one: Lab, up: string, lang: Lang): string =>
  `<li class="lab-${one.id}"><a href="${up}${one.href}"><img src="${up}src/pictures/${one.id}.webp" alt="${escape(spaced(one.alt, lang))}" width="960" height="600" loading="lazy" decoding="async" /><span class="lab-words"><strong>${prose(one.name, lang)}</strong><span>${prose(one.text, lang)}</span></span></a></li>`;

const listOf = (pages: readonly Entry[], up: string, lang: Lang): string =>
  `<ul>${pages
    .map(
      (page) =>
        `<li><a href="${up}${lang}/${served(page.path)}">${prose(page.title, lang)}</a></li>`,
    )
    .join("")}</ul>`;

/** The whole page, in `lang`; `up` leads from it back to the site's root. */
/** What each does, drawn at its size: the races, the memory, the bugs. */
function measures(f: Facts, w: HomeWords, lang: Lang): string {
  const { figures: said } = w;
  const heat = (race: Race): string => {
    const lane = (who: "peras" | "usual" | "tuned"): string =>
      race[who] === undefined ? "" : `<i class="${who}" style="--go: ${race[who].toFixed(3)}"></i>`;
    return `<li class="heat">
        <p class="heat-name"><a href="${source(race.source)}">${prose(race.name[lang], lang)}</a><span>${prose(race.said[lang], lang)}</span></p>
        <p class="heat-figure">${prose(race.figure[lang], lang)}<span>${prose(race.how[lang], lang)}</span></p>
        <div class="lanes" aria-hidden="true">${lane("peras")}${lane("usual")}${lane("tuned")}</div>
      </li>`;
  };
  const group = (first: Race["first"]): string => {
    const all = f.races.filter((race) => race.first === first);
    return all.length === 0
      ? ""
      : `<h3>${prose(said.first[first], lang)}</h3>
      <ul class="heats ${first}-first">${all.map(heat).join("")}</ul>`;
  };
  const number = (x: number, digits: number): string =>
    x.toLocaleString(lang === "fr" ? "fr-FR" : "en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  const lit = Math.round(100 * f.memory.mid);
  const grains = Array.from({ length: 100 }, (_, i) => (i < lit ? "<b></b>" : "<i></i>")).join("");
  const stops = Object.keys(said.stops) as (keyof typeof said.stops)[];
  const toll = (who: "typescript" | "peras"): string => {
    const told = stops.map((stop) => `${String(f.bugs[who][stop])} ${said.stops[stop]}`).join(", ");
    return `<p>${who === "peras" ? "Peras" : "TypeScript"}</p>
      <div class="toll ${who === "peras" ? "peras" : "usual"}" role="img" aria-label="${escape(spaced(told, lang))}">${stops
        .map((stop) => `<i class="${stop}"></i>`.repeat(f.bugs[who][stop]))
        .join("")}</div>`;
  };
  return `<div class="measures">
    <div class="race">
      <ul class="who"><li class="peras">${said.peras}</li><li class="usual">${prose(said.usual, lang)}</li><li class="tuned">${prose(said.tuned, lang)}</li></ul>
      <button type="button" class="again" hidden>${prose(said.again, lang)}</button>
      ${group("peras")}
      ${group("tuned")}
    </div>
    <div class="tile">
      <div class="grains" aria-hidden="true">${grains}</div>
      <h3>${prose(fill(said.memory.heading, { share: number(f.memory.mid, 2) }), lang)}</h3>
      <p>${prose(fill(said.memory.text, { bytes: number(f.bytes.mid, 1) }), lang)} <a href="${source("bench/data/RESULTS.md")}">${said.results}</a></p>
    </div>
    <div class="tile">
      ${toll("typescript")}
      ${toll("peras")}
      <h3>${prose(said.bugs.heading(f.bugs.peras.silent, f.bugs.typescript.silent), lang)}</h3>
      <p>${prose(fill(said.bugs.text, { all: f.bugs.all }), lang)} <a href="${source("bench/web-bugs/RESULTS.md")}">${said.results}</a></p>
      <ul class="stops">${stops.map((stop) => `<li><i class="${stop}"></i>${prose(said.stops[stop], lang)}</li>`).join("")}</ul>
    </div>
  </div>`;
}

export async function page(lang: Lang, up: string, atRoot: boolean): Promise<string> {
  const w = homeWords[lang];
  const other: Lang = lang === "en" ? "fr" : "en";
  const f: Facts = facts(
    lang,
    w.bugs.list.map((one) => one.file),
  );
  const doc = (path: string): string => `${up}${lang}/${served(path)}`;
  const link = (path: string): string => {
    const title = f.titles.get(path);
    if (title === undefined) throw new Error(`the home page names docs/${lang}/${path}.md`);
    return `<a href="${doc(path)}">${prose(title, lang)}</a>`;
  };
  const own = lang === "en" ? address : `${address}fr/`;
  const bugsShown = await Promise.all(
    w.bugs.list.map((one) => {
      const shown = f.shown.get(one.file);
      if (shown === undefined) throw new Error(one.file);
      return bug(shown, one.name, one.text, w, lang);
    }),
  );
  const mode = async (kind: "peras" | "apeiron", sign: string, code: string): Promise<string> => {
    const m = w.modes[kind];
    return `<article class="mode mode-${kind}">
      <p class="mode-sign" aria-hidden="true">${sign}</p>
      <h3>${prose(m.name, lang)}</h3>
      <p class="mode-file"><code>${m.file}</code> ${prose(m.what, lang)}</p>
      <p>${prose(m.text, lang)}</p>
      <p class="mode-code">${prose(m.code, lang)}</p>
      ${await coloured(code)}
    </article>`;
  };
  const states = [
    ...w.state.list.map((one) => ({
      name: fill(one.name, { version: f.version }),
      text: fill(one.text, { phases: lang === "fr" ? inFrench(f.phases) : inEnglish(f.phases) }),
    })),
    ...(f.published ? [] : [w.state.npm]),
  ];
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escape(spaced(w.title, lang))}</title>
<meta name="description" content="${escape(spaced(w.description, lang))}" />
${atRoot ? `<meta name="google-site-verification" content="${googleVerification}" />\n` : ""}<link rel="canonical" href="${own}" />
<link rel="alternate" hreflang="en" href="${address}" />
<link rel="alternate" hreflang="fr" href="${address}fr/" />
<link rel="alternate" hreflang="x-default" href="${address}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Peras" />
<meta property="og:url" content="${own}" />
<meta property="og:locale" content="${lang === "fr" ? "fr_FR" : "en_GB"}" />
<meta property="og:title" content="${escape(spaced(w.title, lang))}" />
<meta property="og:description" content="${escape(spaced(w.description, lang))}" />
<meta property="og:image" content="${address}share.jpg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="${escape(spaced(w.picture, lang))}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="theme-color" content="#0b0c10" />
<link rel="icon" href="${up}mark.svg" type="image/svg+xml" />
<script>${atRoot ? `try{const l=localStorage.getItem("peras-lang");if(l==="fr"||(l===null&&/^fr\\b/i.test(navigator.language)))location.replace("fr/index.html"+location.hash)}catch{}` : ""}try{const t=localStorage.getItem("peras-theme");if(t)document.documentElement.dataset.theme=t}catch{}</script>
<noscript><style>.tabs, .forms { display: none !important; }</style></noscript>
<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: "Peras",
    description: w.description,
    url: own,
    codeRepository: repository,
    license: ["https://spdx.org/licenses/MIT", "https://spdx.org/licenses/Apache-2.0"],
    author: { "@type": "Person", name: "Artkabis", url: "https://github.com/artkabis" },
  }).replaceAll("<", "\\u003c")}</script>
<link rel="stylesheet" href="${up}src/home.css" />
<script type="module" src="${up}src/main.ts"></script>
</head>
<body data-lang="${lang}">
<a class="skip" href="#content">${prose(w.skip, lang)}</a>
<header class="bar">
  <a class="brand" href="#top"><span class="mark" aria-hidden="true">Π</span> Peras</a>
  <nav aria-label="Peras">
    <a href="#bugs">${w.nav.bugs}</a>
    <a href="#figures">${w.nav.figures}</a>
    <a href="#lab">${w.nav.lab}</a>
    <a href="${doc("index")}">${w.nav.docs}</a>
  </nav>
  <a class="lang" href="${up}${other === "en" && atRoot ? "" : `${other}/`}index.html" hreflang="${other}" lang="${other}" data-lang="${other}">${w.other}</a>
  <button class="theme" type="button" aria-label="${w.theme}" title="${w.theme}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/></svg></button>
  <a class="github" href="${repository}">GitHub</a>
</header>
<main id="content">
<section class="hero" id="top">
  <canvas id="sky" role="img" aria-label="${escape(spaced(w.picture, lang))}"></canvas>
  <div class="hero-words">
    <p class="origin">${prose(w.origin, lang)}</p>
    <h1>${prose(w.heading, lang).replace(", ", ",<br />")}</h1>
    <p class="lead">${prose(w.lead, lang)}</p>
    <p class="acts"><a class="act first" href="${doc("try")}">${prose(w.tryIt, lang)}</a> <a class="act" href="${doc("guide/getting-started")}">${prose(w.start, lang)}</a></p>
    ${f.published ? `<p class="install"><code>${escape(w.install)}</code></p>` : ""}
  </div>
  <div class="hero-foot">
    <div class="forms" role="group" aria-label="${escape(w.forms)}">
      <button type="button" data-form="peras" aria-pressed="true"><span aria-hidden="true">Π</span> ${prose(w.limit, lang)}</button>
      <button type="button" data-form="apeiron" aria-pressed="false"><span aria-hidden="true">∞</span> ${prose(w.unlimited, lang)}</button>
    </div>
    <p class="live" id="live" data-text="${escape(spaced(w.live, lang))}"></p>
  </div>
</section>

<section class="part" id="bugs">
  <h2>${prose(w.bugs.heading, lang)}</h2>
  <p class="part-text">${prose(fill(w.bugs.text, { all: f.bugs.all, typescript: f.bugs.typescript.silent, peras: f.bugs.peras.silent }), lang)}</p>
  <div class="tabs" role="tablist" aria-label="${escape(w.bugs.tabs)}">${w.bugs.list
    .map(
      (one, i) =>
        `<button type="button" role="tab" id="tab-${one.file}" aria-controls="bug-${one.file}" aria-selected="${String(i === 0)}">${prose(one.name, lang)}</button>`,
    )
    .join("")}</div>
  ${bugsShown.join("\n  ")}
  <p class="more"><a href="${source("bench/web-bugs/RESULTS.md")}">${prose(w.bugs.more, lang)}</a></p>
</section>

<section class="part" id="modes">
  <h2>${prose(w.modes.heading, lang)}</h2>
  <p class="part-text">${prose(w.modes.text, lang)}</p>
  <div class="modes">
    ${await mode("peras", "Π", cut("dust.peras", "export fn scatter("))}
    ${await mode("apeiron", "∞", cut("bugs.apeiron", "export fn listen("))}
  </div>
  <p class="more"><a href="${doc("guide/javascript")}">${prose(w.modes.more, lang)}</a></p>
</section>

<section class="part" id="figures">
  <h2>${prose(w.figures.heading, lang)}</h2>
  <p class="part-text">${prose(w.figures.text, lang)}</p>
  ${measures(f, w, lang)}
  <p class="but">${prose(w.figures.but, lang)}</p>
  <p class="more"><a href="${doc("why")}">${prose(w.figures.more, lang)}</a> <a href="${up}observatory/index.html?lang=${lang}">${prose(w.figures.live, lang)}</a></p>
</section>

<section class="part wide" id="lab">
  <h2>${prose(w.lab.heading, lang)}</h2>
  <p class="part-text">${prose(w.lab.text, lang)}</p>
  <ul class="lab">${w.lab.list.map((one) => card(one, up, lang)).join("")}</ul>
</section>

<section class="part" id="docs">
  <h2>${prose(w.docs.heading, lang)}</h2>
  <p class="part-text">${prose(w.docs.text, lang)}</p>
  <div class="ways">${w.docs.ways
    .map(
      (way) =>
        `<article><h3>${prose(way.name, lang)}</h3><p>${prose(way.text, lang)}</p><ul>${way.pages.map((path) => `<li>${link(path)}</li>`).join("")}</ul></article>`,
    )
    .join("")}</div>
  <p class="more"><a href="${doc("index")}">${prose(w.docs.more, lang)}</a></p>
</section>

<section class="part" id="state">
  <h2>${prose(w.state.heading, lang)}</h2>
  <dl class="state">${states.map((one) => `<div><dt>${prose(one.name, lang)}</dt><dd>${prose(one.text, lang)}</dd></div>`).join("")}</dl>
  <p class="more"><a href="${doc("reference/status")}">${prose(w.state.works, lang)}</a> <a href="${doc("ideas")}">${prose(w.state.ideas, lang)}</a></p>
</section>
</main>

<footer class="plan">
  <h2>${prose(w.plan.heading, lang)}</h2>
  <div class="plan-parts">
    <section><h3>${w.plan.lab}</h3><ul>${w.lab.list.map((one) => `<li><a href="${up}${one.href}">${prose(one.name, lang)}</a></li>`).join("")}</ul></section>
    ${f.sections.map((section) => `<section><h3>${prose(section.title, lang)}</h3>${listOf(section.pages, up, lang)}</section>`).join("\n    ")}
    <section><h3>${w.plan.project}</h3><ul><li><a href="${repository}">${w.plan.source}</a></li><li><a href="${source(lang === "fr" ? "CHANGELOG.fr.md" : "CHANGELOG.md")}">${w.plan.changes}</a></li><li><a href="${repository}/issues">${w.plan.questions}</a></li><li><a href="${source("LICENSE-MIT")}">${w.plan.licence} MIT</a></li><li><a href="${source("LICENSE-APACHE")}">${w.plan.licence} Apache 2.0</a></li></ul></section>
  </div>
  <details><summary>${prose(fill(w.plan.decisions, { count: f.decisions.length }), lang)}</summary>${listOf(f.decisions, up, lang)}</details>
  <details><summary>${prose(w.plan.errors, lang)}</summary>${listOf(f.errors, up, lang)}</details>
</footer>
</body>
</html>
`;
}

const inEnglish = (n: number): string =>
  ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"][n] ?? String(n);
const inFrench = (n: number): string =>
  ["zéro", "une", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf"][n] ?? String(n);
