# Modules managed

Un fichier Peras est de l’un de deux genres, fixé par son extension ([décision 0008](../decisions/0008-managed-mode.md)) :

- un module **owned** (possédé), `.peras`, se compile en WebAssembly : une mémoire qu’il gère lui-même, vérifiée à la compilation, pour le calcul ;
- un module **managed** (géré), `.apeiron`, se compile en JavaScript : des valeurs que gère le ramasse-miettes, pour le reste de l’application. Il attend avec `async` et `await`, et appelle les modules owned en les important.

Les deux s’écrivent dans le même langage. Un module managed se compile en un module ES ordinaire, qui tourne partout où tourne JavaScript. <span class="status compiled">compilé</span>

```apeiron build
import { mean } from "./stats.peras";

async fn load(n: i32): Promise<Array<number>> {
  let xs: Array<number> = [];
  for (let i = 0; i < n; i++) {
    xs.push(i.toF64() / 10.0);
  }
  return xs;
}

export async fn report(n: i32): Promise<String> {
  const xs = await load(n);
  return `mean ${mean(xs)} of ${xs.length} values`;
}
```

`mean` tourne en WebAssembly ; `report` en JavaScript.

## Les valeurs appartiennent au ramasse-miettes

Dans un module managed, rien n’est déplacé et rien n’est prêté : affecter ou passer un tableau, une table ou un ensemble le partage, comme en JavaScript. Une structure est une valeur, comme dans un module owned : sa copie est à elle, faite seulement là où une instruction du module pourrait distinguer les deux ([décision 0077](../decisions/0077-structures-shared-or-copied.md)). Un paramètre est en lecture seule, comme dans un module owned ; un paramètre `inout` est changé sur place, et son appelant voit le changement :

```apeiron build
export fn record(log: inout Array<String>, line: String): void {
  log.push(line);
}

export fn twice(): i32 {
  let log: Array<String> = [];
  record(&log, "a");
  record(&log, "b");
  return log.length;
}
```

Un nombre, un booléen, une chaîne ou une option est copié quand on le passe : un `inout` ne pourrait pas atteindre son appelant, et il est refusé, comme `sink`, qui donne une valeur, et `parallel for`, qui partage la mémoire entre fils ([E0243](../errors/E0243.md)) :

```apeiron error E0243
export fn bump(n: inout i32): void {
  n += 1;
}
```

