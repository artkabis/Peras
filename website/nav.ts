// The site's navigation: sections and their pages, in reading order. A page is
// a path under docs/<lang>/, without `.md`; English and French share the list.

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
      "findings",
      "kickoff-plan",
      "decisions/0001-webassembly-backend",
      "decisions/0002-tlsf-allocator",
      "decisions/0003-runtime-proved-at-compile-time",
      "decisions/0004-strings-without-allocation",
      "decisions/0005-maps-and-sets",
      "decisions/0006-licensing",
      "decisions/0007-threads-over-shared-memory",
      "decisions/0008-managed-mode",
      "decisions/0009-browser-and-resources",
      "decisions/0010-calling-javascript",
      "decisions/0011-what-to-build-next",
      "decisions/0012-cost-on-the-machine",
      "decisions/0013-garden-of-apeiron",
      "decisions/0014-data-at-scale",
      "decisions/0015-stream-measured",
      "decisions/0016-faster-from-the-literature",
      "decisions/0017-aggregating-without-copies",
      "decisions/0018-large-maps",
      "decisions/0019-reading-fields",
      "decisions/0020-text-as-bytes",
      "decisions/0021-phases-4-and-5",
      "decisions/0022-owned-modules",
      "decisions/0023-module-variables",
      "decisions/0024-integer-types",
      "decisions/0025-moved-fields-and-function-values",
      "decisions/0026-closures",
      "decisions/0027-closures-over-the-heap",
      "decisions/0028-options-and-moves",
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
