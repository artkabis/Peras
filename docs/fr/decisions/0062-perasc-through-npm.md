# 0062 : Distribuer `perasc` par npm

_Original anglais : [../../en/decisions/0062-perasc-through-npm.md](../../en/decisions/0062-perasc-through-npm.md)._

_Statut : **ouverte** : rien n’est publié, et la première version est au propriétaire de publier. Protocole enregistré le 2026-12-02 ; mesurée le 2026-12-14 ([`bench/npm`](../../../bench/npm), six passes de 21 tours) ; A retenue par la règle enregistrée et choisie par le propriétaire le jour même, sa portée au-delà de Linux x64 à mesurer par la CI qui construit ses binaires ; l’entrée attend les choix du propriétaire (noms, compte, version) ; prête pour la première version le 2026-12-29 ([Publier sur npm](../publishing.md)) ; rien de publié. Demandée par le propriétaire le 2026-12-02 : le passage de npm à Peras est une friction pour l’adoption du langage._

## Contexte

`vite-plugin-peras`, `vitest-peras` et `create-peras` ne dépendent d’aucun paquet ; ils demandent Vite et Vitest, qu’un projet a. Mais ils cherchent `perasc` dans le `PATH`, et la seule façon de l’obtenir est d’installer Rust, de cloner ce dépôt et de lancer `cargo build --release -p perasc` ([premiers pas](../guide/getting-started.md)). Un développeur JavaScript qui tape `pnpm add -D vite-plugin-peras` n’obtient rien qui compile.

Lu avant ce protocole : le backend par défaut de `perasc`, `direct`, écrit le WebAssembly lui-même ; seul le backend `rust` lance `cargo` et `wasm-bindgen` (`crates/perasc-driver/src/lib.rs`). `perasc` peut être livré seul.

## La référence (M053)

Ce qu’a un utilisateur sans elle : installer Rust avec `rustup`, cloner, construire `perasc`, le mettre dans le `PATH` ou dans `PERASC`. Chaque critère compare avec cela, dans les unités que l’utilisateur rencontre : minutes avant que la première page tourne, octets téléchargés, commandes tapées.

## Options, chacune construite

- **A. Des binaires natifs, un paquet par plateforme** : un paquet `perasc` dont les dépendances optionnelles contiennent chacune le binaire d’un système et d’un processeur (Linux x64 et arm64, macOS x64 et arm64, Windows x64), comme le livrent esbuild, Biome et SWC ; le gestionnaire de paquets n’installe que celui qui convient. Chaque binaire construit par la CI sur sa propre machine.
- **B. `perasc` compilé en WebAssembly, lancé par le `node:wasi` de Node lui-même** : un seul paquet pour tous les systèmes, aucun binaire. Deux façons de l’appeler, mesurées à part (M043) :
  - B1 : le plugin compile le module une fois et l’appelle dans son propre processus à chaque build ;
  - B2 : une commande `perasc` qui démarre le module à chaque appel, comme la native.
- **C. A, et B là où aucun binaire ne convient** : un système sans son paquet se replie sur B.
- **D. Un script lancé à l’installation qui télécharge le binaire de la version** : construit pour être mesuré, comme esbuild le livrait autrefois.
- **E. Des archives signées et un index, sans npm, comme Zig les livre, et mieux** (demandé par le propriétaire le 2026-12-02 : « si nous pouvons faire mieux, il faudra le faire ») : une archive par système dans les versions du dépôt, un index de chaque archive avec sa somme de contrôle, comme l’`index.json` de Zig. Zig signe chaque archive avec minisign, laisse des miroirs les servir sans leur faire confiance, et ne donne aucun moyen à un outil d’obtenir sa clé (un ticket de son site, lu par une recherche, pas sur ses pages, que cette session ne peut atteindre). E fait trois choses de plus : l’index est signé lui aussi, pas seulement les archives ; la clé publique (Ed25519) est gardée dans ce dépôt et fixée dans chaque outil, pour qu’un outil la vérifie sans rien demander à personne ; chaque archive porte l’attestation de la CI, qui la lie au commit et au passage qui l’a construite (`gh attestation verify`). Vérifier ne demande que ce qu’a un utilisateur : le `node:crypto` de Node vérifie Ed25519 sans paquet. Aucun script passé du réseau à un shell. A, B et C peuvent prendre leurs binaires dans les archives de E, comme le `zig-pypi` de Zig prend celles de Zig pour PyPI.

