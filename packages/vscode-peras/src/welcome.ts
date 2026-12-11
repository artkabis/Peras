// The welcome and help page of the extension (idea I031): what Peras is, its
// measured strengths, how to start, every feature and command, and the
// licence. Dark, its content a bright blue with a light glow, as the owner
// asked; no script, its links VS Code's commands or the repository's pages.
// The figures are the README's "Why Peras", generated from the results files,
// copied in at build time (vite.config.ts): nothing here is claimed that the
// repository has not measured.

import * as vscode from "vscode";

declare const __PERAS_WHY__: { en: string[]; fr: string[] };

const repository = "https://github.com/artkabis/Peras";

interface Words {
  tagline: string;
  intro: string;
  modes: [string, string];
  why: string;
  whyNote: string;
  start: string;
  steps: [string, string][];
  help: string;
  features: [string, string][];
  commands: string;
  commandList: [string, string][];
  settings: string;
  settingList: [string, string][];
  licence: string;
  licenceText: string;
  links: string;
  docs: string;
  playground: string;
  observatory: string;
  copyright: string;
}

const en: Words = {
  tagline: "The limit that gives the web its form.",
  intro:
    "Peras is a web language with TypeScript's syntax and Rust-grade rigour. Every error is caught as you type, explained with its cause and its fix, before the code ever runs.",
  modes: [
    "<b>.peras</b>, the limit: compiled to WebAssembly, exact memory without a garbage collector, every block released where the compiler proves it can be.",
    "<b>.apeiron</b>, the unlimited: compiled to JavaScript, disciplined by the compiler, the DOM, events, <code>fetch</code>, timers, storage and JSON typed.",
  ],
  why: "Why Peras, measured",
  whyNote:
    "Each figure is read from its results file, with the rival it is measured against and its limit.",
  start: "Start in four steps",
  steps: [
    ["Create a project", "Vite, Vitest and a first module, ready to run."],
    ["Open a .peras file", "Highlighting, errors as you type, hover and completion."],
    ["Save", "The module's size and the functions that use SIMD, in the status bar."],
    ["Run the tests", "The <code>test</code> blocks of your files, with Vitest."],
  ],
  help: "What the extension does",
  features: [
    [
      "Errors as you type",
      "Each with its excerpt, its cause and its fix, as perasc check reports it.",
    ],
    ["Explain an error", "The light bulb on an error, or the command: the page of its code."],
    ["Hover", "The type of a name and what it is."],
    ["Go to definition, find references", "F12 and Shift+F12, across imported files."],
    ["Outline", "Functions, structures and enumerations of the file."],
    ["Completion", "Names in scope, and fields after a dot."],
    ["Format", "Shift+Alt+F, as perasc fmt prints it."],
    ["Help to optimize", "On save: the module's bytes and the functions that use SIMD."],
  ],
  commands: "Commands",
  commandList: [
    ["peras.welcome", "Peras: Welcome and Help"],
    ["peras.create", "Peras: Create a Project"],
    ["peras.build", "Peras: Build This File"],
    ["peras.test", "Peras: Run the Tests"],
    ["peras.explain", "Peras: Explain an Error"],
    ["peras.restart", "Peras: Restart"],
  ],
  settings: "Settings",
  settingList: [
    ["peras.perasc", "The perasc to run, perasc on the PATH by default."],
    ["peras.delay", "Milliseconds after the last keystroke before errors are asked again."],
    ["peras.optimize", "The module's size and SIMD on save."],
  ],
  licence: "Licence",
  licenceText:
    "Peras and this extension are free software under the MIT or the Apache 2.0 licence, at your choice: use them, change them and ship them, in open or closed products, keeping the notice. The programs you compile with Peras are yours.",
  links: "Go further",
  docs: "Documentation",
  playground: "Playground",
  observatory: "Observatory",
  copyright: "Copyright © 2026 Artkabis and the Peras contributors",
};

