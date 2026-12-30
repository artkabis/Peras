# 0053 : Peras parmi les langages qui compilent vers WebAssembly

_Original anglais : [../../en/decisions/0053-among-webassembly-languages.md](../../en/decisions/0053-among-webassembly-languages.md)._

_Statut : **ouverte** : le protocole seul, rien de lu ni de mesuré encore. Protocole enregistré le 2026-11-30, avant toute mesure et avant qu’aucune source soit lue ; écarts consignés le même jour, avant toute mesure : AssemblyScript trouvé dans le dépôt (constat M049), sa dépendance laissée au propriétaire, et les ponts calibrés par Rust. Demandée par le propriétaire le 2026-11-30 : où se situe Peras face à Rust avec wasm-bindgen, AssemblyScript, C++ avec Emscripten et MoonBit, les choix qu’une équipe pèse avant d’écrire un module pour le web. Le propriétaire a choisi d’abord la règle telle qu’elle est, puis les autres voies si elle ne décide pas : l’étape 1 ci-dessous, puis l’étape 2. Une étude, non un changement du compilateur._

## Contexte

- **La règle du projet** : aucune dépendance à un autre langage que Rust, pas même dans un banc ; un concurrent qui demande un paquet npm ou une bibliothèque C est cité d’après ses chiffres publiés, jamais installé (`CLAUDE.md`). Vérifiée pour chaque concurrent avant de le nommer (constat M004) : **Rust avec wasm-bindgen** est du Rust, et il est mesuré ; **AssemblyScript** est un paquet npm, **C++ avec Emscripten** une chaîne d’outils C et C++, **MoonBit** une chaîne d’outils à lui : chacun est cité.
- **Ce qu’a le dépôt** : des versions Rust construites avec wasm-bindgen `=0.2.130` du jardin (`bench/garden/rust`), de l’étang (`bench/lanterns/rust`) et des noyaux (`bench/browser/rust`), chacune sa propre crate hors de l’espace de travail ; Rust face à Peras sur P2 dans le constat F228, son source non gardé (constat M048). La commande `wasm-bindgen` n’est pas installée dans ce conteneur : `cargo install wasm-bindgen-cli --version 0.2.130`, depuis crates.io, ce que la règle permet.
- **Des chiffres publiés ne sont pas comparables tels quels** : un autre programme, une autre machine, une autre version. Un chiffre n’est utilisé qu’au travers d’un **pont** : un programme qu’une source publie avec le chiffre du concurrent et celui d’une référence sur le même programme et la même taille, une référence que cette étude mesure aussi (JavaScript dans V8, ou Rust). Peras écrit le même programme, est mesuré face à la même référence ici, et les deux ratios à la référence sont comparés. Un ratio d’une machine à l’autre porte encore leurs différences (constat M016) : le critère ci-dessous demande une marge pour cela.
- **Les sources nommées maintenant**, cherchées le 2026-11-30, pas encore lues (le réseau de cette session n’a pu les atteindre ; elles sont lues avant toute mesure, et l’enregistrement dit ce que chacune donne) :
  - **S1**, « Replacing a hot path in your app’s JavaScript with WebAssembly » de Chrome (developer.chrome.com, 2019) : une image tournée de 90 degrés dans Squoosh, écrite en C++ (Emscripten), Rust, AssemblyScript et JavaScript, chronométrée dans plusieurs navigateurs, et les octets de chaque module.
  - **S2**, l’annonce de MoonBit (moonbitlang.com, « first-announce ») : un `fib` récursif, MoonBit, Go et Rust, les octets de chaque module et son temps.
  - Une source trouvée plus tard est ajoutée à l’enregistrement avant que ses chiffres soient utilisés, avec pourquoi.

## Les programmes

- **B1, la rotation de S1**, écrite en Peras et en Rust d’après la description et le source de S1, à la taille de S1 ; son JavaScript de référence, celui de S1 s’il est publié, sinon écrit d’après lui.
- **B2, le `fib` de S2**, en Peras et en Rust à l’argument de S2 ; sa référence Rust.
- **Les programmes du projet face à Rust avec wasm-bindgen**, mesurés, sans pont : le jardin, l’étang, les noyaux de `bench/browser`, et P2 avec une version Rust écrite de nouveau et gardée (`bench/frame/rust`, constat M048).

Un pont dont la source ne donne pas son programme, sa taille et ses chiffres n’est pas utilisé, et l’enregistrement le dit. Chaque version Peras est construite pour la production (`--allocator tlsf`), chaque version Rust par le profil release de sa crate et `wasm-bindgen --target web` (constat M029).

## Ce qui est mesuré, enregistré maintenant

1. **Vitesse** : chaque programme sous Node et dans Chromium, toutes les versions dans un seul processus ou une seule page, 21 tours, l’ordre alterné tour par tour, le ratio à la référence tour par tour ; un contrôle A/A de chaque référence (constat M042).
2. **Octets livrés** : le WebAssembly et le JavaScript qui le charge, bruts et compressés, comme une page les télécharge.
3. **Mémoire** : la mémoire du module à la fin de ses tours, son pic.
4. **La chaîne d’outils** : le temps de compilation de chaque version, et ce qu’une équipe installe pour la construire : les commandes et leur taille sur le disque.
5. **Facilité** : les lignes de chaque version, lignes vides et commentaires à part ; les notions qu’elle demande au-delà de TypeScript (possession, durées de vie, attributs `wasm-bindgen`, pointeurs, `inout`, `parallel for`) ; les erreurs rencontrées en l’écrivant, avec leurs codes. Pour un concurrent cité, les lignes de son source publié, comptées de même, s’il y en a un.

## Les verdicts, enregistrés maintenant