Ce que publie chaque option reste le même compilateur : aucune option ne change le code de `perasc`.

## Bornes fermes, vérifiées d’abord

Une option qui en manque une est écartée, quoi qu’elle apporte :

- **B-1, les mêmes modules** : chaque `.peras` des bancs et des exemples construit par l’option donne, octet pour octet, le module que donne le `perasc` natif du même commit.
- **B-2, le compilateur inchangé** : l’option ne demande aucun changement du code de `perasc` ; B s’appuie sur le fait que `perasc` se construit pour `wasm32-wasip1` tel qu’il est, ce qu’un contrôle de la CI tient une fois B retenue.
- **B-3, rien de publié pour mesurer** : les paquets sont installés depuis des archives locales (`pnpm pack`), jamais depuis un registre ; publier revient au propriétaire.
- **B-4, la sûreté de ce qui est installé** : aucun script lancé à l’installation pour A, B et C ; rien de téléchargé hors du registre ; `pnpm audit` sans vulnérabilité ; la provenance du paquet vérifiable (`npm audit signatures`) une fois publié depuis la CI. D est mesurée pour montrer ce qu’elle coûte, et manque B-4 par nature sauf si la mesure montre le contraire. Pour E : chaque archive et l’index signés, la clé fixée, chaque vérification écrite avec Node ou `gh` seuls.

## Critères, enregistrés avant toute mesure

1. **Vitesse** : le temps d’un build, fichier par fichier, sur chaque `.peras` des bancs et des exemples, chaque option contre le binaire natif, alternés dans un processus, 21 tours, avec un A/A ; puis le premier build d’un projet de `create-peras` et un rebuild après un changement, par Vite.
2. **Charge processeur** : temps de cœur du premier build et d’un rebuild.
3. **Mémoire et octets** : octets téléchargés et dépaquetés par le `pnpm add` de chaque option ; mémoire résidente pendant un build.
4. **Facilité** : d’un dossier vide à une page qui fait tourner Peras, sur chaque système de la CI : commandes, notions, erreurs rencontrées, contre la référence.
5. **Portée** : les systèmes où l’option s’installe et construit ; un système qu’elle n’atteint pas est listé, jamais estimé.

L’option retenue tient B-1 à B-4, atteint chaque système que fait tourner la CI, et est la plus rapide parmi celles dont la facilité est la meilleure ; quand deux sont dans le bruit, la plus petite installation l’emporte.

## Ce qui est connu avant toute mesure

Observé en enregistrant, au commit `8057450`, et pas une mesure (un seul passage, rien de contrôlé ; « non montré » selon la [décision 0054](0054-method-of-the-benchmarks.md)) :

- `cargo build --release -p perasc --target wasm32-wasip1` réussit sans changement du code : un module de 3 615 580 octets, à côté d’un binaire natif d’environ 5 Mo.
- Lancé par Node 24 à travers `node:wasi`, il construit quatre fichiers du dépôt (`examples/mnemosyne/src/markdown.peras`, `bench/arena/keep.peras`, `bench/closures/ease/fixed/p4-lend.peras`, `bench/frame/plasma-f3.peras`) en les modules qu’écrit le binaire natif, octet pour octet.
- `perasc` a affiché 51 ms pour le premier sous WebAssembly et 3 ms en natif : l’ordre de ce que le critère 1 mesurera, pas un chiffre pour lui.
- Node 24 affiche que WASI « is an experimental feature and might change at any time » : B et C dépendent d’une interface que Node ne tient pas encore pour stable. Son état dans les versions de Node d’`engines` est lu avant le verdict.
- Le premier essai a donné à WASI deux dossiers qui se recouvrent (`/` et le dossier courant) ; un chemin absolu a été écrit sous le dossier courant. B passe les dossiers qu’on lui donne et rien de plus.