const fr: Words = {
  tagline: "La limite qui donne au web sa forme.",
  intro:
    "Peras est un langage du web à la syntaxe de TypeScript et à la rigueur de Rust. Chaque erreur est trouvée pendant la frappe, expliquée avec sa cause et sa correction, avant que le code ne tourne.",
  modes: [
    "<b>.peras</b>, la limite : compilé en WebAssembly, une mémoire exacte sans ramasse-miettes, chaque bloc rendu là où le compilateur prouve qu’il peut l’être.",
    "<b>.apeiron</b>, l’illimité : compilé en JavaScript, discipliné par le compilateur, le DOM, les événements, <code>fetch</code>, les minuteurs, le stockage et JSON typés.",
  ],
  why: "Pourquoi Peras, mesuré",
  whyNote:
    "Chaque chiffre est lu dans son fichier de résultats, avec le rival face auquel il est mesuré et sa limite.",
  start: "Commencer en quatre pas",
  steps: [
    ["Créer un projet", "Vite, Vitest et un premier module, prêts à tourner."],
    ["Ouvrir un fichier .peras", "Coloration, erreurs pendant la frappe, survol et complétion."],
    ["Enregistrer", "La taille du module et les fonctions en SIMD, dans la barre d’état."],
    ["Lancer les tests", "Les blocs <code>test</code> de vos fichiers, avec Vitest."],
  ],
  help: "Ce que fait l’extension",
  features: [
    [
      "Erreurs pendant la frappe",
      "Chacune avec son extrait, sa cause et sa correction, comme perasc check.",
    ],
    ["Expliquer une erreur", "L’ampoule sur une erreur, ou la commande : la page de son code."],
    ["Survol", "Le type d’un nom et ce qu’il est."],
    [
      "Aller à la définition, trouver les références",
      "F12 et Maj+F12, à travers les fichiers importés.",
    ],
    ["Structure", "Fonctions, structures et énumérations du fichier."],
    ["Complétion", "Les noms visibles, et les champs après un point."],
    ["Formater", "Maj+Alt+F, comme perasc fmt l’écrit."],
    ["Aide à optimiser", "À l’enregistrement : les octets du module et les fonctions en SIMD."],
  ],
  commands: "Commandes",
  commandList: [
    ["peras.welcome", "Peras: Welcome and Help"],
    ["peras.create", "Peras: Create a Project"],
    ["peras.build", "Peras: Build This File"],
    ["peras.test", "Peras: Run the Tests"],
    ["peras.explain", "Peras: Explain an Error"],
    ["peras.restart", "Peras: Restart"],
  ],
  settings: "Réglages",
  settingList: [
    ["peras.perasc", "Le perasc à lancer, celui du PATH par défaut."],
    ["peras.delay", "Millisecondes après la dernière frappe avant de redemander les erreurs."],
    ["peras.optimize", "La taille du module et le SIMD à l’enregistrement."],
  ],
  licence: "Licence",
  licenceText:
    "Peras et cette extension sont des logiciels libres sous licence MIT ou Apache 2.0, au choix : utilisez-les, modifiez-les et distribuez-les, dans des produits ouverts ou fermés, en gardant la mention. Les programmes que vous compilez avec Peras sont à vous.",
  links: "Aller plus loin",
  docs: "Documentation",
  playground: "Terrain de jeu",
  observatory: "Observatoire",
  copyright: "Copyright © 2026 Artkabis et les contributeurs de Peras",
};

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (c) => `&#${String(c.charCodeAt(0))};`);
}

