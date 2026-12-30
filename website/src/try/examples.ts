// The programs offered by the page "Try Peras", each a whole module: those that
// draw first (idea I137), then those that give a value.

import fire from "./examples/fire.peras?raw";
import fireworks from "./examples/fireworks.peras?raw";
import grains from "./examples/grains.peras?raw";
import julia from "./examples/julia.peras?raw";
import life from "./examples/life.peras?raw";
import silk from "./examples/silk.peras?raw";

type Both = Record<"en" | "fr", string>;

export interface Example {
  id: string;
  name: Both;
  /** What it shows, and what a finger does there. */
  about: Both;
  source: string;
  /** Its comments in French, one for each of the source's, in order; a comment
   * of several lines is one, its lines cut here too. */
  french?: string[];
}

/** The source as a reader of `lang` meets it: the program is one, its comments
 * are in their language. */
export function sourceOf({ source, french }: Example, lang: "en" | "fr"): string {
  if (lang === "en" || french === undefined) return source;
  let next = 0;
  return source.replace(/^( *)\/\/.*(?:\n *\/\/.*)*/gm, (_, margin: string) =>
    (french[next++] ?? "")
      .split("\n")
      .map((line) => `${margin}// ${line}`)
      .join("\n"),
  );
}

export const pictures: Example[] = [
  {
    id: "fireworks",
    name: { en: "Fireworks", fr: "Feu d’artifice" },
    about: {
      en: "9,000 sparks, thrown 700 at a time. Touch the picture: the next ones burst there.",
      fr: "9 000 étincelles, lancées par 700. Touchez l’image : les prochaines éclatent là.",
    },
    source: fireworks,
    french: [
      "Feu d’artifice : chaque explosion lance des centaines d’étincelles, qui\ntombent, ralentissent et s’éteignent. Les prochaines viennent sous le doigt.",
      "Un nombre de 0 à 1, tiré du précédent.",
      "L’une des trois couleurs d’une teinte, plus vive tant que `life` est long.",
      "De la lumière ajoutée à un pixel, 255 au plus dans chaque couleur.",
      "La nuit revient : rouge et bleu, puis vert, gardent quinze seizièmes.",
    ],
  },
  {
    id: "silk",
    name: { en: "Silk", fr: "Soie" },
    about: {
      en: "7,000 threads of light in a wind that never gathers. Your finger makes it turn.",
      fr: "7 000 fils de lumière dans un vent qui ne s’amasse nulle part. Votre doigt le fait tourner.",
    },
    source: silk,
    french: [
      "Soie : des fils suivent un vent qui ne se répète jamais, et laissent leur\nlumière derrière eux. Le doigt fait tourner le vent autour de lui.",
      "L’une des trois couleurs d’une teinte, `light` au plus.",
      "De la lumière ajoutée à un pixel, 255 au plus dans chaque couleur.",
      "Ce qui est dessiné pâlit : rouge et bleu, puis vert, gardent 63 parts sur 64.",
      "Le vent tourne autour de collines qui bougent, et ne s’amasse nulle part.",
    ],
  },
  {
    id: "grains",
    name: { en: "The letter Π", fr: "La lettre Π" },
    about: {
      en: "12,000 grains, a limit that gives them a form, then lets them go. Push them: they come back.",
      fr: "12 000 grains, une limite qui leur donne une forme, puis les laisse partir. Poussez-les : ils reviennent.",
    },
    source: grains,
    french: [
      "La lettre Π, première de « peras », la limite : des grains errent sans forme\njusqu’à ce qu’une limite leur en donne une. Poussez-les : ils reviennent.",
      "Une place dans la lettre, de -1 à 1 : sa barre, ou l’une de ses deux jambes.",
      "La limite tient, puis lâche, et tient de nouveau.",
      "Chacun a son propre chemin, qu’il prend quand rien ne le retient.",
      "Clair de lune au repos, et feu quand il court.",
    ],
  },
  {
    id: "fire",
    name: { en: "Fire", fr: "Feu" },
    about: {
      en: "The fire of the games of 1995, in some sixty lines. Draw flames with your finger.",
      fr: "Le feu des jeux de 1995, en une soixantaine de lignes. Dessinez des flammes avec le doigt.",
    },
    source: fire,
    french: [
      "Un feu, comme les jeux le dessinaient en 1995 : chaque point prend la chaleur\nde celui du dessous, un peu moins, un peu de côté. Le doigt le nourrit.",
      "Du noir au rouge, à l’orange, au jaune et au blanc, comme vont les braises.",
      "Les braises, plus vives ici ou là avec le temps.",
    ],
  },
  {
    id: "life",
    name: { en: "The game of life", fr: "Le jeu de la vie" },
    about: {
      en: "Three neighbours give birth, two or three keep alive: all the rest follows. Sow cells with your finger.",
      fr: "Trois voisines font naître, deux ou trois gardent en vie : tout le reste en découle. Semez des cellules avec le doigt.",
    },
    source: life,
    french: [
      "Le jeu de la vie : une cellule naît de trois voisines, et vit tant qu’elle en a\ndeux ou trois. Les jeunes brillent, les vieilles bleuissent, les mortes\nlaissent une trace. Le doigt en sème de nouvelles.",
      "Au-dessus de 0, depuis quand une cellule vit ; à 0 ou moins, depuis quand elle est morte.",
      "Une ligne fine entre deux cellules.",
    ],
  },
  {
    id: "julia",
    name: { en: "Julia’s fractal", fr: "La fractale de Julia" },
    about: {
      en: "One formula, z × z + c, at 256,000 points. Move your finger to choose c.",
      fr: "Une seule formule, z × z + c, en 256 000 points. Déplacez le doigt pour choisir c.",
    },
    source: julia,
    french: [
      "Une fractale de Julia : en chaque pixel, z devient z × z + c jusqu’à s’enfuir.\nLe temps déplace c, ou le doigt, et toute l’image avec lui.",
      "Les couleurs, du premier à s’enfuir au dernier, et du noir pour les autres.",
      "La couleur d’un point, selon le nombre de pas qu’il met à être à 4 de distance.",
      "Entre deux pas, de combien il dépasse : les bandes se fondent l’une dans l’autre.",
      "Le long du cœur de Mandelbrot, là où les images sont les plus riches.",
      "Une ligne sur deux, puis les autres : l’œil ne le voit pas, la moitié du travail.",
    ],
  },
];