## Laissé au propriétaire

- Les noms des paquets et leur portée sur npm, le compte, sa double authentification et la publication depuis la CI avec provenance.
- Les versions : une préversion (`0.x`, sous l’étiquette `next`) et la règle pour un changement qui casse un programme, avant toute publication.

## Bruit et bornes (M042, M054, M055)

Un A/A dans chaque série ; chaque borne essayée deux fois sur le même code avant d’être enregistrée ; chaque appel borné dans le temps, et la série dit où elle en est.

## Registre

Mesurée le 2026-12-14 par `scripts/bench-npm.mjs` : Intel Xeon à 2,30 GHz, 4 cœurs, Node 24.22.3, pnpm 12.16.1, Vite 8.3.5. Chaque paquet installé depuis le registre du script sur 127.0.0.1, rien de publié (B-3). Trois passes de 21 tours par fichier au commit `de85c30` ([`run-1`](../../../bench/npm/run-1/RESULTS.md), [`run-2`](../../../bench/npm/run-2/RESULTS.md), [`run-3`](../../../bench/npm/run-3/RESULTS.md)), et trois passes de 21 tours à travers Vite à `09b68a2` ([`vite-1`](../../../bench/npm/vite-1/RESULTS.md), [`vite-2`](../../../bench/npm/vite-2/RESULTS.md), [`vite-3`](../../../bench/npm/vite-3/RESULTS.md)). Chaque option est appelée comme un outil l’appellerait :

- `a`, `c` : la commande `perasc` que pnpm met dans `node_modules/.bin`, un script de Node qui lance le binaire ;
- `a-direct` : le chemin du binaire, résolu depuis le paquet de son système comme un plugin le ferait ;
- `b1` : le WebAssembly compilé une fois et exécuté dans le processus de l’appelant ;
- `b2`, `cw` : la commande, qui lance le WebAssembly à chaque appel (`cw`, C installée sans ses dépendances optionnelles, s’y replie) ;
- `d` : la commande, un script `sh` que pnpm écrit devant le binaire que le script d’installation a récupéré ;
- `e` : le binaire que l’installeur de E a écrit.

### Les bornes

- **B-1** tient dans chaque passe. Construites fichier par fichier, 406 constructions donnent les octets du natif et 170 sont refusées par les deux, pour chaque option. Les binaires de `a-direct`, `d` et `e` sont celui du natif. À travers Vite, le `dist` de chaque option a les octets de celui du natif (3 fichiers, dont le module `hello-Da5OZCGy.wasm`).
- **B-2** tient : `perasc` se construit pour `wasm32-wasip1` sans changement.
- **B-3** tient : rien n’a été publié.
- **B-4** tient pour A, B et C, qui n’exécutent aucun script à l’installation. D exécute un `postinstall`, que pnpm 12 n’exécute pas sans l’accord du projet ; sans lui, `perasc --version` sort avec 1. Une archive modifiée sous son intégrité est refusée par pnpm (`ERR_PNPM_TARBALL_INTEGRITY`). E refuse une archive modifiée et un index modifié (« its signature does not hold »).

### Une construction de chaque fichier

219 constructions par série, la série de chaque option contre celle du natif dans le même tour, rapport tour par tour, médiane et intervalle à 95 %. Les rapports des passes 1, 2 et 3 :

