# Vers un langage complet

Les sept phases que cette page prévoyait sont faites : les données sur le tas, un système de types complet, une bibliothèque standard, le mode managed, les modules et les paquets, le graphisme, l’outillage. Elle garde ce que chacune a apporté, avec la décision qui l’a mesuré, et ce que chacune a laissé pour plus tard, dit « ensuite ». La suite se choisit parmi les [idées](../ideas.md), à commencer par ce qui manque encore à un développeur TypeScript ; chaque fonctionnalité arrive comme le reste : vérifiée, expliquée en anglais et en français, testée, et documentée ici.

Deux exemples de cette page, aux phases 2 et 4, montrent une syntaxe que le compilateur refuse encore, ce que les tests de la documentation vérifient ; les autres se construisent.

## Phase 1 : les données sur le tas

Les premiers types qui ont besoin de mémoire, sur les fondations déjà construites : le vérificateur de libérations et l’allocateur de débogage.

- ~~`Array<T>` compilé : indexation avec vérification des bornes, `push`, `pop`, `for…of`~~ : fait pour tous les types d’éléments, chaînes et tableaux compris, avec `copy()`.
- ~~`String` compilé, en UTF-8~~ : fait, avec `+`, `+=`, `==`, `length` en octets et `copy()`.
- ~~`Option<T>` compilé~~ : fait, avec `?` et l’arithmétique vérifiée.
- ~~Les vérifications de possession : déplacements, `inout` et `sink`, alias refusés~~ : fait ([E0204](../errors/E0204.md), [E0206](../errors/E0206.md), [E0207](../errors/E0207.md), [E0209](../errors/E0209.md)), avec `inout` sur tous les types, et l’historique d’une valeur dans les erreurs : où elle a été reçue, déplacée, puis utilisée.

## Phase 2 : un système de types complet

Ce qui permet à un programme de dire précisément ce que ses données peuvent être.

