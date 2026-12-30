// What the home page says, in both languages. No figure is written here: they
// come from the results files, the version from Cargo.toml, the refusals from
// the compiler itself, each time the page is built.
import type { Race } from "../../examples/observatory/src/races.ts";
import type { Stop } from "../../examples/observatory/src/recorded.ts";
import type { Lang } from "../nav.ts";

/** A page of the laboratory: a program that runs in the reader's browser. */
export interface Lab {
  id: "infinities" | "observatory" | "garden" | "stream" | "game" | "try";
  /** Its address from the site's root. */
  href: string;
  name: string;
  text: string;
  /** What its picture shows, for who does not see it. */
  alt: string;
}

/** A bug of bench/web-bugs/, by its file's name without its extension. */
export interface Bug {
  file: string;
  name: string;
  text: string;
}

/** A way into the documentation, by the paths of its pages under docs/<lang>/. */
export interface Way {
  name: string;
  text: string;
  pages: string[];
}

export interface Mode {
  name: string;
  file: string;
  what: string;
  text: string;
  code: string;
}

export interface HomeWords {
  title: string;
  description: string;
  skip: string;
  nav: { bugs: string; figures: string; lab: string; docs: string };
  other: string;
  theme: string;
  origin: string;
  heading: string;
  lead: string;
  tryIt: string;
  start: string;
  /** The command that starts a project, shown once the packages are on npm. */
  install: string;
  forms: string;
  limit: string;
  unlimited: string;
  /** The living picture's own figures, `{grains}`, `{size}` and `{ms}`, measured in the page. */
  live: string;
  picture: string;
  bugs: {
    heading: string;
    /** `{all}`, `{typescript}` and `{peras}` are counted in the results file. */
    text: string;
    tabs: string;
    list: Bug[];
    /** What TypeScript, at its strictest, does of each. */
    typescript: { silent: string; compile: string; run: string; none: string };
    peras: string;
    why: string;
    fix: string;
    more: string;
  };
  modes: { heading: string; text: string; peras: Mode; apeiron: Mode; more: string };
  figures: {
    heading: string;
    text: string;
    /** Who races. */
    peras: string;
    usual: string;
    tuned: string;
    /** Over the races, by who arrives first. */
    first: Record<Race["first"], string>;
    again: string;
    /** `{share}` of the memory and `{bytes}` times the bytes are read in the results. */
    memory: { heading: string; text: string };
    /** `{all}` bugs, and how many each lets through. */
    bugs: { heading: (peras: number, typescript: number) => string; text: string };
    stops: Record<Stop, string>;
    results: string;
    but: string;
    more: string;
    live: string;
  };
  lab: { heading: string; text: string; open: string; list: Lab[] };
  docs: { heading: string; text: string; ways: Way[]; more: string };
  state: {
    heading: string;
    /** `{version}` and `{phases}` are read in the repository. */
    list: { name: string; text: string }[];
    npm: { name: string; text: string };
    works: string;
    ideas: string;
  };
  plan: {
    heading: string;
    lab: string;
    /** `{count}`. */
    decisions: string;
    errors: string;
    project: string;
    source: string;
    changes: string;
    licence: string;
    questions: string;
  };
}