| Option                    | Rapport au natif    | CPU d’une série | Pic de mémoire |
| ------------------------- | ------------------- | --------------- | -------------- |
| A/A (le natif de nouveau) | 0,972, 0,976, 1,003 | 956 à 972 ms    | 67 Mio         |
| a-direct                  | 0,963, 0,993, 0,994 | 924 à 961 ms    | 67 Mio         |
| e                         | 1,004, 1,005, 0,981 | 941 à 985 ms    | 67 Mio         |
| b1                        | 1,027, 1,025, 1,035 | 1,71 à 1,74 s   | 187 à 218 Mio  |
| d                         | 2,09, 2,19, 2,14    | 2,04 à 2,14 s   | 68 Mio         |
| a                         | 8,42, 8,58, 8,36    | 8,5 à 8,7 s     | 77 Mio         |
| c                         | 8,36, 8,36, 8,44    | 8,4 à 8,5 s     | 77 Mio         |
| b2                        | 23,4, 22,7, 23,2    | 37,3 à 37,5 s   | 155 à 158 Mio  |
| cw                        | 24,1, 23,3, 23,7    | 36,9 à 37,3 s   | 151 à 152 Mio  |

Le natif prend 4,34 à 4,36 ms par fichier. Ce qui coûte, c’est la façon de lancer le compilateur, pas le paquet qui le contient :

- Node lancé devant le binaire coûte environ 33 ms par fichier ;
- le `sh` de pnpm devant lui, environ 5 ms ;
- le WebAssembly compilé à chaque appel, environ 97 ms.

### Un projet à travers Vite

Le projet du modèle de `create-peras` a un fichier `.peras`. `vite-plugin-peras` est empaqueté comme il serait publié et déballé dans le `node_modules` du projet ; chaque option lui est donnée comme son `perasc`. Le premier build est un `vite build` dans un processus à lui, chronométré de son démarrage à sa sortie, après un d’échauffement. La reconstruction est la surveillance de Vite, puis cinq changements de `src/hello.peras`, chacun chronométré de l’écriture à la fin de son build. Les rapports des passes 1, 2 et 3 :

| Option   | Premier build       | Reconstruction      | Pic de mémoire, reconstruction |
| -------- | ------------------- | ------------------- | ------------------------------ |
| A/A      | 1,002, 1,003, 1,006 | 0,987, 0,989, 0,983 | 78 Mio                         |
| a-direct | 1,022, 0,980, 1,007 | 0,932, 0,993, 0,975 | 75 à 79 Mio                    |
| e        | 1,012, 0,996, 0,976 | 0,975, 0,998, 0,973 | 76 à 78 Mio                    |
| d        | 1,018, 1,039, 1,056 | 1,329, 1,310, 1,309 | 78 à 79 Mio                    |
| a        | 1,119, 1,120, 1,191 | 3,010, 3,021, 2,894 | 86 à 87 Mio                    |
| c        | 1,106, 1,137, 1,142 | 3,075, 2,914, 2,917 | 85 à 87 Mio                    |
| b1       | 1,178, 1,136, 1,181 | 0,959, 0,949, 0,942 | 115 à 116 Mio                  |
| b2       | 1,377, 1,391, 1,435 | 6,472, 6,377, 6,560 | 126 à 129 Mio                  |
| cw       | 1,384, 1,404, 1,429 | 6,851, 6,653, 6,741 | 129 à 130 Mio                  |

Le premier build du natif prend 212 à 219 ms et sa reconstruction 16,0 à 16,7 ms. Dans les unités qu’un utilisateur rencontre :

- **Premier build :** Vite en prend l’essentiel, et l’option la plus lente ajoute environ 85 ms.
- **Reconstruction :** 16 ms avec le binaire appelé directement ou B1, 21 ms à travers le `sh` de pnpm, 48 ms à travers la commande de Node, 105 à 113 ms à travers le WebAssembly lancé à chaque appel.
- **B1 :** il coûte environ 35 ms une fois, pour compiler le module, et environ 35 Mio de mémoire de plus dans le processus de Vite.

### Installé depuis un dossier vide

D’après la passe 1 ; les autres concordent à 30 ms près.

