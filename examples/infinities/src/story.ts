import { START, age, scaleAt } from "./cosmos.ts";

/** What is known of a chapter: seen, computed from what is seen, or supposed. */
export type Standing = "observé" | "modèle" | "hypothèse";

export interface Chapter {
  id: string;
  name: string;
  standing: Standing;
  /** Where it ends on the timeline, from 0 to 1. */
  end: number;
  text: string;
  why: string;
}

export const chapters: Chapter[] = [
  {
    id: "cordes",
    name: "Avant tout, peut‑être des cordes",
    standing: "hypothèse",
    end: 0.1,
    text: "À la plus petite échelle qui ait un sens, la matière serait faite de cordes. Chaque façon de vibrer serait une particule : un électron, un photon, un graviton.",
    why: "Aucune expérience ne l’a encore montré. Les boucles que vous voyez sont des solutions exactes de l’équation d’une corde relativiste ; leur taille à l’écran, elle, est inventée.",
  },
  {
    id: "inflation",
    name: "Un frisson quantique, étiré",
    standing: "modèle",
    end: 0.21,
    text: "Le vide n’est jamais tranquille. En une fraction de seconde, l’espace s’étire démesurément et fige ses frissons : des zones à peine plus denses, d’autres à peine moins.",
    why: "C’est ici que l’infiniment petit devient l’infiniment grand. Ces points gardent leur place jusqu’à la fin : les zones claires deviendront les amas de galaxies.",
  },
  {
    id: "plasma",
    name: "Un brouillard brûlant",
    standing: "modèle",
    end: 0.33,
    text: "Tout l’univers est plus chaud qu’une étoile. La lumière rebondit sur les électrons libres : rien n’est transparent. En trois minutes naissent les noyaux d’hydrogène et d’hélium.",
    why: "Les proportions d’hydrogène et d’hélium mesurées aujourd’hui dans les plus vieux nuages de gaz sont celles que ce modèle prédit.",
  },
  {
    id: "lumiere",
    name: "La première lumière",
    standing: "observé",
    end: 0.43,
    text: "À 3 000 degrés, les électrons rejoignent les noyaux et le brouillard se lève. Cette lumière voyage encore : c’est la plus vieille image que nous ayons, celle du satellite Planck.",
    why: "Sa couleur est calculée par la loi de Planck. Les taches réelles diffèrent d’un cent-millième ; elles sont ici amplifiées pour être visibles.",
  },
  {
    id: "sombres",
    name: "Les âges sombres",
    standing: "modèle",
    end: 0.53,
    text: "La lumière refroidit et quitte le visible. Aucune étoile ne brille encore. Dans le noir, la gravité travaille : ce qui était un peu plus dense attire le reste.",
    why: "Cette période n’a jamais été vue directement. Des radiotélescopes cherchent son signal, une onde de l’hydrogène étirée à plusieurs mètres.",
  },
  {
    id: "toile",
    name: "La toile cosmique",
    standing: "observé",
    end: 0.88,
    text: "La matière se vide des creux, glisse le long de filaments et s’entasse à leurs croisements. Les étoiles s’allument, les galaxies s’assemblent, les amas grandissent.",
    why: "Chaque point pèse environ 500 milliards de soleils. Leur chute est calculée en Peras, sur votre appareil, avec la quantité de matière et d’énergie sombre mesurée par Planck.",
  },
  {
    id: "amas",
    name: "Un amas de galaxies, aujourd’hui",
    standing: "observé",
    end: 1,
    text: "Nous voici au croisement le plus dense de ce cube : des centaines de galaxies retenues par une matière que personne n’a encore vue. Le voyage continuera vers l’une d’elles.",
    why: "Ce lieu n’existe pas sur une carte du ciel : le hasard de départ est tiré ici. Mais ses formes suivent les mêmes lois que le vrai ciel.",
  },
];

const GYR = 3.15576e16;
/** The age at both ends of each chapter, in seconds. */
const times = [
  1e-43,
  1e-36,
  1e-32,
  0.25e-3 * GYR,
  0.6e-3 * GYR,
  age(START) * GYR,
  age(1) * GYR,
  age(1) * GYR,
];

export interface Moment {
  chapter: number;
  /** How far into the chapter, from 0 to 1. */
  inside: number;
  seconds: number;
  /** The scale factor, 1 today; 0 before it means anything. */
  a: number;
  /** The light's temperature, in kelvins. */
  kelvin: number;
}

export function momentAt(s: number): Moment {
  let chapter = 0;
  while (chapter < chapters.length - 1 && s >= (chapters[chapter]?.end ?? 1)) chapter++;
  const from = chapters[chapter - 1]?.end ?? 0;
  const inside = Math.min(1, (s - from) / ((chapters[chapter]?.end ?? 1) - from));
  const [t0, t1] = [times[chapter] ?? 1, times[chapter + 1] ?? 1];
  if (chapter === 5) {
    // Gravity's own chapter, even in the scale factor.
    const a = START + (1 - START) * inside;
    return { chapter, inside, a, seconds: age(a) * GYR, kelvin: 2.7255 / a };
  }
  const seconds = t0 * (t1 / t0) ** inside;
  const a = chapter < 2 ? 0 : chapter === 6 ? 1 : scaleAt(seconds / GYR);
  return { chapter, inside, a, seconds, kelvin: a > 0 ? 2.7255 / a : Infinity };
}

const number = (x: number, digits = 3): string =>
  x.toLocaleString("fr-FR", { maximumSignificantDigits: digits });
const power = (x: number): string => {
  const n = Math.floor(Math.log10(x) + 1e-9);
  return `10${Array.from(String(n), (c) => (c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)])).join("")}`;
};

export function ageText(seconds: number): string {
  if (seconds < 1e-3) return `${power(seconds)} seconde`;
  if (seconds < 120) return `${number(seconds, 2)} secondes`;
  if (seconds < 7200) return `${number(seconds / 60, 2)} minutes`;
  if (seconds < 172800) return `${number(seconds / 3600, 2)} heures`;
  const years = seconds / 31557600;
  if (years < 2) return `${number(seconds / 86400, 2)} jours`;
  if (years < 1e6) return `${number(years, years < 1e4 ? 2 : 3)} ans`;
  if (years < 1e9) return `${number(years / 1e6)} millions d’années`;
  return `${number(years / 1e9)} milliards d’années`;
}

export function heatText({ kelvin, chapter }: Moment): string {
  if (chapter < 2) return "hors de portée";
  if (kelvin > 1e5) return `${power(kelvin)} degrés`;
  if (kelvin > 400) return `${number(kelvin, 2)} degrés`;
  return `${number(kelvin - 273.15).replace("-", "−")} °C`;
}

export function widthText({ a, chapter }: Moment, side: number): string {
  if (chapter === 0) return "bien moins qu’un atome";
  if (chapter === 1) return "au-delà de toute mesure";
  const lightYears = a * side * 3.26156e6;
  if (lightYears >= 1e6) return `${number(lightYears / 1e6)} millions d’années-lumière`;
  if (lightYears >= 1) return `${number(lightYears)} années-lumière`;
  const lightMinutes = lightYears * 525960;
  if (lightMinutes >= 1440) return `${number(lightMinutes / 1440, 2)} jours de lumière`;
  if (lightMinutes >= 60) return `${number(lightMinutes / 60, 2)} heures de lumière`;
  return `${number(lightMinutes, 2)} minutes de lumière`;
}