Pour chaque concurrent et chaque question (vitesse, octets, mémoire, facilité), Peras est **devant**, **à égalité** ou **derrière**, ou le verdict est **indéterminé** :

- **Mesuré** (Rust) : le ratio médian de Peras sur les programmes, au plus 0,90 de celui du concurrent, est devant, au moins 1,10 derrière, entre les deux à égalité ; indéterminé quand un contrôle A/A sort de 0,95 à 1,05.
- **Au travers d’un pont** (AssemblyScript, Emscripten, MoonBit) : le ratio de Peras à la référence, mesuré ici, face au ratio publié du concurrent à la même référence ; au plus 0,80 est devant, au moins 1,25 derrière, entre les deux indéterminé : la marge plus large est ce que coûte une machine face à une autre, et un chiffre publié n’a pas de contrôle de son bruit. Indéterminé aussi quand aucun pont ne donne le chiffre.
- **La facilité** est rapportée, non classée : lignes et notions côte à côte.

**L’étape 1 décide** d’un concurrent sur une question quand son verdict n’est pas indéterminé.

## Étape 2, si l’étape 1 ne décide pas

Selon la parole du propriétaire du 2026-11-30, un concurrent laissé indéterminé sur la vitesse ou les octets est installé et mesuré comme Rust l’est, sous une exception à la règle limitée à cette étude :

- dans `bench/rivals/`, chaque concurrent dans son propre dossier hors de l’espace de travail et de l’espace pnpm, jamais une dépendance du compilateur, d’un paquet ou d’une vérification ;
- sa version épinglée ; un paquet npm au-delà de `minimumReleaseAge`, aucune exclusion ajoutée ;
- l’exception écrite dans `CLAUDE.md` le jour où elle sert, avec sa condition : elle prend fin quand l’enregistrement de cette décision se ferme, les dossiers des concurrents retirés, leurs chiffres gardés ;
- un amendement enregistré avant sa mesure : les versions, les options, les programmes écrits pour lui, et les hôtes que le réseau doit permettre pour le télécharger.

Les programmes de l’étape 2 sont ceux de l’étape 1 mesurés avec Rust : le concurrent a alors les mêmes programmes, mesurés de la même façon, et les verdicts sont ceux d’un concurrent mesuré.

## Ce que ceci ne peut pas montrer, dit maintenant

Les programmes sont peu nombreux et choisis par le projet, comme les versions Rust ; les experts d’un concurrent peuvent en écrire de meilleures, et chaque version est montrée en entier pour qu’on puisse la battre. Au travers d’un pont, un verdict repose sur un chiffre mesuré ailleurs, il y a des années pour S1, par l’équipe même du concurrent pour S2. La vitesse est celle de V8 sous Node et dans Chromium ; Firefox et Safari ne sont pas exécutés. La facilité est comptée sur des programmes écrits par ceux qui connaissent le mieux Peras. Et aucun chiffre ici ne dit si une équipe choisirait Peras : seulement ce qu’elle trouverait si elle comparait.

## Enregistrement

### Écarts au protocole, avant toute mesure (2026-11-30)

- **AssemblyScript est dans le dépôt, et a été mesuré avant que ce protocole soit écrit.** `package.json` a `assemblyscript` 0.28.20 comme dépendance de développement depuis le 2026-11-10 (commit `9873c79`), et `scripts/bench-browser.mjs` construit `bench/browser/assemblyscript/kernels.ts` à côté de Peras et de Rust : sur les huit noyaux, dans Chromium, AssemblyScript prend de 1,00 à 7,39 fois le temps de Peras, Rust de 0,98 à 1,70 ; AssemblyScript livre 6,1 Kio compressés, Peras 8,8, Rust 16,1 (`bench/browser/RESULTS.md`, un compilateur plus ancien). Le contexte ci-dessus dit qu’il ne peut qu’être cité : une mauvaise lecture du dépôt (constat M049). La règle du 2026-11-17 interdit la dépendance, qui lui est antérieure : **le propriétaire décide**. Gardé comme exception écrite, AssemblyScript est mesuré à l’étape 1 comme Rust l’est, en deux versions, tel qu’on l’écrit d’habitude (celle de `bench/browser`) et écrit pour la vitesse (accès `unchecked`, `StaticArray`), pour qu’un écart de 3 à 7 ne soit pas porté au crédit d’une version que ses utilisateurs ne livreraient pas. Retiré, il est cité au travers d’un pont, comme enregistré. Tant que le propriétaire n’a pas décidé, rien d’AssemblyScript n’est mesuré.
- **Un pont est calibré par Rust.** Une source ne sert de pont que si elle publie aussi Rust face à la même référence. Le ratio de Rust à la référence est mesuré ici sur le même programme ; l’erreur du pont est le facteur entre ce ratio et celui publié. Un pont dont le ratio de Rust ne se retrouve pas ici à un facteur 1,25 près n’est pas utilisé. Au travers d’un pont, Peras est devant ou derrière un concurrent seulement quand le facteur entre leurs ratios dépasse à la fois 1,25 et l’erreur du pont ; sinon indéterminé. Ceci remplace les seuils du pont ci-dessus.
- **La progression est mesurée, non prolongée.** Peras face à Rust, et face à AssemblyScript s’il reste, à des commits successifs du compilateur, par `scripts/bench-history.mjs` : une tendance est rapportée avec ses chiffres, jamais prolongée en une affirmation de ce que Peras battra.
- **Exécuter le `.wasm` publié d’un concurrent**, un module qu’un concurrent a compilé et publié, dans le même V8 que Peras, sans aucune chaîne d’outils installée : proposé au propriétaire, non décidé ; pas fait tant qu’il n’a pas décidé.

_À venir : les sources lues, les programmes, les séries, les verdicts._