export const homeWords: Record<Lang, HomeWords> = {
  en: {
    title: "Peras, a web language with TypeScript’s syntax and Rust’s rigour",
    description:
      "Peras compiles to WebAssembly with exact memory, or to JavaScript held by the compiler, and builds nothing as long as an error remains. Try it in your browser.",
    skip: "Skip to the content",
    nav: { bugs: "Rigour", figures: "Figures", lab: "Laboratory", docs: "Documentation" },
    other: "Français",
    theme: "Switch between light and dark",
    origin: "In ancient Greek, peras is the limit, and apeiron the unlimited.",
    heading: "TypeScript’s syntax, Rust’s rigour.",
    lead: "Peras is a language for the web. Each of your modules becomes WebAssembly with exact memory, or JavaScript held by the compiler. And as long as an error remains, nothing builds.",
    tryIt: "Try it in the browser",
    start: "Getting started",
    install: "npm create peras my-app",
    forms: "The form of the picture",
    limit: "peras, the limit",
    unlimited: "apeiron, the unlimited",
    live: "{grains} grains, worked out here by a Peras module of {size}: {ms} an image, and nothing allocated.",
    picture:
      "Grains of light: loose, then gathered by the limit into the letter Π, a ring of fire around it.",
    bugs: {
      heading: "The error stops before it goes online",
      text: "Of {all} ordinary bugs of web applications, TypeScript at its strictest, its lint rules on, lets {typescript} through in silence. Peras lets {peras}.",
      tabs: "Bugs",
      list: [
        {
          file: "w02-listener-not-removed",
          name: "The listener left behind",
          text: "The view closes, its listener stays, and each click then counts twice.",
        },
        {
          file: "w03-interval-not-cleared",
          name: "The timer that never stops",
          text: "Nothing holds the timer, so nothing can stop it: it ticks after its page is gone.",
        },
        {
          file: "w07-forgotten-await",
          name: "The promise not awaited",
          text: "The save starts, nobody waits for it, and its failure is lost.",
        },
        {
          file: "w09-missing-case",
          name: "The case left out",
          text: "A state is added to the type, and one of the places that read it forgets it.",
        },
      ],
      typescript: {
        silent: "TypeScript lets it through",
        compile: "TypeScript stops it too, at its strictest",
        run: "TypeScript finds it once it runs",
        none: "not a bug in TypeScript",
      },
      peras: "Peras refuses to build",
      why: "Why",
      fix: "Fix",
      more: "The seventeen bugs, one by one",
    },
    modes: {
      heading: "One language, two natures",
      text: "The same syntax, the same compiler, the same messages. The file’s name chooses what it becomes, and each kind calls the other.",
      peras: {
        name: "The limit",
        file: ".peras",
        what: "becomes WebAssembly",
        text: "For what is computed: images, simulations, data, music. Each block of memory is given back where the compiler proves that it can be. No garbage collector, no pause.",
        code: "The code that throws the grains at the top of this page:",
      },
      apeiron: {
        name: "The unlimited",
        file: ".apeiron",
        what: "becomes JavaScript",
        text: "For the rest of the application: the page, its events, the network. A listener, a timer, a promise has an owner, or the program is refused.",
        code: "The code that listens to the tabs above:",
      },
      more: "Peras and TypeScript in one project",
    },
    figures: {
      heading: "Measured, limits included",
      text: "All leave together, each at its measured speed, read in the repository’s results when this page is built. Where Peras comes second, it is seen too.",
      peras: "Peras",
      usual: "TypeScript as usually written",
      tuned: "TypeScript optimized by hand",
      first: {
        peras: "Peras arrives first",
        tuned: "TypeScript optimized by hand arrives first",
      },
      again: "Run the race again",
      memory: {
        heading: "{share} of the memory",
        text: "A dashboard over 4,000,000 rows, at its peak, against TypeScript as usually written. In exchange, Peras ships {bytes} times the bytes.",
      },
      bugs: {
        heading: (peras, typescript) =>
          `${String(peras)} silent bug${peras === 1 ? "" : "s"}, against ${String(typescript)}`,
        text: "Of {all} bugs of web applications, against TypeScript at its strictest, with typescript-eslint.",
      },
      stops: {
        compile: "stopped at compile time",
        run: "stopped as it runs",
        silent: "silent",
        none: "cannot happen",
      },
      results: "results",
      but: "For an ordinary interface, TypeScript is faster for now.",
      more: "Where Peras is better, and where it is not",
      live: "Measure it on your machine",
    },
    lab: {
      heading: "The laboratory",
      text: "Pages that run in your browser, on a computer or a phone, worked out by Peras. Nothing to install.",
      open: "Open",
      list: [
        {
          id: "infinities",
          href: "infinities/index.html?lang=en",
          name: "The two infinities",
          text: "Every age and every size on a ring without end: the first light, a black hole, the Earth, a hand, a proton. With a voice and an orchestra.",
          alt: "A black hole and its disc of fire, bent over its shadow, as the page draws them.",
        },
        {
          id: "observatory",
          href: "observatory/index.html?lang=en",
          name: "The observatory",
          text: "TypeScript and Peras draw the same picture side by side. Start the measure on your own machine.",
          alt: "The observatory’s two pictures side by side, and their times.",
        },
        {
          id: "garden",
          href: "playground/index.html?lang=en",
          name: "The garden of Apeiron",
          text: "A landscape written in a few rules: zoom 65,536 times, it still flowers.",
          alt: "Flowers of the garden, sharp, beside the stored image, a flat green.",
        },
        {
          id: "stream",
          href: "stream/index.html?lang=en",
          name: "The stream",
          text: "Measures of sensors read as they come, by both languages, their speed and their leaks shown.",
          alt: "The stream’s page: the speed of both languages while it runs.",
        },
        {
          id: "game",
          href: "game/index.html",
          name: "Manhattan au jet pack",
          text: "A game: Midtown at night, 8,851 buildings where they stand, and a jet pack.",
          alt: "Midtown Manhattan at night, seen from the air.",
        },
        {
          id: "try",
          href: "en/try.html",
          name: "The workshop",
          text: "Fireworks, silk, fire, a fractal: change the program, the picture follows. The compiler runs inside the page.",
          alt: "Threads of light that turn around moving hills, drawn by a Peras program.",
        },
      ],
    },
    docs: {
      heading: "The documentation",
      text: "Every example in it is compiled at each change.",
      ways: [
        {
          name: "I am discovering",
          text: "What it is for, what it brings, what it costs.",
          pages: ["why", "guide/overview", "guide/introduction"],
        },
        {
          name: "I come from TypeScript",
          text: "What stays the same, what changes, and a first module.",
          pages: ["guide/typescript", "guide/getting-started", "guide/managed"],
        },
        {
          name: "I am looking for an answer",
          text: "The methods, the commands, each error explained.",
          pages: ["reference/methods", "reference/cli", "errors/index"],
        },
      ],
      more: "All the documentation",
    },
    state: {
      heading: "Where Peras stands",
      list: [
        {
          name: "Version {version}",
          text: "The {phases} phases of the roadmap are done. Until 1.0, a new version may still change the language.",
        },
        {
          name: "One maintainer",
          text: "With an AI assistant, and no community yet. Every question opened on GitHub counts.",
        },
        {
          name: "Free, for good",
          text: "MIT or Apache 2.0, as Rust. What you build with it is yours.",
        },
      ],
      npm: {
        name: "Not on npm yet",
        text: "Until it is, the compiler is built from the repository, or used in this browser.",
      },
      works: "What works today, feature by feature",
      ideas: "What is planned",
    },
    plan: {
      heading: "Everything on this site",
      lab: "Laboratory",
      decisions: "The {count} decisions, each measured",
      errors: "Each error, explained",
      project: "The repository",
      source: "Source code",
      changes: "Changelog",
      licence: "Licence",
      questions: "Questions and bugs",
    },
  },
  fr: {
    title: "Peras, un langage web à la syntaxe de TypeScript et à la rigueur de Rust",
    description:
      "Peras se compile en WebAssembly à la mémoire exacte, ou en JavaScript tenu par le compilateur, et ne construit rien tant qu’une erreur reste. À essayer dans le navigateur.",
    skip: "Aller au contenu",
    nav: { bugs: "Rigueur", figures: "Mesures", lab: "Laboratoire", docs: "Documentation" },
    other: "English",
    theme: "Passer du clair au sombre",
    origin: "En grec ancien, peras est la limite, et apeiron l’illimité.",
    heading: "La syntaxe de TypeScript, la rigueur de Rust.",
    lead: "Peras est un langage pour le web. Chacun de vos modules devient du WebAssembly à la mémoire exacte, ou du JavaScript tenu par le compilateur. Et tant qu’une erreur reste, rien ne se construit.",
    tryIt: "Essayer dans le navigateur",
    start: "Premiers pas",
    install: "npm create peras mon-app",
    forms: "La forme de l’image",
    limit: "peras, la limite",
    unlimited: "apeiron, l’illimité",
    live: "{grains} grains, calculés ici par un module Peras de {size} : {ms} par image, sans rien allouer.",
    picture:
      "Des grains de lumière : libres, puis rassemblés par la limite en une lettre Π, un anneau de feu autour d’elle.",
    bugs: {
      heading: "L’erreur s’arrête avant la mise en ligne",
      text: "Sur {all} bogues ordinaires d’applications web, TypeScript au plus strict, règles de lint comprises, en laisse passer {typescript} en silence. Peras, {peras}.",
      tabs: "Bogues",
      list: [
        {
          file: "w02-listener-not-removed",
          name: "L’écouteur oublié",
          text: "La vue se ferme, son écouteur reste, et chaque clic compte alors double.",
        },
        {
          file: "w03-interval-not-cleared",
          name: "Le minuteur sans fin",
          text: "Rien ne tient le minuteur, donc rien ne peut l’arrêter : il bat encore quand sa page a disparu.",
        },
        {
          file: "w07-forgotten-await",
          name: "La promesse non attendue",
          text: "L’enregistrement part, personne ne l’attend, et son échec se perd.",
        },
        {
          file: "w09-missing-case",
          name: "Le cas oublié",
          text: "Un état s’ajoute au type, et l’un des endroits qui le lisent l’oublie.",
        },
      ],
      typescript: {
        silent: "TypeScript le laisse passer",
        compile: "TypeScript l’arrête aussi, au plus strict",
        run: "TypeScript le découvre à l’exécution",
        none: "pas un bogue en TypeScript",
      },
      peras: "Peras refuse de construire",
      why: "Pourquoi",
      fix: "Correction",
      more: "Les dix-sept bogues, un par un",
    },
    modes: {
      heading: "Un langage, deux natures",
      text: "La même syntaxe, le même compilateur, les mêmes messages. Le nom du fichier choisit ce qu’il devient, et chaque genre appelle l’autre.",
      peras: {
        name: "La limite",
        file: ".peras",
        what: "devient du WebAssembly",
        text: "Pour ce qui se calcule : images, simulations, données, musique. Chaque bloc de mémoire est rendu là où le compilateur prouve qu’il peut l’être. Pas de ramasse-miettes, pas de pause.",
        code: "Le code qui jette les grains, en haut de cette page :",
      },
      apeiron: {
        name: "L’illimité",
        file: ".apeiron",
        what: "devient du JavaScript",
        text: "Pour le reste de l’application : la page, ses événements, le réseau. Un écouteur, un minuteur, une promesse a un propriétaire, ou le programme est refusé.",
        code: "Le code qui écoute les onglets ci-dessus :",
      },
      more: "Peras et TypeScript dans un même projet",
    },
    figures: {
      heading: "Mesuré, limites comprises",
      text: "Tous partent ensemble, chacun à sa vitesse mesurée, lue dans les résultats du dépôt quand cette page est construite. Là où Peras arrive second, on le voit aussi.",
      peras: "Peras",
      usual: "TypeScript tel qu’on l’écrit",
      tuned: "TypeScript optimisé à la main",
      first: {
        peras: "Peras arrive premier",
        tuned: "Le TypeScript optimisé à la main arrive premier",
      },
      again: "Relancer la course",
      memory: {
        heading: "{share} de la mémoire",
        text: "Un tableau de bord sur 4 000 000 lignes, à son pic, face au TypeScript tel qu’on l’écrit. En échange, Peras livre {bytes} fois les octets.",
      },
      bugs: {
        heading: (peras, typescript) =>
          `${String(peras)} bogue${peras > 1 ? "s" : ""} silencieux, contre ${String(typescript)}`,
        text: "Sur {all} bogues d’applications web, face à TypeScript à son plus strict, avec typescript-eslint.",
      },
      stops: {
        compile: "arrêté à la compilation",
        run: "arrêté à l’exécution",
        silent: "silencieux",
        none: "n’existe pas",
      },
      results: "résultats",
      but: "Pour une interface ordinaire, TypeScript est plus rapide pour l’instant.",
      more: "Là où Peras est meilleur, et là où il ne l’est pas",
      live: "Le mesurer sur votre machine",
    },
    lab: {
      heading: "Le laboratoire",
      text: "Des pages qui tournent dans votre navigateur, sur ordinateur ou téléphone, calculées par Peras. Rien à installer.",
      open: "Ouvrir",
      list: [
        {
          id: "infinities",
          href: "infinities/index.html?lang=fr",
          name: "Les deux infinis",
          text: "Tous les âges et toutes les tailles sur un anneau sans fin : la première lumière, un trou noir, la Terre, une main, un proton. Avec une voix et un orchestre.",
          alt: "Un trou noir et son disque de feu, courbé au-dessus de son ombre, tels que la page les dessine.",
        },
        {
          id: "observatory",
          href: "observatory/index.html?lang=fr",
          name: "L’observatoire",
          text: "TypeScript et Peras dessinent la même image côte à côte. Lancez la mesure sur votre propre machine.",
          alt: "Les deux images de l’observatoire côte à côte, et leurs temps.",
        },
        {
          id: "garden",
          href: "playground/index.html?lang=fr",
          name: "Le jardin d’Apeiron",
          text: "Un paysage écrit en quelques règles : zoomé 65 536 fois, il fleurit encore.",
          alt: "Des fleurs du jardin, nettes, à côté de l’image stockée, un aplat vert.",
        },
        {
          id: "stream",
          href: "stream/index.html?lang=fr",
          name: "Le flux",
          text: "Des mesures de capteurs lues à mesure qu’elles arrivent, par les deux langages, vitesse et fuites affichées.",
          alt: "La page du flux : la vitesse des deux langages pendant qu’il tourne.",
        },
        {
          id: "game",
          href: "game/index.html",
          name: "Manhattan au jet pack",
          text: "Un jeu : Midtown la nuit, 8 851 immeubles à leur place, et un jet pack.",
          alt: "Midtown Manhattan la nuit, vu du ciel.",
        },
        {
          id: "try",
          href: "fr/try.html",
          name: "L’atelier",
          text: "Feu d’artifice, soie, flammes, fractale : changez le programme, l’image suit. Le compilateur tourne dans la page.",
          alt: "Des fils de lumière qui tournent autour de collines mouvantes, dessinés par un programme Peras.",
        },
      ],
    },
    docs: {
      heading: "La documentation",
      text: "Chacun de ses exemples est compilé à chaque changement.",
      ways: [
        {
          name: "Je découvre",
          text: "À quoi il sert, ce qu’il apporte, ce qu’il coûte.",
          pages: ["why", "guide/overview", "guide/introduction"],
        },
        {
          name: "Je viens de TypeScript",
          text: "Ce qui reste, ce qui change, et un premier module.",
          pages: ["guide/typescript", "guide/getting-started", "guide/managed"],
        },
        {
          name: "Je cherche une réponse",
          text: "Les méthodes, les commandes, chaque erreur expliquée.",
          pages: ["reference/methods", "reference/cli", "errors/index"],
        },
      ],
      more: "Toute la documentation",
    },
    state: {
      heading: "Où en est Peras",
      list: [
        {
          name: "Version {version}",
          text: "Les {phases} phases de la feuille de route sont faites. Jusqu’à la 1.0, une nouvelle version peut encore changer le langage.",
        },
        {
          name: "Un seul mainteneur",
          text: "Avec un assistant IA, et pas encore de communauté. Chaque question ouverte sur GitHub compte.",
        },
        {
          name: "Libre, pour de bon",
          text: "MIT ou Apache 2.0, comme Rust. Ce que vous construisez avec vous appartient.",
        },
      ],
      npm: {
        name: "Pas encore sur npm",
        text: "D’ici là, le compilateur se construit depuis le dépôt, ou s’utilise dans ce navigateur.",
      },
      works: "Ce qui fonctionne aujourd’hui, point par point",
      ideas: "Ce qui est prévu",
    },
    plan: {
      heading: "Tout ce que contient ce site",
      lab: "Laboratoire",
      decisions: "Les {count} décisions, chacune mesurée",
      errors: "Chaque erreur, expliquée",
      project: "Le dépôt",
      source: "Code source",
      changes: "Journal des changements",
      licence: "Licence",
      questions: "Questions et bogues",
    },
  },
};