/** The page's HTML, in the language of VS Code's interface. */
export function welcomeHtml(language: string, cspSource: string, icon: string): string {
  const french = language.toLowerCase().startsWith("fr");
  const w = french ? fr : en;
  const why = (french ? __PERAS_WHY__.fr : __PERAS_WHY__.en).map((item) => `<li>${item}</li>`);
  const command = (id: string): string => `command:${id}`;
  const starts = [
    "peras.create",
    "workbench.action.files.openFile",
    "workbench.action.files.save",
    "peras.test",
  ];
  const site = `https://artkabis.github.io/Peras`;
  const docs = `${repository}/blob/main/docs/${french ? "fr" : "en"}/README.md`;
  return `<!doctype html>
<html lang="${french ? "fr" : "en"}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${cspSource}; style-src 'unsafe-inline';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Peras</title>
<style>
:root {
  --night: #04070d;
  --panel: #08111d;
  --line: rgba(56, 189, 248, 0.28);
  --led: #38bdf8;
  --led-soft: #7dd3fc;
  --ice: #e0f2fe;
  --text: #b9c7d8;
  --muted: #7b8aa0;
  --glow: 0 0 6px rgba(56, 189, 248, 0.55), 0 0 18px rgba(56, 189, 248, 0.22);
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: radial-gradient(1200px 500px at 50% -120px, rgba(14, 116, 144, 0.28), transparent 70%), var(--night);
  color: var(--text);
  font: 14px/1.6 var(--vscode-font-family, system-ui, sans-serif);
}
main { max-width: 980px; margin: 0 auto; padding: 40px 24px 64px; }
a { color: var(--led-soft); text-decoration: none; }
a:hover { color: var(--ice); text-shadow: var(--glow); }
code { color: var(--ice); background: rgba(56, 189, 248, 0.1); padding: 1px 5px; border-radius: 4px; }
header { display: flex; gap: 24px; align-items: center; margin-bottom: 28px; }
header img { width: 120px; height: 120px; }
h1 { margin: 0; color: var(--ice); font-size: 40px; letter-spacing: 0.04em; text-shadow: var(--glow); }
.tagline { margin: 2px 0 0; color: var(--led-soft); font-size: 16px; }
.led { display: inline-block; width: 8px; height: 8px; margin-right: 10px; border-radius: 50%;
  background: var(--led); box-shadow: var(--glow); vertical-align: middle; animation: pulse 2.8s ease-in-out infinite; }
@keyframes pulse { 50% { opacity: 0.45; box-shadow: 0 0 2px rgba(56, 189, 248, 0.4); } }
@media (prefers-reduced-motion: reduce) { .led { animation: none; } }
nav { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 0; margin-bottom: 18px;
  background: linear-gradient(var(--night) 70%, transparent); }
nav a { padding: 5px 14px; border: 1px solid var(--line); border-radius: 999px; font-size: 13px; }
nav a:hover { border-color: var(--led); box-shadow: var(--glow); }
section { margin: 0 0 22px; padding: 22px 24px; background: linear-gradient(180deg, rgba(14, 30, 48, 0.75), var(--panel));
  border: 1px solid var(--line); border-radius: 14px; box-shadow: inset 0 1px 0 rgba(125, 211, 252, 0.08); }
h2 { margin: 0 0 14px; color: var(--ice); font-size: 19px; }
.intro { font-size: 15px; color: var(--ice); }
.modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; margin-top: 16px; }
.mode, .card { padding: 14px 16px; border: 1px solid var(--line); border-radius: 10px; background: rgba(4, 7, 13, 0.55); }
.mode b { color: var(--led-soft); }
ul.why { margin: 0; padding: 0; list-style: none; display: grid; gap: 12px; }
ul.why li { padding: 12px 16px 12px 18px; border-left: 2px solid var(--led); border-radius: 0 8px 8px 0;
  background: rgba(56, 189, 248, 0.05); box-shadow: -3px 0 10px -4px rgba(56, 189, 248, 0.7); }
ul.why strong { color: var(--ice); }
ul.why em { display: block; color: var(--muted); font-size: 12.5px; }
.note { color: var(--muted); font-size: 12.5px; margin: 12px 0 0; }
.steps { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; counter-reset: step; }
.steps a { display: block; padding: 14px 16px; border: 1px solid var(--line); border-radius: 10px; color: var(--text);
  background: rgba(4, 7, 13, 0.55); transition: border-color 0.2s, box-shadow 0.2s; }
.steps a:hover { border-color: var(--led); box-shadow: var(--glow); text-shadow: none; }
.steps a::before { counter-increment: step; content: counter(step); display: inline-grid; place-items: center;
  width: 26px; height: 26px; margin-bottom: 8px; border-radius: 50%; border: 1px solid var(--led);
  color: var(--ice); box-shadow: var(--glow); font-weight: 600; }
.steps b, .card b { display: block; color: var(--ice); }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
table { width: 100%; border-collapse: collapse; }
td { padding: 7px 10px; border-bottom: 1px solid rgba(56, 189, 248, 0.12); vertical-align: top; }
td:first-child { white-space: nowrap; }
.links { display: flex; flex-wrap: wrap; gap: 10px; }
.links a, .button { padding: 8px 16px; border: 1px solid var(--led); border-radius: 8px; color: var(--ice); box-shadow: var(--glow); }
footer { margin-top: 28px; color: var(--muted); font-size: 12px; text-align: center; }
</style>
</head>
<body>
<main>
<header>
  <img src="${icon}" alt="">
  <div><h1>Peras</h1><p class="tagline"><span class="led"></span>${w.tagline}</p></div>
</header>
<nav>
  <a href="#peras">Peras</a><a href="#why">${w.why}</a><a href="#start">${w.start}</a>
  <a href="#help">${w.help}</a><a href="#commands">${w.commands}</a><a href="#licence">${w.licence}</a>
</nav>
<section id="peras">
  <p class="intro">${w.intro}</p>
  <div class="modes"><div class="mode">${w.modes[0]}</div><div class="mode">${w.modes[1]}</div></div>
</section>
<section id="why">
  <h2>${w.why}</h2>
  <ul class="why">${why.join("")}</ul>
  <p class="note">${w.whyNote}</p>
</section>
<section id="start">
  <h2>${w.start}</h2>
  <div class="steps">
    ${w.steps.map(([title, text], i) => `<a href="${command(starts[i] ?? "peras.welcome")}"><b>${title}</b>${text}</a>`).join("\n    ")}
  </div>
</section>
<section id="help">
  <h2>${w.help}</h2>
  <div class="cards">${w.features.map(([title, text]) => `<div class="card"><b>${title}</b>${escape(text)}</div>`).join("")}</div>
</section>
<section id="commands">
  <h2>${w.commands}</h2>
  <table>${w.commandList.map(([id, title]) => `<tr><td><a href="${command(id)}">${title}</a></td></tr>`).join("")}</table>
  <h2 style="margin-top: 20px">${w.settings}</h2>
  <table>${w.settingList.map(([id, text]) => `<tr><td><code>${id}</code></td><td>${escape(text)}</td></tr>`).join("")}</table>
</section>
<section id="licence">
  <h2>${w.licence}</h2>
  <p>${w.licenceText}</p>
  <div class="links">
    <a href="${repository}/blob/main/LICENSE-MIT">MIT</a>
    <a href="${repository}/blob/main/LICENSE-APACHE">Apache 2.0</a>
  </div>
</section>
<section>
  <h2>${w.links}</h2>
  <div class="links">
    <a href="${docs}">${w.docs}</a>
    <a href="${site}/playground/">${w.playground}</a>
    <a href="${site}/observatory/">${w.observatory}</a>
    <a href="${repository}">GitHub</a>
  </div>
</section>
<footer>${w.copyright}</footer>
</main>
</body>
</html>`;
}

/** Opens the page, or shows it again if it is open. */
export function showWelcome(context: vscode.ExtensionContext): void {
  const media = vscode.Uri.joinPath(context.extensionUri, "media");
  const panel = vscode.window.createWebviewPanel(
    "peras.welcome",
    "Peras",
    vscode.ViewColumn.Active,
    {
      enableCommandUris: true,
      localResourceRoots: [media],
    },
  );
  panel.iconPath = vscode.Uri.joinPath(media, "icon.png");
  // The logo, animated: the limit, Π, at the centre; at its edge the inner planets, at the ratio of their true periods.
  const icon = panel.webview.asWebviewUri(vscode.Uri.joinPath(media, "logo.svg")).toString();
  panel.webview.html = welcomeHtml(vscode.env.language, panel.webview.cspSource, icon);
}