export const values: Example[] = [
  {
    id: "fib",
    name: { en: "Fibonacci", fr: "Fibonacci" },
    about: {
      en: "A function that calls itself, and one with no parameter, which Run calls.",
      fr: "Une fonction qui s’appelle elle-même, et une sans paramètre, qu’Exécuter appelle.",
    },
    source: `export fn fib(n: i32): i32 {
  if (n < 2) {
    return n;
  }
  return fib(n - 1) + fib(n - 2);
}

export fn first(): i32 {
  return fib(20);
}
`,
  },
  {
    id: "structures",
    name: { en: "A structure", fr: "Une structure" },
    about: {
      en: "Values with fields, passed with no block of memory.",
      fr: "Des valeurs à champs, passées sans aucun bloc de mémoire.",
    },
    source: `struct Point {
  x: f64;
  y: f64;
}

fn length(p: Point): f64 {
  return (p.x * p.x + p.y * p.y).sqrt();
}

export fn diagonal(): f64 {
  return length(Point(3.0, 4.0));
}
`,
  },
  {
    id: "strings",
    name: { en: "Text", fr: "Du texte" },
    about: {
      en: "A text cut into words, then written again louder.",
      fr: "Un texte coupé en mots, puis réécrit plus fort.",
    },
    source: `export fn shout(): String {
  const words = "the limit on the unlimited".split(" ");
  let out = "";
  for (let i = 0; i < words.length; i++) {
    out += words[i].toUpperCase();
    out += "!";
  }
  return out;
}
`,
  },
  {
    id: "error",
    name: { en: "An error, explained", fr: "Une erreur expliquée" },
    about: {
      en: "What the compiler refuses, why, and how to put it right.",
      fr: "Ce que le compilateur refuse, pourquoi, et comment le corriger.",
    },
    source: `export fn half(n: i32): i32 {
  return n / 2.0;
}
`,
  },
];