| Option |  Temps | Téléchargé | Sur le disque | Commandes                                                                         |
| ------ | -----: | ---------: | ------------: | --------------------------------------------------------------------------------- |
| a      | 400 ms |  2 136 Kio |     5 126 Kio | `pnpm add -D perasc`                                                              |
| b      | 406 ms |  1 167 Kio |     3 661 Kio | `pnpm add -D perasc-wasm`                                                         |
| c      | 429 ms |  3 303 Kio |     8 786 Kio | `pnpm add -D perasc`                                                              |
| d      | 657 ms |  5 121 Kio |     5 125 Kio | autoriser sa construction dans `pnpm-workspace.yaml`, `pnpm add -D perasc`        |
| e      | 125 ms |  2 111 Kio |     5 120 Kio | récupérer `install.mjs`, `node install.mjs`, mettre `~/.peras/bin` dans le `PATH` |

### Facilité

D’un dossier vide à une page qui exécute Peras, compté sur ce qui a été exécuté ci-dessus. Les étapes propres au projet sont les mêmes pour chaque option, trois commandes : `pnpm create peras app`, `pnpm install` et `pnpm dev`. Ce que chaque option ajoute avant elles :

| Voie      |                                                              Commandes en plus | Notions en plus                                                       | Erreurs rencontrées                                                                                                                        |
| --------- | -----------------------------------------------------------------------------: | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Référence | 4 : installer Rust, cloner, `cargo build --release -p perasc`, régler `PERASC` | la chaîne d’outils de Rust, une construction du compilateur, `PERASC` | aucune ici ; la construction a pris 111 s, ses dépendances déjà téléchargées (une passe, non démontré), l’installation de Rust non mesurée |
| A, B, C   |                                      0 une fois que le modèle dépend du paquet | aucune                                                                | aucune                                                                                                                                     |
| D         |                                                  1 : autoriser sa construction | les constructions autorisées de pnpm                                  | sans elle, `perasc` sort avec 1                                                                                                            |
| E         |                              3 : récupérer l’installeur, l’exécuter, le `PATH` | le `PATH`                                                             | aucune                                                                                                                                     |

B et le repli de C ne disent que l’avertissement de Node selon lequel WASI « is an experimental feature », et leur commande le masque. La documentation de Node 26.15.0 marque encore WASI comme expérimental (stabilité 1, lue le 2026-12-14) : B, et C là où elle se replie, reposent sur une interface que Node ne tient pas pour stable.

### Portée

| Système                                      | A            | B            | C            | D            | E            |
| -------------------------------------------- | ------------ | ------------ | ------------ | ------------ | ------------ |
| Linux x64                                    | mesurée      | mesurée      | mesurée      | mesurée      | mesurée      |
| macOS x64 et arm64, Windows x64, Linux arm64 | non atteinte | non atteinte | non atteinte | non atteinte | non atteinte |

La CI ne fait tourner que Linux x64 (`ubuntu-latest` dans chaque workflow). Aucun autre système n’est atteint depuis ce conteneur, et aucun n’est estimé. A, C, D et E atteignent un système une fois que la CI construit son binaire sur une machine de ce système. B atteint tout système où Node exécute WASI.

### Écarts au protocole

- **La mesure à travers Vite** a été écrite après les passes par fichier et commitée avant ses propres passes (`09b68a2`). Son premier build est un `vite build`. Sa reconstruction est la surveillance de Vite, cinq changements, leur médiane.
- **Trois constats ont été rencontrés en construisant cette mesure :**
  - F337 : les plugins ne pouvaient pas être publiés tels quels ;
  - F339 : la surveillance de Vite ne reconstruisait pas un `.peras` modifié ;
  - F340 : le lanceur de B écrivait sous son dossier courant un module demandé hors de ce dossier, et sortait avec 0.

  Les trois sont corrigés, chacun avec un test qui échouait avant. La correction de F340 a changé le lanceur de B après les passes par fichier, dont toutes les sorties étaient sous le dossier courant : B-1 y tenait, et les passes à travers Vite utilisent le lanceur corrigé.

