# 0062 : Distribuer `perasc` par npm

_Original anglais : [../../en/decisions/0062-perasc-through-npm.md](../../en/decisions/0062-perasc-through-npm.md)._

_Statut : protocole enregistré le 2026-12-02 ; le 2026-12-14, les cinq options construites en paquets locaux et un aperçu d’un tour mesuré ([`bench/npm`](../../../bench/npm)), les passes pas encore ; rien de publié. Demandée par le propriétaire le 2026-12-02 : le passage de npm à Peras est une friction pour l’adoption du langage._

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