La possession revient dans les modules managed pour les **ressources** seulement : un écouteur ou un minuteur a un propriétaire, et il est libéré avec lui ([plus bas](#les-ressources)).

## Les nombres gardent leur sens

`number` est le nom managed de `f64`. Les autres types de nombres calculent exactement comme dans un module owned, pour qu’une fonction passée d’un mode à l’autre donne les mêmes résultats :

| Type                      | En JavaScript                                                                                                        |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `i32`, `u32`, plus petits | un `number`, replié après chaque opération : `(a + b) \| 0`, `Math.imul` ; vérifié à la place dans un build de debug |
| `i64`, `u64`              | un `bigint`, replié sur 64 bits ; vérifié à la place dans un build de debug                                          |
| `f32`                     | un `number`, arrondi en `f32` après chaque opération par `Math.fround`                                               |
| `f64`, `number`           | un `number`                                                                                                          |

Un entier divisé par zéro lève la `WebAssembly.RuntimeError` d’un module owned ; un indice hors limites, la même `RangeError`, avec le même texte. Les conversions arrondissent vers zéro et saturent, comme dans un module owned.

```apeiron build
export fn checksum(xs: Array<i32>): i32 {
  let h = 17;
  for (const x of xs) {
    h = h.wrappingMul(31).wrappingAdd(x);
  }
  return h;
}
```

Un hachage reboucle exprès, et le dit : `wrappingMul` se replie sur 32 bits dans chaque build, comme en WebAssembly. Écrit `h * 31 + x`, il s’arrêterait au premier dépassement dans un build de debug, ce que doit faire un dépassement que personne n’a voulu.

## Les chaînes sont celles de JavaScript

Un module managed garde ses chaînes telles que JavaScript les a : le DOM et `fetch` parlent UTF-16, et rien n’est converti. `length`, `slice` et `indexOf` y comptent donc des unités UTF-16, là où un module owned compte des octets d’UTF-8 : `"é".length` vaut 1 dans un module managed, 2 dans un module owned. Le texte est le même ; seuls ses indices diffèrent. Les autres méthodes donnent les mêmes résultats dans les deux modes : `toUpperCase` ne change que les lettres ASCII, `trim` retire espaces, tabulations et sauts de ligne, `split("")` donne les caractères.

## Attendre

Une fonction `async` rend une `Promise<T>` ; son corps rend un `T`. `await` attend une promesse, dans une fonction `async` seulement ([E0242](../errors/E0242.md)) :

```apeiron error E0242
async fn load(): Promise<number> {
  return 1.0;
}

export fn now(): number {
  return await load();
}
```

Un module owned n’attend jamais : il calcule et rend, et `async`, `await` et `Promise` y sont refusés.

## Importer des modules owned

Un module managed importe les fonctions exportées de modules owned, par leur chemin relatif, dans le même dossier ou en dessous :

```apeiron build
import { mean } from "./stats.peras";

export fn centered(xs: Array<number>): Array<number> {
  const m = mean(xs);
  return xs.map((x) => x - m);
}
```

Chaque appel est vérifié d’après la signature de la fonction, lue dans le module owned, et converti par son chargeur comme pour tout appelant JavaScript ([les types à la frontière](javascript.md#les-types-à-la-frontière)). Les nombres, les booléens, les chaînes, les structures et énumérations du module owned, et les tableaux, options, résultats, tables et ensembles de ceux-ci passent.

Un module managed importe les structures et les énumérations qu’un module owned exporte comme il importe ses fonctions, par leur nom, puis il les construit, les lit, les filtre par `match` et les fait passer ([décision 0021](../decisions/0021-phases-4-and-5.md)) :

```peras build
// shapes.peras
export struct Size {
  width: f64;
  height: f64;
}

export enum Shape {
  Circle(f64),
  Box(Size),
}

export fn area(s: Size): f64 {
  return s.width * s.height;
}
```

```apeiron build
import { Size, Shape, area } from "./shapes.peras";

export fn describe(s: Shape): String {
  return match (s) {
    Circle(r) => `circle ${r}`,
    Box(z) => `box of ${area(z)}`,
  };
}

export fn square(side: number): Size {
  return Size(side, side);
}
```

Les deux modes donnent une structure à JavaScript comme un simple objet, et une énumération comme `{ kind, values }` : rien n’est converti hormis ce que le chargeur du module owned copie à l’entrée et à la sortie. Une structure générique ne passe pas, ni une fonction ni un type du navigateur ; et un module managed ne peut pas déclarer un type du même nom qu’un type qu’il importe ([E0244](../errors/E0244.md)).

Un module owned ne peut pas importer un module managed : le calcul n’appelle pas l’interface.

## Importer des modules managed

Un module managed importe de la même façon les fonctions, structures et énumérations exportées d’un autre module managed, par son chemin relatif ([décision 0080](../decisions/0080-managed-modules-that-import-each-other.md)). Les deux sont du JavaScript : toute valeur d’un module managed passe, `Promise`, `Rc`, les fonctions et les types du navigateur compris, et les méthodes d’une structure ou d’une énumération déclarée `export` viennent avec elle.

```apeiron build
// notes.apeiron
export struct Note {
  title: String;
  done: bool;
}

impl Note {
  fn label(self): String {
    if (self.done) {
      return `[x] ${self.title}`;
    }
    return `[ ] ${self.title}`;
  }
}

export fn note(title: String): Note {
  return Note(title, false);
}
```

```apeiron build
// app.apeiron
import { Note, note } from "./notes.apeiron";

export fn first(titles: Array<String>): String {
  let n = note(titles[0]);
  n.done = true;
  return n.label();
}
```

Chaque fichier reste son propre module ES : `perasc build app.apeiron` écrit `app.js`, qui importe `./notes.js`, écrit à côté ; Vite charge `./notes.apeiron` par le plugin. Une structure reste une valeur d’un fichier à l’autre comme dans un seul : le fichier qui importe copie, à un appel des fonctions de l’autre, ce qu’il change sur place, si bien que l’autre ne le voit jamais changer. Deux fichiers ne peuvent pas s’importer l’un l’autre, directement ou par d’autres. Découpés ainsi, les programmes de la décision 0080 tournent à la vitesse du même programme en un fichier, et leur bundle pèse le même poids, à une centaine d’octets près.

## Compiler

`perasc build app.apeiron` écrit `app.js` et `app.d.ts`, et compile chaque module owned qu’il importe au même chemin relatif : `./lib/stats.peras` devient `lib/stats.wasm`, `lib/stats.js` et `lib/stats.d.ts`, que `app.js` importe. `--imports source` garde les imports de fichiers `.peras` tels quels, pour un bundler qui les compile lui-même.

Avec Vite, le plugin compile les deux genres : importez `./app.apeiron` depuis TypeScript comme tout module. Il écrit `app.d.apeiron.ts` à côté, pour TypeScript.

```ts
import { report } from "./app.apeiron";

document.body.textContent = await report(10);
```

## Le navigateur

Un module managed utilise le navigateur directement : `document`, les éléments, les évènements, un canvas, les minuteurs, `fetch` et `storage`, chacun typé ([référence du navigateur](../reference/browser.md), [décision 0009](../decisions/0009-browser-and-resources.md)). Là où le DOM donne `null`, Peras donne `None` : un élément absent est donc un cas que le compilateur vous fait traiter.

```apeiron build
export fn greet(name: String): void {
  match (document.getElementById("greeting")) {
    Some(el) => {
      el.textContent = `Bonjour, ${name}`;
    }
    None => log("pas de #greeting dans la page"),
  }
}
```

Un gestionnaire d’évènement est une fonction fléchée, `button.on("click", (e) => { … })`, ou une fonction du module par son nom, `button.on("click", clicked)`.

## Les ressources

Un écouteur, un minuteur et un groupe sont des **ressources** : chacun appartient à une variable, et le compilateur le libère quand cette variable sort de sa portée, quelle que soit la façon dont le bloc se termine. Un écouteur est retiré, un minuteur arrêté, un groupe libère tout ce qu’on lui a ajouté. Rien ne continue d’écouter ou de battre une fois son propriétaire parti, ce qui est la façon dont fuient la plupart des interfaces.

```apeiron build
fn tick(): void {
  log("tick");
}

export fn start(root: Element): Group {
  let group = Group.new();
  const timer = setInterval(Duration.ms(1000), () => tick());
  group.add(timer);
  const listener = root.on("click", (e) => e.stopPropagation());
  group.add(listener);
  return group;
}
```

`start` donne son groupe à son appelant, qui le libère quand la vue disparaît : `group.release()` en TypeScript, ou `using group = start(root)`. Une ressource peut être donnée une fois : rendue, ajoutée à un groupe, ou libérée par `release()`. Remplacer la ressource d’une variable `let` libère celle qu’elle tenait, et un `Slot` d’un groupe, `group.slot()`, tient une ressource que des fonctions fléchées remplacent par `set`, comme le fait une recherche pour attendre que l’utilisateur ait fini de taper ([référence du navigateur](../reference/browser.md)). Le compilateur refuse une ressource que rien ne garde, utilisée après avoir été donnée, ou gardée par un tableau ou une fonction fléchée, là où rien ne la libérerait ([E0245](../errors/E0245.md)).

En debug, le défaut de `perasc build` et du serveur de développement de Vite, une ressource ramassée sans avoir été libérée est signalée dans la console avec le fichier et la ligne qui l’ont créée.

## Fonctions fléchées

Une fonction fléchée voit les variables autour d’elle, et change celles déclarées avec `let`. Son corps est une valeur, `(x) => x * 2`, ou des instructions, `(e) => { … }`, qui donnent une valeur par `return` quand son type est écrit : `(x: i32): i32 => { … }`.

```apeiron build
export fn counter(button: Element, label: Element): Group {
  let group = Group.new();
  let count = 0;
  const show = () => {
    label.textContent = `${count} clics`;
  };
  group.add(button.on("click", (_e) => {
    count += 1;
    show();
  }));
  show();
  return group;
}
```

Chaque appel de `counter` garde son propre `count` : deux boutons, deux compteurs, comme un composant d’un framework. Chaque tour d’une boucle aussi : les fonctions créées dans un `for` gardent le nombre de leur tour, comme en JavaScript. Dans un module managed, une fonction fléchée est aussi une valeur : gardée dans une variable, passée à une fonction dont le paramètre a un type de fonction, `(Event) => void`, rendue, et appelée. Une fonction du module s’y passe par son nom : `button.on("click", clicked)`.

Là où rien ne donne les types de ses paramètres, ils sont écrits : `const show = (n: i32) => …`. Un type de fonction s’écrit partout où un type s’écrit, un champ ou les éléments d’un tableau compris, `rule.apply(1)` appelant celle qu’un champ contient ; une fonction exportée n’en prend ni n’en rend ([E0238](../errors/E0238.md)). Une ressource de la fonction autour ne peut pas être capturée, puisque la fonction fléchée peut tourner après sa libération ; une ressource créée dans la fonction fléchée est la sienne, libérée quand elle rend la main ([E0245](../errors/E0245.md)). Dans un module owned, une fonction fléchée copie ce qu’elle capture quand elle est créée ([fonctions](functions.md#les-fonctions-comme-valeurs)).

## Appeler JavaScript

Tout le reste, le reste du DOM ou un paquet npm, se déclare dans un bloc `extern`, avec des types Peras ([décision 0010](../decisions/0010-calling-javascript.md)) :

```apeiron build
extern from "./chart.js" {
  type Chart;
  fn makeChart(canvas: CanvasElement): Chart;
  fn plot(self: Chart, values: Array<number>): i32;
  fn onPoint(self: Chart, f: (i32, number) => void): void;
  async fn load(url: String): Promise<Array<number>>;
}

fn picked(i: i32, value: number): void {
  log(`${i} : ${value}`);
}

export async fn show(canvas: CanvasElement): Promise<i32> {
  const chart = makeChart(canvas);
  chart.onPoint((i, value) => picked(i, value));
  return chart.plot(await load("/values.json"));
}
```

- `type Chart;` est une valeur que crée JavaScript, et que Peras ne fait que passer.
- Une fonction dont le premier paramètre est un `self` d’un tel type est une méthode : `chart.plot(values)` appelle `plot` sur l’objet que JavaScript a donné.
- Un paramètre de type fonction, `(i32, number) => void`, prend une fonction fléchée.

Peras vérifie chaque valeur que JavaScript rend contre le type déclaré, en production aussi : ce que rend une fonction, ce que donne sa promesse, ce que JavaScript passe à un rappel. Une bibliothèque qui donne une chaîne là où `i32` est déclaré lève une `TypeError` qui nomme la fonction, `peras: Chart.plot(…) returned the string "3" where its declaration says i32`, avant qu’aucun code Peras ne voie la valeur. Une déclaration fausse est trouvée là où elle est fausse. Une ressource ne peut pas être donnée à JavaScript, qui ne la libérerait jamais ([E0247](../errors/E0247.md)).

Le chemin est un fichier, `"./chart.js"`, ou un paquet npm, `"date-fns"`, importé comme JavaScript l’importe : Vite le résout, et `perasc build` le garde tel qu’il est écrit.

## Le temps

Une durée et un instant sont des nombres de millisecondes que le vérificateur garde séparés ([décision 0039](../decisions/0039-durations-and-instants.md)) :

```apeiron build
export fn plan(): String {
  const start = Instant.now();
  const wait = Duration.seconds(1.5) + Duration.ms(250);
  const later = start + wait;
  return `${(later - start).toMs()} ms, ${Duration.minutes(90).toHours()} h`;
}
```

`Duration.ms(x)`, `Duration.seconds(x)`, `Duration.minutes(x)` et `Duration.hours(x)` font une durée, `d.toMs()`, `d.toSeconds()`, `d.toMinutes()` et `d.toHours()` la lisent ; deux durées s’additionnent, une durée fois ou divisée par un nombre en est une, deux durées divisées donnent un nombre. `Instant.now()` lit l’horloge de la page ; deux instants se soustraient en une durée, un instant avance d’une durée. Un nombre là où une durée est attendue est une erreur dont le correctif dit l’unité, `setTimeout(Duration.ms(300), …)` ; deux instants additionnés sont refusés. Un temps coûte un nombre : compilé, `Duration.ms(x)` est `x`. Un module owned a des durées mais pas d’horloge.

Une date du calendrier, `2026-12-24`, et l’heure que montrent les horloges d’un fuseau sont le paquet [`dates-peras`](../../../packages/dates-peras/README.fr.md) : le temps d’un `Instant` part avec la page, et ne connaît aucun calendrier.

## JSON

Une structure ou une énumération du module se lit depuis un texte JSON, et toute valeur de l’une d’elles s’écrit en JSON ([décision 0038](../decisions/0038-json.md)) :

```apeiron build
struct Server {
  host: String,
  port: i32,
}

enum Theme {
  Light,
  Dark,
}

struct Settings {
  title: String,
  theme: Theme,
  servers: Array<Server>,
  proxy: Option<String>,
}

export fn describe(text: String): String {
  match (Settings.fromJson(text)) {
    Ok(s) => {
      return `${s.title}: ${s.servers.length} servers`;
    }
    Err(e) => {
      return `invalid: ${e}`;
    }
  }
}

export fn save(s: Settings): String {
  return s.toJson();
}
```

`T.fromJson(text)` donne un `Result<T, String>`. Un texte qui n’est pas du JSON, ou dont la valeur n’est pas un `T`, est un `Err` que le programme teste, qui dit où et quoi : `servers[0].port: expected an integer from -2147483648 to 2147483647, found "80"`. Un champ manquant est une erreur, sauf s’il est une option ; un nombre qui ne tient pas dans son type entier est refusé, jamais arrondi. Une énumération s’écrit comme JSON en écrit une : une variante sans données par son nom, `"Dark"` ; une avec données par un objet d’une clé, `{ "Circle": [2.5] }`. Une table est un objet, ses clés lues selon leur type, `{ "12": "y" }` dans une `Map<i32, String>`, et les clés qui sont des entiers positifs viennent d’abord, par ordre croissant, comme JavaScript range celles d’un objet. Un ensemble est une liste. Un entier de 64 bits n’est lu que si un nombre JSON le tient exactement, jusqu’à 2⁵³ − 1 ; au-delà, écrivez-le en texte. `NaN` et les infinis s’écrivent `null`, comme en JavaScript.

Le JSON n’a pas de texte pour une fonction, un élément de la page ou un vecteur : un type qui en contient n’a ni `toJson` ni `fromJson` ([E0215](../errors/E0215.md)). Un type générique est lu comme celui que l’appel doit donner, `const page: Result<Page<i32>, String> = Page.fromJson(texte);`.

Le lecteur de chaque type est fait une fois, la première fois qu’il sert : lire 100 000 enregistrements prend le temps de `JSON.parse` suivi des champs vérifiés à la main, `extern` ou non. Un module owned lit et écrit aussi du JSON, avec les mêmes `T.fromJson(text)` et `x.toJson()` ([décision 0067](../decisions/0067-json-in-owned-modules.md), j1w) : un lecteur et un écrivain faits pour chaque type en WebAssembly, les mêmes chemins et messages ; `u64` et les énumérations à données n’y sont pas encore lus ([E0900](../errors/E0900.md)). Il est plus rapide que `JSON.parse` et l’objet passé sur les grands textes ; sur beaucoup de petits textes lus un à un dans Chromium, un module managed reste plus rapide (constat F364).

## Pas encore

- **Davantage du navigateur, typé** : les formulaires, `requestAnimationFrame`, les WebSockets et les workers, d’ici là déclarés dans un bloc `extern`.
- **Les fonctions `extern` génériques**, les exports par défaut, et la lecture des fichiers `.d.ts` pour proposer des blocs `extern`.
- **Les tableaux de ressources**, et une requête comme ressource annulée avec son propriétaire.
- **Les fonctions fléchées `async`**, une fonction fléchée qui s’appelle elle-même, et les fonctions données à JavaScript ou reçues de lui par un export.
- **Les options d’options**, refusées par [E0900](../errors/E0900.md) : en JavaScript, `Some(None)` et `None` valent tous deux `undefined`.
