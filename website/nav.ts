// The site's navigation: sections and their pages, in reading order. A page is
// a path under docs/<lang>/, without `.md`; English and French share the list.
// The decisions follow by themselves, every one, in the order of their numbers.

export type Lang = "en" | "fr";

export interface Section {
  title: Record<Lang, string>;
  pages: string[];
}

export const sections: Section[] = [
  {
    title: { en: "Guide", fr: "Guide" },
    pages: [
      "why",
      "guide/overview",
      "guide/introduction",
      "guide/getting-started",
      "guide/typescript",
      "try",
      "guide/basics",
      "guide/functions",
      "guide/control-flow",
      "guide/structures",
      "guide/enums",
      "guide/generics",
      "guide/methods",
      "guide/collections",
      "guide/modules",
      "guide/memory",
      "guide/vectors",
      "guide/frame",
      "guide/webgpu",
      "guide/diagnostics",
      "guide/tests",
      "guide/formatting",
      "guide/editors",
      "guide/javascript",
      "guide/managed",
    ],
  },
  {
    title: { en: "Reference", fr: "Référence" },
    pages: [
      "reference/status",
      "reference/types",
      "reference/operators",
      "reference/methods",
      "reference/browser",
      "reference/keywords",
      "reference/cli",
      "reference/serve",
      "reference/roadmap",
    ],
  },
  {
    title: { en: "Errors", fr: "Erreurs" },
    pages: ["errors/index"],
  },
  {
    title: { en: "Project", fr: "Projet" },
    pages: [
      "spec",
      "architecture",
      "research",
      "garden",
      "stream",
      "observatory",
      "mnemosyne",
      "findings",
      "ideas",
      "publishing",
      "kickoff-plan",
    ],
  },
];

/** Words of the interface. */
export interface Words {
  search: string;
  searchPlaceholder: string;
  noResults: string;
  onThisPage: string;
  previous: string;
  next: string;
  edit: string;
  theme: string;
  menu: string;
  /** The title of the decisions' list. */
  decisions: string;
  /** The home page's part that holds the pages to try. */
  lab: string;
  other: string;
  copy: string;
  copied: string;
  compiled: string;
  /** The label of an `apeiron build` block. */
  compiledJs: string;
  /** The label of the fix on an error's page. */
  fixed: string;
  /** How to use the search box. */
  searchHelp: string;
  checked: string;
  planned: string;
  error: string;
  /** The playground's words (decision 0072). */
  tryExample: string;
  tryPictures: string;
  tryValues: string;
  /** How a picture goes: `60 images a second, 0.9 ms each`. */
  tryRate: string;
  tryEach: string;
  trySource: string;
  tryRun: string;
  tryLoading: string;
  tryBuilt: string;
  tryBytes: string;
  tryErrors: string;
  tryNoCompiler: string;
  tryNoExports: string;
  tryStopped: string;
}

/** Words of the interface, in each language. */
export const words: Record<Lang, Words> = {
  en: {
    search: "Search",
    searchPlaceholder: "Search the documentation",
    noResults: "No results",
    onThisPage: "On this page",
    previous: "Previous",
    next: "Next",
    edit: "Edit this page on GitHub",
    theme: "Switch between light and dark",
    menu: "Menu",
    decisions: "Decisions",
    lab: "Laboratory",
    other: "Français",
    copy: "Copy",
    copied: "Copied",
    compiled: "compiled to WebAssembly",
    compiledJs: "compiled to JavaScript",
    fixed: "fixed: accepted",
    searchHelp: "↑ ↓ to move, Enter to open, Esc to close",
    checked: "checked, not compiled yet",
    planned: "planned: not in the language yet",
    error: "refused with",
    tryExample: "Example",
    tryPictures: "Pictures",
    tryValues: "Values",
    tryRate: "images a second",
    tryEach: "each",
    trySource: "Peras source",
    tryRun: "Run",
    tryLoading: "Loading the compiler…",
    tryBuilt: "Compiled",
    tryBytes: "bytes",
    tryErrors: "Not compiled: see the diagnostics",
    tryNoCompiler: "The compiler could not be loaded",
    tryNoExports: "No exported function without parameters to run",
    tryStopped: "Stopped after 5 seconds",
  },
  fr: {
    search: "Rechercher",
    searchPlaceholder: "Rechercher dans la documentation",
    noResults: "Aucun résultat",
    onThisPage: "Sur cette page",
    previous: "Précédent",
    next: "Suivant",
    edit: "Modifier cette page sur GitHub",
    theme: "Passer du clair au sombre",
    menu: "Menu",
    decisions: "Décisions",
    lab: "Laboratoire",
    other: "English",
    copy: "Copier",
    copied: "Copié",
    compiled: "compilé en WebAssembly",
    compiledJs: "compilé en JavaScript",
    fixed: "corrigé : accepté",
    searchHelp: "↑ ↓ pour choisir, Entrée pour ouvrir, Échap pour fermer",
    checked: "vérifié, pas encore compilé",
    planned: "prévu : pas encore dans le langage",
    error: "refusé avec",
    tryExample: "Exemple",
    tryPictures: "Images",
    tryValues: "Valeurs",
    tryRate: "images par seconde",
    tryEach: "chacune",
    trySource: "Source Peras",
    tryRun: "Exécuter",
    tryLoading: "Chargement du compilateur…",
    tryBuilt: "Compilé",
    tryBytes: "octets",
    tryErrors: "Non compilé : voir les diagnostics",
    tryNoCompiler: "Le compilateur n’a pas pu être chargé",
    tryNoExports: "Aucune fonction exportée sans paramètre à exécuter",
    tryStopped: "Arrêté après 5 secondes",
  },
};