- **B1 demande un plugin qui accepte une fonction :** le `perasc` de `vite-plugin-peras` peut désormais en être une.
- **À travers Vite, le `dist` n’est comparé qu’au premier tour.**
- **Node :** la machine exécute Node 24.22.3, sous les `engines` de l’espace de travail (26.13.0 ou plus).

## Le verdict (2026-12-14)

**A, par la règle enregistrée** : le binaire natif dans un paquet de son système, appelé par son chemin.

- **Les bornes :** A, B et C tiennent B-1 à B-4 et atteignent le système que la CI fait tourner. D échoue à B-4 par son script d’installation, comme prévu. E tient les bornes mais demande trois commandes et le `PATH` en plus, hors de npm.
- **La facilité :** A, B et C sont égales et les meilleures.
- **La vitesse :** A appelée par son chemin reste dans le bruit du natif, par fichier comme à travers Vite. C l’égale, car elle est A partout où un binaire convient. B1 est à 1,14 à 1,18 au premier build, et B2 est la plus lente.
- **L’égalité entre A et C :** les deux sont dans le bruit, donc l’installation la plus petite l’emporte : A, 5 126 Kio sur le disque contre 8 786 Kio pour C.

**Le choix du propriétaire, 2026-12-14 :** A, comme le dit la règle (« On garde A comme le dit la règle »). La fonction que `vite-plugin-peras` prenait comme `perasc` pour mesurer B1 est retirée le jour même, ses chiffres gardés ci-dessus et son code au commit `09b68a2` ; `scripts/bench-npm.mjs --vite` mesure depuis chaque option sauf B1.

**Les noms, choisis par le propriétaire le 2026-12-14 :** les paquets qu’un utilisateur tape restent courts et sans scope, `perasc`, `create-peras` (dont `pnpm create peras` a besoin), `vite-plugin-peras` (le préfixe que la documentation de Vite demande à un plugin) et `vitest-peras` ; les binaires natifs vont sous le scope `@peras`, comme esbuild, Biome et SWC publient les leurs : `@peras/perasc-linux-x64`, `@peras/perasc-linux-arm64`, `@peras/perasc-darwin-x64`, `@peras/perasc-darwin-arm64`, `@peras/perasc-win32-x64`, pour que personne d’autre que le propriétaire du scope ne publie un paquet que `perasc` installe de lui-même. `peras` est à réserver. Le 2026-12-14, le registre n’avait aucun de ces noms ; que l’organisation `peras` soit libre n’a pas pu être lu depuis ce conteneur (npmjs.com n’est pas atteint), et `@peras-lang` prend sa place si elle ne l’est pas. **Elle ne l’est pas** (2026-12-29, constaté par le propriétaire) : les binaires sont `@peras-lang/perasc-<système>`, un nom écrit dans le seul `npm/perasc/package.json`.

**La version, choisie par le propriétaire le 2026-12-14 :** la première publication est `0.5.0`, sous l’étiquette `latest`, la version de l’espace de travail (décision 0063). L’organisation `peras` sur npm est à créer par le propriétaire, avec la double authentification ; rien n’est publié avant qu’elle existe et que la CI en soit l’éditeur de confiance.

Ce que le verdict ne tranche pas, pour le propriétaire :

- **La portée :** la portée de A au-delà de Linux x64 est démontrée par la CI qui construit ses binaires, avant toute publication. D’ici là, A sur un autre système n’est pas démontrée.
- **C au lieu de A :** C atteindrait des systèmes que la CI ne fait pas tourner, par le WebAssembly, pour 3,6 Mio de plus à chaque installation et une interface que Node marque expérimentale. Le propriétaire a gardé A.
- **Les plugins appellent le binaire par son chemin, jamais la commande :** à travers la commande de Node, chaque reconstruction prend trois fois plus de temps.

À l’entrée :

- les plugins résolvent le binaire depuis le paquet `perasc`, et la fonction mesurée pour B1 s’en va, ses chiffres gardés ici ;
- le modèle dépend de `perasc` ;
- un workflow construit le binaire de chaque système sur sa machine et publie avec provenance ;
- les prototypes de B et de C restent dans `bench/npm` comme sources de la mesure.