- ~~**Des énumérations avec données, et `match`**, vérifié pour l’exhaustivité~~ : fait, voir [énumérations et match](../guide/enums.md).
- ~~**`Result<T, E>` et `?`**, pour des erreurs qui sont des valeurs~~ : fait, voir [les résultats](../guide/enums.md#les-résultats--des-erreurs-qui-sont-des-valeurs) ; un texte lu comme un nombre, `text.parseI32()`, donne une option.
- ~~**Des génériques**, sur les fonctions et les structures, avec des contraintes~~ : fait, sur les énumérations aussi, voir [génériques](../guide/generics.md) ; avec des contraintes prédéfinies, et des interfaces pour les vôtres.
- ~~**Des méthodes sur les structures** (`impl`) et **des interfaces** pour les comportements partagés, résolues à la compilation~~ : fait, voir [méthodes et interfaces](../guide/methods.md).
- ~~Tuples, alias de types, constantes de module compilées~~ : fait, voir [types](types.md#tuples) et [constantes de module](../guide/basics.md#constantes-de-module).
- ~~Variables de module compilées~~ : fait pour les nombres, les booléens, et les structures, énumérations et options de ceux-ci ([décision 0023](../decisions/0023-module-variables.md)), et pour les tableaux de nombres ou de structures de nombres ([décision 0082](../decisions/0082-arrays-a-module-keeps.md)) ; chaînes, tables et ensembles ensuite.
- ~~Tous les types entiers compilés, de `i8` à `u64`~~ : fait, les tableaux rangés à la largeur de chaque élément ([décision 0024](../decisions/0024-integer-types.md), [types](types.md)).
- ~~Un champ déplacé hors d’une structure, et les fonctions comme valeurs dans les modules owned~~ : fait ([décision 0025](../decisions/0025-moved-fields-and-function-values.md), [fonctions](../guide/functions.md#les-fonctions-comme-valeurs)) ; ~~les fermetures sur des nombres et des booléens~~ : fait ([décision 0026](../decisions/0026-closures.md)) ; ~~les fermetures sur des chaînes, des tableaux et des valeurs fonctions~~ : fait ([décision 0027](../decisions/0027-closures-over-the-heap.md)).
- ~~Les options et les déplacements comme JavaScript les écrit~~ : fait, un déplacement à l’appel, une option rétrécie par un test qui sort, un repli évalué seulement au besoin ([décision 0028](../decisions/0028-options-and-moves.md)). ~~Le partage par un compteur~~ : fait, `Rc<T>` en lecture seule et copié à l’écriture ([décision 0032](../decisions/0032-shared-values.md)).
- ~~Des boucles parallèles qui peuvent dessiner une image~~ : fait, appels purs et parts dans un tour ([décision 0031](../decisions/0031-useful-parallel-loops.md)) : le bassin de la décision 0029 sur quatre threads à 0,424 du temps du TypeScript.

```peras planned
fn parse_port(text: String): Result<u16, ParseError> {
  const n = text.parse::<u32>()?;
  if (n > 65535) {
    return Err(ParseError.OutOfRange);
  }
  return Ok(n.toU16());
}
```

## Phase 3 : une bibliothèque standard

Les outils de tous les jours, avec les mêmes règles : types explicites, aucune allocation cachée, erreurs sous forme de valeurs. Faite : l’allocateur de production, TLSF, est venu d’abord ([décision 0002](../decisions/0002-tlsf-allocator.md)), puis les morceaux de texte qui sont des vues sur le texte dont ils viennent ([décision 0004](../decisions/0004-strings-without-allocation.md)) ; les chaînes de méthodes en une seule boucle sont venues en dernier ([décision 0094](../decisions/0094-chains-walks-and-pairs.md)). La page des [méthodes](methods.md) dit le tout.

| Domaine     | Quoi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| texte       | ~~`slice`, `split`, `indexOf`, `includes`, `startsWith`, `replace`, `trim`, changement de casse, `join`, `toString` sur les entiers et les booléens, `parseI32`, `parseI64`, chaînes gabarits, flottants en texte~~ (fait)                                                                                                                                                                                                                                                                                                                                                                             |
| tableaux    | ~~`map`, `filter`, `reduce`, `find`, `findIndex`, `some`, `every`~~ (fait, avec les fonctions fléchées), ~~`sort`, `slice`, `concat`, `join`, `reverse`, `includes`, `indexOf`~~ (fait), ~~l’indice donné à une flèche, les tableaux remplis d’un coup~~ (fait, [décision 0088](../decisions/0088-ranges-filled-arrays-and-the-index.md), où l’intervalle a été mesuré et pas gardé), ~~itérateurs~~ (fait, [décision 0094](../decisions/0094-chains-walks-and-pairs.md) : les chaînes en une seule boucle, les clés, les valeurs et les paires d’une table parcourues, `forEach` ; pas de générateur) |
| collections | ~~`Map<K, V>`, `Set<T>`~~ (fait, [décision 0005](../decisions/0005-maps-and-sets.md) ; clés structures et flottants plus tard), ~~une file~~ (fait, `shift` et `unshift` sur un tableau à la place d’un `Deque<T>`, [décision 0089](../decisions/0089-a-queue.md))                                                                                                                                                                                                                                                                                                                                     |
| nombres     | ~~`min`, `max`, `clamp`, `pow`, `exp`, `log`, `atan2`, `hypot`~~ (fait), ~~constantes, nombres aléatoires avec graine~~ (fait, [décision 0085](../decisions/0085-constants-and-seeded-random.md))                                                                                                                                                                                                                                                                                                                                                                                                      |
| temps       | ~~durées et instants~~ (fait, [décision 0039](../decisions/0039-durations-and-instants.md)), ~~dates et fuseaux horaires~~ (faits, en paquet `dates-peras`, [décision 0090](../decisions/0090-dates-and-time-zones.md))                                                                                                                                                                                                                                                                                                                                                                                |
| données     | ~~JSON~~ (fait dans les modules managed, [décision 0038](../decisions/0038-json.md), et dans les modules owned, [décision 0067](../decisions/0067-json-in-owned-modules.md)), ~~encodage de texte, octets~~ (fait, [décision 0086](../decisions/0086-text-and-its-bytes.md))                                                                                                                                                                                                                                                                                                                           |

```peras build
export fn words(text: String): i32 {
  return text.split(" ").filter((w) => w.length > 0).length;
}
```

## Phase 4 : le mode managed, pour le reste de l’application

Les modules `.apeiron` compilés en JavaScript, pour tout ce qui parle au navigateur ([spécification](../spec.md#mode-managed), [décision 0008](../decisions/0008-managed-mode.md)). Fait : le langage se compile en JavaScript, avec le sens qu’ont les nombres dans les modules owned ([modules managed](../guide/managed.md)).

- ~~Les modules `.apeiron` compilés en JavaScript, par la CLI et le plugin Vite~~ : fait, avec `number` pour `f64`.
- ~~`async` et `await`~~ : fait.
- ~~Des appels des modules managed vers les modules owned, avec des conversions vérifiées à la frontière~~ : fait pour les nombres, les chaînes, les structures et les énumérations, et les tableaux, options, résultats, tables et ensembles de ceux-ci ([décision 0021](../decisions/0021-phases-4-and-5.md)).
- ~~Le DOM, les événements, `fetch`, les minuteries, le stockage, avec des API typées~~ : fait pour un sous-ensemble, la [référence du navigateur](browser.md) ([décision 0009](../decisions/0009-browser-and-resources.md)) ; les WebSockets, les Web Workers, les formulaires et `requestAnimationFrame` ensuite.
- ~~Des règles qui empêchent les fuites classiques : un écouteur ou une minuterie est une ressource, libérée avec son propriétaire, et un détecteur de fuites signale celles qui ne le sont pas~~ : fait.
- ~~Des fonctions fléchées à instructions qui capturent ce qu’elles utilisent, et les fonctions comme valeurs~~ : fait ([guide](../guide/managed.md#fonctions-fléchées)) ; l’étude de cas garde son état dans le tableau qu’elle monte, affiché deux fois dans une page.
- ~~Remplacer une ressource libère la précédente~~ : fait, avec un `Slot` de groupe pour une fonction fléchée qui en remplace une ([référence du navigateur](browser.md)) ; l’étude de cas cherche après un délai.
- ~~`sortBy(clé)`~~ : fait, `sortBy` et `sortByDescending` dans les deux modes ([méthodes](methods.md#trier-par-une-clé)), 3 à 7 fois la vitesse de TypeScript par un nombre.
- ~~`toFixed`~~ : fait, dans les deux modes, le texte de JavaScript par construction ([méthodes](methods.md#en-texte)) ; le coût sur la machine est mesuré à chaque étape désormais ([décision 0012](../decisions/0012-cost-on-the-machine.md)).
- ~~Le débordement d’entier arrêté en debug~~ : fait, dans les deux modes, le compteur d’une boucle comptée non vérifié ; la production reboucle, sans coût ([types](types.md)).
- Ensuite, dans l’ordre mesuré par la [décision 0011](../decisions/0011-what-to-build-next.md) : ~~les structures entre `.apeiron` et `.peras`~~ (fait) ; des éléments possédés par un groupe.

```apeiron planned
import { inside } from "./mandel.peras";

export async fn render(canvas: HTMLCanvasElement): Promise<void> {
  const response = await fetch("/settings.json");
  const settings = Settings.fromJson(await response.text())?;
  draw(canvas, settings, inside);
}
```

## Phase 5 : modules et paquets

- ~~`import` et `export` entre modules Peras~~ : fait pour les fonctions, structures et énumérations, chaque fichier d’un build compilé dans un seul module WebAssembly, cycles refusés ([décision 0022](../decisions/0022-owned-modules.md), [modules](../guide/modules.md)) ; les méthodes d’un type passent avec lui, et une structure ou une énumération générique sans contrainte, pour tout argument de type, un type du fichier qui importe compris ([décision 0059](../decisions/0059-generics-and-methods-across-files.md)) ; les modules managed s’importent aussi entre eux, chaque fichier son propre module ES ([décision 0080](../decisions/0080-managed-modules-that-import-each-other.md)) ; les fonctions génériques et les génériques avec contrainte ensuite.
- ~~L’utilisation typée des bibliothèques JavaScript~~ : fait avec les blocs `extern`, chaque valeur venue de JavaScript vérifiée contre les types déclarés ([décision 0010](../decisions/0010-calling-javascript.md)) ; des blocs `extern` proposés à partir des déclarations `.d.ts` ensuite.
- ~~Des paquets : un manifeste, des versions, un registre~~ : fait avec npm comme registre, le `package.json` d’un paquet nommant ses fichiers Peras sous `"peras"`, `pnpm add geometry` puis `import { … } from "geometry"`, trouvé dans un `node_modules` au-dessus du fichier ([décision 0073](../decisions/0073-packages.md), [modules](../guide/modules.md#paquets)).

## Phase 6 : graphisme et performance

Ce que la spécification appelle la rastérisation ([spécification](../spec.md#rasterisation)).

- ~~`Framebuffer<Rgba8>` et les types de pixels, partagés avec le canvas sans copie~~ : fait, mesuré ([décision 0047](../decisions/0047-framebuffer.md)), f3 retenu. Le `roundEven()` d’un flottant arrondit une moitié au pair en une instruction, comme un `Uint8ClampedArray` stocke un nombre ; le framebuffer est un paquet de l’espace de travail, `packages/framebuffer-peras`, écrit avec des méthodes, ses méthodes de dessin `@frame` (décision 0081) ; une image dessinée dans un tableau gardé dans la mémoire du module est montrée par une vue, sans pixel copié. La scène de particules de 3,08 à 2,14 fois le temps de TypeScript, une image pleine de 3,57 à 1,80.
- ~~Des types et des opérations SIMD~~ : fait, `f32x4`, `i32x4` et `f64x2` écrits à la main, dans les deux modes ([décision 0078](../decisions/0078-vectors-written-by-hand.md), [guide](../guide/vectors.md)) ; `u8x16` et une voie choisie à l’exécution ensuite.
- ~~La règle `@frame`~~ : faite, une fonction marquée `@frame` ne peut pas allouer, elle-même ou à travers ce qu’elle appelle, et le compilateur le prouve sur l’IR ([décision 0081](../decisions/0081-the-frame-rule.md), [guide](../guide/frame.md)) ; son chargeur ne prend qu’un `PerasArray`.
- ~~L’allocateur `Pool<T>`~~ : mesuré et pas gardé ([décision 0044](../decisions/0044-pools.md)) : un pool dont les poignées portent une génération attrape chaque lecture périmée, et coûte de 25 à 41 % de temps et de 12 à 21 % de mémoire face à des indices à la main, même quand le compilateur le vérifie une fois par parcours ; l’essentiel de ce coût est la disposition de ses poignées, qu’une décision ultérieure sur la disposition des tableaux de structures pourrait reprendre. Les arènes ont été mesurées et pas gardées ([décision 0043](../decisions/0043-arenas.md)) : une arène écrite gagne de 6 à 7 % sur les valeurs temporaires d’une image, et coûte plus de mémoire que les règles ne le permettent ; elles pourront revenir avec `@frame`, comme une arène dont la taille est un budget déclaré.
- ~~La mémoire en flux par proximité~~ : mesurée, la règle du jeu gardée ([décision 0083](../decisions/0083-memory-streamed-by-proximity.md)), sur le canal typé qui a atterri pour elle ([décision 0082](../decisions/0082-arrays-a-module-keeps.md) : un module owned garde ses tableaux, un module managed lui passe des nombres). Sur un magasin de 200 carrés de la ville du jeu, un score de proximité manquait 0,44 de ce que manque la règle du jeu sur un vol scripté et 3,05 fois plus sur des marches au hasard ; LRU jusqu’à dix-sept fois ; chaque option sans image manquée et avec une mémoire plate.
- ~~Des liaisons WebGPU~~ : fait, mesuré, rien ajouté ([décision 0084](../decisions/0084-a-bridge-to-webgpu.md), [guide](../guide/webgpu.md)) : le tableau d’un module va déjà au GPU en une copie et sans conversion, par `queue.writeBuffer(buffer, 0, xs.view())` ; une vue gardée épargne environ 120 octets de déchets par image sans gain de temps montré, et une méthode du chargeur coûte 219 octets à chaque module qui utilise le tas.

## Phase 7 : l’outillage

- Une extension d’éditeur : faite, `packages/vscode-peras`, une extension VS Code ouverte qui interroge `perasc serve` ([décision 0061](../decisions/0061-an-open-editor-extension.md)) : la coloration, les erreurs à la frappe et leur explication, la complétion, le survol, aller à la définition, les références, le renommage dans un fichier, le formatage, la taille du module et le SIMD à l’enregistrement, les commandes du projet ([éditeurs](../guide/editors.md)) ; le renommage entre fichiers et d’un champ ensuite (F313).
- Un formateur, pour que tous les fichiers Peras se ressemblent : fait, `perasc fmt` à une largeur de 100 ([décision 0041](../decisions/0041-formatter.md)).
- Un lanceur de tests : des tests écrits en Peras, lancés par Vitest : fait, des blocs `test` et `expect(a).toBe(b)` ([décision 0040](../decisions/0040-tests.md)).
- `create-peras`, pour démarrer un projet en une commande : fait, `node packages/create-peras/index.mjs <dossier>` (`pnpm create peras` une fois publié), un projet Vite, Peras et Vitest qui se construit, se teste et passe son audit ([décision 0071](../decisions/0071-create-peras.md)) ; `--from` lie les paquets et le `perasc` de ce dépôt jusqu’à leur publication.
- Un bac à sable dans cette documentation : fait, la page [Essayer Peras](../try.md) : `perasc` lui-même, construit pour WASI, tourne dans un worker de la page et donne le module de `perasc build` octet pour octet, ses diagnostics pendant la frappe ([décision 0072](../decisions/0072-playground.md)) ; modules owned seulement, les modules managed ensuite.

Hors de cette liste, par le choix du propriétaire le 2026-12-11, puisque rien n’en est construit dans ce dépôt : les outils qui étudient une application restent propriétaires ([décision 0060](../decisions/0060-a-permissive-licence.md)) : un analyseur de fuites mémoire, construit sur ce que Peras publie. Les contrôles de fuites de l’allocateur de débogage restent dans le langage.

## Phase 8 : la stabilité

Ce qu’une première publication figerait, réglé avant elle ([décision 0096](../decisions/0096-what-a-version-may-change.md)) :

- Ce qu’une version peut changer, et comment elle le dit : fait, [décision 0096](../decisions/0096-what-a-version-may-change.md).
- Les mots que JavaScript réserve, qui ne nomment plus ni variable, ni fonction, ni type : fait, vingt-neuf, `yield`, `switch`, `new` ([mots-clés](keywords.md#réservés-avec-javascript)).
- `toUpperCase`, `toLowerCase` et `trim` sur chaque caractère, et pas sur le seul ASCII.
- Un résultat sans effet que personne ne lit, `xs.concat(ys);`, refusé.
- Les fonctions de `Math` qui manquaient : fait, seize, `log2`, `cbrt`, `trunc`, les fonctions inverses, avec les résultats de JavaScript dans les deux modes ([méthodes](methods.md#flottants)) ; aucun conseil ne donne un autre nombre (F393 à F395).
- `a ? b : c` et `a ?? b`.
- Ce qui diffère de TypeScript, sur une page : la longueur d’un texte, ce que partage une valeur lue dans une autre.

## Avant d’utiliser Peras en production

Une revue extérieure du projet, en novembre 2026, a déconseillé de l’utiliser en production pour l’instant. Ses faits qui tiennent, vérifiés dans ce dépôt, sont gardés ici ; chacun est du travail pour les phases ci-dessus, pas un verdict sur la direction du langage. Les travaux publiés sur l’adoption d’un nouveau langage, qui touchent plusieurs d’entre eux, sont dans [la recherche derrière Peras](../research.md#ladoption-et-ses-risques).

- **Version 0.7.0, sans promesse de stabilité encore** : son chiffre du milieu est le nombre de phases de cette page qui sont faites ([décision 0063](../decisions/0063-versions.md)), et seul ce chiffre peut casser un programme ; un changement qui en casse un est annoncé dans le journal des modifications. Ce qui peut changer entre deux de ces versions est la [décision 0096](../decisions/0096-what-a-version-may-change.md), en vigueur à partir de la 0.8.0.
- **La moitié de la conception manquait** : les modules `.apeiron` se compilent en JavaScript et appellent les modules owned ([modules managed](../guide/managed.md)), avec une partie typée du navigateur ([référence du navigateur](browser.md), [décision 0009](../decisions/0009-browser-and-resources.md)) ; la bibliothèque standard est intégrée au compilateur, et `std/` ne contient que son README.
- **Un seul mainteneur** : le projet dépend d’une personne, aidée d’un assistant d’IA ; il n’a pas encore de communauté.
- **Pas de bibliothèques à lui** : le plan est d’utiliser celles de npm, pas de les réécrire ; un module managed les appelle par des blocs `extern`, chacun déclaré à la main ([décision 0010](../decisions/0010-calling-javascript.md)).
- **Pas encore de code sur le GPU** : un module tourne tel quel dans des Web Workers, une instance chacun, mesuré 2,6 à 2,9 fois plus rapide sur 4 cœurs là où le travail l’emporte sur la copie des données, et plus lent sinon ([Web Workers](../../../bench/README.fr.md#web-workers)) ; un `parallel for` tourne sur tous les cœurs en mémoire partagée, avec `--threads on` ([décision 0007](../decisions/0007-threads-over-shared-memory.md), [décision 0031](../decisions/0031-useful-parallel-loops.md)) ; la page envoie elle-même les tableaux d’un module à WebGPU ([guide](../guide/webgpu.md)), et Peras ne compile aucun shader.
- **La possession s’apprend** : les diagnostics expliquent chaque refus, avec l’historique de la valeur et la correction, mais il n’existe pas encore de savoir communautaire sur lequel s’appuyer.
- **Comparé à Rust et AssemblyScript tels qu’on les écrit habituellement, pas encore à leurs experts** : Peras va à la vitesse du Rust idiomatique, devant là où son compilateur en fait plus (boucles SIMD avec conditions, tri par base, passage du texte), et 2,3 à 7,6 fois plus vite qu’AssemblyScript là où il alloue ou parcourt des tableaux ([face à Rust et AssemblyScript](../../../bench/README.fr.md#face-à-rust-et-assemblyscript)).
- **Une licence manquait** : réglé par la [décision 0006](../decisions/0006-licensing.md).

Aujourd’hui, Peras a sa place là où son risque reste petit : quelques fonctions de calcul, compilées en WebAssembly et appelées depuis une application TypeScript à travers le plugin Vite.

## Pourquoi cet ordre

1. **Les données d’abord** : presque tout programme a besoin de tableaux et de texte, et les fondations mémoire pour eux sont prêtes.
2. **Les types ensuite** : les énumérations, `match`, `Result` et les génériques changent la façon d’écrire chaque API suivante ; la bibliothèque standard se conçoit dessus, pas avant.
3. **La bibliothèque standard** donne ensuite à chaque type les méthodes qui le rendent utile.
4. **Le mode managed** ouvre le navigateur : le DOM et `async` font de Peras un langage d’application, pas seulement de calcul.
5. **Modules, graphisme et outillage** suivent, la prise en charge des éditeurs démarrant dès que le système de types est stable.

Ce qui fonctionne déjà est sur la [page d’état](status.md).
