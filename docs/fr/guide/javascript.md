# Peras et JavaScript

Un module Peras s’utilise depuis JavaScript ou TypeScript comme n’importe quel module ES.

## Ce qu’écrit `perasc build`

Pour `geometry.peras` :

| Fichier         | Contenu                                                               |
| --------------- | --------------------------------------------------------------------- |
| `geometry.wasm` | le module WebAssembly                                                 |
| `geometry.js`   | un module ES qui le charge et exporte les fonctions marquées `export` |
| `geometry.d.ts` | les déclarations TypeScript                                           |

## Les types à la frontière

| Peras                                    | JavaScript                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `i8` à `i32`, `u8` à `u32`, `f32`, `f64` | `number`                                                                                                                                    |
| `i64`, `u64`                             | `bigint`                                                                                                                                    |
| `bool`                                   | `boolean`                                                                                                                                   |
| une structure                            | un simple objet, déclaré comme `interface`                                                                                                  |
| une énumération                          | un objet, `{ kind: "Circle", values: [2.5] }`, déclaré comme une union ([énumérations](enums.md#en-javascript))                             |
| `Result<T, E>`                           | `{ kind: "Ok", values: [valeur] }` ou `{ kind: "Err", values: [erreur] }`                                                                   |
| un tuple, `(i32, String)`                | un tableau, `[number, string]`                                                                                                              |
| `Option<T>`                              | la valeur, ou `undefined`                                                                                                                   |
| `Array<T>`                               | un tableau, d’objets pour des structures, copié à l’entrée et à la sortie                                                                   |
| `String`                                 | une chaîne, copiée en UTF-8 ; en paramètre, aussi un `Uint8Array` d’octets UTF-8, copiés tels quels ([plus bas](#le-texte-donné-en-octets)) |
| `Map<K, V>`, `Set<K>`                    | une `Map` ou un `Set`, copiés dans l’ordre d’insertion, à l’entrée et à la sortie ; un `inout` reçoit en retour les entrées de la fonction  |

```peras build
export struct Rect {
  width: f64;
  height: f64;
}

export fn area(r: Rect): f64 {
  return r.width * r.height;
}

export fn big(r: Rect): bool {
  return area(r) > 100.0;
}
```

```ts
import { area, big } from "./shapes.peras";

area({ width: 3, height: 4 }); // 12
big({ width: 30, height: 4 }); // true
```

Le chargeur convertit à la frontière : un objet passé en argument est copié champ par champ, si bien que Peras n’en garde jamais de référence, et que les modifications faites par Peras ne l’atteignent jamais. Un tableau est copié de la même façon, élément par élément ; seul un paramètre `inout` est recopié dans le tableau passé ([collections](collections.md#en-javascript)).

## Les valeurs qu’un type ne peut pas contenir

TypeScript ne connaît qu’un type de nombre, `number`, et des données lues du JSON échappent même à celui-là. Dans un build de débogage, celui par défaut de `perasc build` et du serveur de développement de Vite, une valeur que JavaScript donne et que son type ne peut pas contenir arrête l’appel avant qu’il ne commence, dans les modules `.peras` comme `.apeiron` ([décision 0093](../decisions/0093-errors-no-longer-silent.md)) :

```text
RangeError: `rows[1].count` vaut 0.1, que `i32` ne peut pas contenir : JavaScript l’a donné, et un build de production ne le dirait pas
```

C’est une `RangeError` pour un nombre, une `TypeError` pour tout le reste, un champ oublié compris : `row.count` vaut `undefined`. Un build de production ne regarde rien, pour la vitesse : un module owned prend le nombre comme le ferait un tableau typé, 0.1 pour 0 et 3000000000 pour -1294967296. Un tableau typé et un `PerasArray` sont pris tels quels dans les deux, leurs éléments ayant déjà une largeur.

## Le texte donné en octets

Les données arrivent souvent en octets : le `arrayBuffer()` d’une réponse, un fichier, un message binaire. Un paramètre de type `String` prend de tels octets sous forme de `Uint8Array`, sans qu’aucune chaîne ne soit construite entre les deux ([décision 0020](../decisions/0020-text-as-bytes.md)) :

```ts
import { summarize } from "./dashboard.peras";

const bytes = new Uint8Array(await (await fetch("/sales.csv")).arrayBuffer());
const summary = summarize(bytes); // pas de TextDecoder, pas de chaîne JavaScript
```

- **Les octets doivent être de l’UTF-8.** Ils sont vérifiés comme les vérifie `new TextDecoder("utf-8", { fatal: true })`. Des octets qui ne sont pas de l’UTF-8 lèvent une `TypeError`, et rien ne reste alloué. Un décodeur non strict mettrait `\uFFFD` à leur place ; pour obtenir cela, décodez-les vous-même et passez la chaîne.
- **Une marque d’ordre des octets au début est retirée,** comme un décodeur la retire. Un U+FEFF ailleurs est un caractère.
- **Les octets sont copiés dans le module.** Changer le `Uint8Array` ensuite ne change rien dans Peras.
- **Pour la mémoire.** Passer les octets épargne la chaîne JavaScript qu’un `TextDecoder` construirait, aussi grande que le texte, et le temps de la décoder puis de la réencoder. Dans le tableau de bord de la décision 0014, à 4 000 000 de lignes, le pic de mémoire de Peras est passé de 171,6 à 49,4 Mio.

## Des tableaux sans copie

Un tableau de nombres passé à une fonction exportée est copié dans la mémoire du module, et recopié en retour pour un `inout` : O(n) à chaque appel. Pour les grands tableaux, un `PerasArray` reste dans la mémoire du module et se passe sans copie. <span class="status compiled">compilé</span>

```js
import { scale, sum, __perasHeap } from "./points.peras";

const xs = __perasHeap.array("f32", 1_000_000); // des zéros ; ou depuis un tableau de nombres
xs.view().set(samples); // un Float32Array sur la mémoire du module
scale(xs, 2); // inout : modifié sur place, rien n'est recopié
const total = sum(xs); // prêté : rien n'est copié
xs.release(); // rend sa mémoire
```

- `__perasHeap.array(kind, init)` en crée un : `kind` est le type d’un nombre, `"i32"`, `"f64"`, `"u8"` et les autres, ou `"bool"`, et `init` est une longueur (des zéros) ou un tableau de valeurs.
- Toute fonction exportée qui prend un tableau de nombres l'accepte : prêté à un paramètre simple, modifié sur place par un `inout`, donné à un `sink`, après quoi on ne peut plus s'en servir.
- `view()` est un tableau typé sur ses éléments, sans copie. Il reste valable jusqu'au prochain appel au module, qui peut agrandir sa mémoire ou déplacer les éléments : prenez une nouvelle vue après chaque appel.
- `toArray()` le copie dans un tableau JavaScript ; `length` et `kind` le décrivent.
- `release()` rend aussitôt sa mémoire. Un tableau jamais libéré est rendu quand le ramasse-miettes le collecte.

Sur un million de `f32`, `sum` passe de 5,2 à 1,5 ms, et `scale`, qui modifie son tableau, de 11,5 à 0,8 ms : les copies faisaient l'essentiel du temps.

## Les boucles vectorielles

Une boucle dont les tours sont indépendants calcule quatre `i32` ou `f32`, ou deux `f64`, à la fois, avec les vecteurs de 128 bits de WebAssembly ; la boucle telle qu’écrite termine les derniers tours. Le résultat est exactement celui de la boucle telle qu’écrite : Peras ne vectorise que ce que chaque voie calcule de la même façon. Un `if` qui compare des nombres est vectorisé aussi : les deux branches s’exécutent dans chaque voie, et chaque voie garde le résultat de la branche qu’elle aurait prise. Dans `bench/browser`, un filtre de gris sur 4 millions de pixels passe d’environ 10 à 5 ms, deux fois plus vite que le même JavaScript.

```peras build
export fn gain(samples: inout Array<f32>, g: f32): void {
  for (let i = 0; i < samples.length; i++) {
    samples[i] = samples[i] * g;
  }
}
```

Le runtime s’en sert aussi, pour chercher un octet seize à la fois : `split` sur un million de caractères prend 35 % de temps en moins.

Le SIMD de WebAssembly est activé par défaut. Un module qui s’en sert, dans ses boucles ou son runtime, demande Chrome et Edge 91, Firefox 89, Safari 16.4, Node 16.4 ou suivants ; ailleurs, son chargeur lève une erreur qui le dit avant de charger quoi que ce soit. `perasc build --simd off`, ou `simd: false` pour Vite, compile sans lui, pour les moteurs qui n’en ont pas, comme Safari avant 16.4 sur les iPhone bloqués à iOS 15.

## Threads

`perasc build --threads on`, ou `threads: true` pour Vite, fait tourner les tours de chaque boucle [`parallel for`](control-flow.md#parallel-for) sur tous les cœurs ([décision 0007](../decisions/0007-threads-over-shared-memory.md)). Le module, son runtime et un pool de workers partagent une seule mémoire : aucune donnée n’est copiée. La page appelle la boucle, donne une part de ses tours à chaque worker, fait la sienne, et les attend. `threads` peut aussi être une fonction du chemin du fichier, `threads: (file) => file.endsWith("-rows.peras")`, qui ne construit ainsi que ces modules : `--threads on` change un module même sans `parallel for`, sa mémoire alors partagée, et une page garde ses autres modules tels quels.

Les threads demandent une page qui peut partager sa mémoire, servie avec deux en-têtes :

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Le serveur de développement de Vite les envoie quand `threads` est activé ; en production, le serveur doit le faire. Ailleurs, dans Node ou sur une page sans eux, le module se charge tout de même et fait tourner chaque boucle sur un seul fil, avec les mêmes résultats. `__perasHeap.threads()` dit combien de fils les font tourner.

Dans `bench/browser`, sur 4 cœurs, 200 pas d’un million de particules vont 2,7 à 2,8 fois plus vite que sur un fil, 10 pas 2 à 2,2 fois, un filtre de gris sur 16 Mo 1,7 à 1,9 fois, sa somme de contrôle comprise, qu’une seconde boucle calcule sur un fil.

## Avec Vite

```ts
// vite.config.ts
import { defineConfig } from "vite";
import peras from "vite-plugin-peras";

export default defineConfig({
  plugins: [peras({ lang: "fr" })],
});
```

| Option      | Par défaut                                                                                          | Sens                                                                                                    |
| ----------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `perasc`    | la variable `PERASC`, puis le paquet `perasc` installé dans le projet, puis `perasc` dans le `PATH` | le compilateur à lancer                                                                                 |
| `lang`      | celle du système                                                                                    | `"en"` ou `"fr"` pour les diagnostics                                                                   |
| `dts`       | `true`                                                                                              | écrire `nom.d.peras.ts` à côté de chaque `nom.peras`, `nom.d.apeiron.ts` à côté de chaque `nom.apeiron` |
| `allocator` | `debug` pour le serveur de développement, `tlsf` pour `vite build`                                  | l’allocateur des modules qui utilisent le tas                                                           |
| `simd`      | `true`                                                                                              | le SIMD de WebAssembly dans les boucles et le runtime ; `false` pour les moteurs qui n’en ont pas       |
| `threads`   | `false`                                                                                             | les boucles `parallel for` sur tous les cœurs ; le serveur de développement isole la page               |

En développement, le WebAssembly est intégré au module ; `vite build` l’émet comme un fichier séparé, compilé pendant son téléchargement. Une erreur dans un fichier `.peras` s’affiche dans l’overlay de Vite avec son extrait, sa cause et sa correction, et fait échouer `vite build`. Le plugin compile aussi les fichiers `.apeiron`, en JavaScript ([modules managed](managed.md)).

## Les erreurs mémoire à l’exécution

Dans un module qui utilise le tas, l’allocateur de débogage lève une `PerasMemoryError` sur un bug mémoire, avec les sites concernés dans son message, et dans `allocSite` et `releaseSite`. Un tel module exporte aussi `__perasHeap` :

```ts
import { __perasHeap } from "./parser.peras";

__perasHeap.live(); // blocs encore vivants
__perasHeap.checkLeaks(); // lève une erreur s’il en reste
```

Un indice hors limites lève une `RangeError`, dans la langue choisie à la construction du module :

```text
RangeError: l’indice 3 est hors limites : la longueur est 3
```

Une telle erreur arrête l’appel, pas le module : attrapez-la, et continuez d’appeler. La mémoire que l’appel arrêté avait prise est rendue, une fois que votre code a fini de traiter l’erreur ; ce que vous tenez, un `PerasArray`, et les variables du module restent, avec ce que l’appel y avait déjà écrit ([décision 0093](../decisions/0093-errors-no-longer-silent.md)).

C’est la fin du guide. La [référence](../reference/status.md) liste tout ce que le langage offre aujourd’hui.