**Entrée le 2026-12-14, rien de publié :**

- le paquet `perasc` est dans `npm/perasc`, hors de l’espace de travail, dont le registre n’a pas encore les dépendances optionnelles ; son `binary()` donne le chemin de `@peras-lang/perasc-<système>` ;
- `scripts/npm-stage.mjs` prépare le paquet du binaire d’un système ;
- `vite-plugin-peras` et `vitest-peras` prennent, quand aucune option n’en nomme un, `PERASC`, puis le binaire du paquet `perasc` du projet par son chemin, puis `perasc` dans le `PATH` (`packages/vite-plugin-peras/e2e/perasc-package.test.ts`) ;
- le modèle de `create-peras` dépend de `perasc` et ne nomme aucun compilateur ;
- `.github/workflows/release.yml`, lancé à la main, construit les cinq binaires sur des machines de leurs systèmes, exécute chacun sur le modèle, et ne publie que sur demande et quand la variable du dépôt `NPM_PUBLISH` vaut `true`, ce que le propriétaire règle une fois que l’organisation `peras` fait confiance au workflow.

Le binaire de Linux est construit contre la glibc 2.35 plutôt que musl, qui était plus lent (constat F341). Les plugins et `create-peras` restent `private` jusqu’au feu vert du propriétaire.

Non démontré au sens de G9 et G10 de la décision 0054 : aucune affirmation publique ne repose sur ces chiffres.

## Prêt pour la première version (2026-12-29)

La voie de décembre avait un trou : npm ne fait confiance à un workflow que pour un paquet qui existe déjà, et la première version de chacun ne pouvait donc pas en venir. npm en a ouvert une autre depuis : une CI met une version de côté, celle d’un paquet nouveau comprise, et l’approbation du propriétaire la publie, avec le second facteur. [Publier sur npm](../publishing.md) donne les étapes.

- **Le workflow ne publie jamais.** `.github/workflows/release.yml` construit les cinq binaires, empaquette les treize paquets une fois, installe et utilise ces archives mêmes sur les cinq systèmes, puis les met de côté. La première fois, il s’identifie avec un jeton qui ne peut que mettre de côté ; ensuite npm fait confiance au workflow et il n’y en a plus. Une pull request qui change un paquet le lance aussi, sur les cinq systèmes, sauf la dernière étape, que seule `main` atteint.
- **Chaque paquet est complet** : `scripts/npm-stage.mjs` écrit son manifeste public, son README et les licences, celles des crates et de la bibliothèque standard contenues dans le binaire comprises (`scripts/third-party.mjs`). Les manifestes du dépôt restent `private`, pour que rien n’en soit publié par erreur.
- **Les archives sont essayées comme un inconnu les rencontre**, `scripts/npm-trial.mjs` : un dossier vide hors du dépôt, npm puis pnpm, de `create peras` au serveur de développement et aux bibliothèques, et le code des README mêmes des paquets. Ses premières exécutions ont trouvé cinq défauts que les tests du dépôt ne rencontraient pas (F437 à F441), tous corrigés.
- **Ce que les paquets acceptent est mesuré** : Vite 6.4 à 8, Vitest 3.2.7 à 5, Node 22 et plus. Le binaire de Windows contient son environnement C ; les paquets de Linux disent à npm qu’il leur faut la glibc.
- **Le nom `peras` est gardé par un paquet utile**, car npm refuse un paquet vide : la page du langage, qui installe `perasc` et donne sa commande.
- **Les trois bibliothèques**, `dates-peras`, `framebuffer-peras` et `random-peras`, sont empaquetées et essayées avec le reste ; le propriétaire approuve chaque paquet ou le laisse.

La première version est celle de l’espace de travail, 0.7.0. Rien n’est encore sur npm : le compte, l’organisation et l’approbation reviennent au propriétaire.
