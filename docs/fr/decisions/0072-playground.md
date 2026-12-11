# 0072 : Un bac à sable, le compilateur dans la page

_Version anglaise : [../../en/decisions/0072-playground.md](../../en/decisions/0072-playground.md)._

_Statut : protocole enregistré le 2026-12-11, avant tout prototype et toute mesure, comme la règle du projet le demande. C’est l’élément « un bac à sable dans cette documentation » de la phase 7 de la [feuille de route](../reference/roadmap.md), lancé par le propriétaire le 2026-12-11 (« Finissons la phase 7 »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’entre._

## Ce qui est demandé

La feuille de route : « un bac à sable dans cette documentation : le compilateur lui-même compilé en WebAssembly, qui tourne dans la page ». Un lecteur écrit du Peras dans une page du site, voit ses diagnostics tels que `perasc` les donne, et lance ce qu’il exporte, sans rien installer.

## Ce que Peras a aujourd’hui, lu avant d’écrire ceci (constats M019, M020)

- **Le compilateur n’est que du Rust** : `perasc-driver` et chaque crate qu’il utilise se construisent pour `wasm32-unknown-unknown` sans changement (essayé le 2026-12-11 : `cargo build --target wasm32-unknown-unknown -p perasc-driver`, aucune erreur). Le pilote lit des fichiers (`std::fs`) et peut appeler `cargo` (`std::process::Command`) pour la cible Rust ; la cible WebAssembly n’a besoin d’aucun des deux, son runtime écrit dans le compilateur à sa construction (`perasc-runtime/build.rs`).
- **La ligne de commande se construit aussi pour WASI** : `cargo build --target wasm32-wasip1 -p perasc` donne un module de 3 735 900 octets (essayé le 2026-12-11, brut, non gzippé, une construction).
- **`/playground/` est le jardin** (décision 0013), une démo construite par le compilateur, pas un lieu pour écrire du Peras ; il garde son adresse. La nouvelle page est une page de la documentation, `docs/*/try.md`, « Essayer Peras ».
- **Le site livre déjà de gros morceaux** : son plus gros script fait 1 498 941 octets bruts (`elk`, une mise en page des diagrammes de mermaid), chargé là où un diagramme est dessiné.

## Ce qu’un lecteur a sans lui (constat M053)

Cloner le dépôt, installer Rust, `cargo build --release -p perasc` (des minutes), puis `perasc build` dans un terminal. L’unité que rencontre le lecteur : le temps de l’ouverture de la page à un premier résultat, et le temps d’une frappe aux diagnostics affichés.

## Les options

- **w1, une crate à elle avec une petite ABI** : `crates/perasc-web`, une `cdylib` pour `wasm32-unknown-unknown` sur les fonctions de `perasc-driver` qui prennent un texte, ses fonctions exportées à la main (`alloc`, `compile`, le résultat lu dans la mémoire du module : les diagnostics tels que les donne `perasc --json`, les octets du module, son chargeur) ; pas de `wasm-bindgen`, aucune dépendance. Le script de la page, du TypeScript simple du site, l’appelle dans un worker.
- **w2, la ligne de commande telle quelle, sur WASI** : `perasc` construit pour `wasm32-wasip1`, lancé dans un worker par une couche WASI écrite à la main dans le script du site (ses arguments, un système de fichiers en mémoire pour la source et `--out`, la sortie standard et la sortie d’erreur). `perasc` est inchangé.
- **Non construites, dit maintenant** : un serveur qui compile (le site est statique, sur GitHub Pages) ; `wasm-bindgen` ou une bibliothèque WASI de npm (une dépendance et un outil ; l’ABI de w1 et la couche de w2 sont assez petites pour être écrites) ; la cible Rust dans la page (elle appelle `cargo`).

Les deux donnent la même page : un éditeur (un `textarea`, la coloration du site dessous), les diagnostics dessous tels que `perasc` les rend, un bouton qui lance chaque fonction exportée sans paramètre et montre ce que chacune rend, la taille du module ; quelques exemples d’où partir. Les modules owned seulement ; un module géré est dit venir ensuite.

## Bornes dures, avant tout autre critère

- **B1, modules identiques** : chaque module des benchmarks et des exemples construit par `perasc` le même, octet pour octet, avec l’option et sans (`check-regression`) ; w1 ajoute une crate et ne doit en changer aucun.
- **B2, le compilateur pas plus lent** : le rapport médian de `check-regression` à au plus 1,05.
- **B3, le site pas plus lourd là où le bac à sable n’est pas** : chaque autre page charge ce qu’elle chargeait ; le module du compilateur n’est récupéré que par la page du bac à sable.

## Ce qui est mesuré, enregistré maintenant

Un script commité, `scripts/bench-playground.mjs`, à un commit nommé, dans Chromium, qui écrit `bench/playground/RESULTS.md` et ses tours bruts :

1. **La justesse, avant tout temps** : pour chaque exemple `peras build` des pages du guide (ceux que compile `cargo test -p perasc-ir --test docs`) et chaque `.peras` de `examples/`, le module que donne le compilateur de la page égale les octets que donne `perasc build` en natif, et ses diagnostics égalent ceux de `perasc check --json` ; pour chaque exemple `peras error`, le même code signalé. Une fonction lancée dans la page rend ce que rend le module natif.
2. **La vitesse** : dans Chromium, dans une page, w1 et w2 alternées à chaque tour, 21 tours, deux compilations de chauffe chacune, un A/A à côté (w1 deux fois) : le temps d’une source donnée aux diagnostics et au module rendus, sur trois sources, le premier exemple du guide, `examples/fib/src/fib.peras` et le plus gros `.peras` de `examples/` ; et le temps de l’ouverture de la page au premier résultat, cache froid, une fois par tour.
3. **La charge CPU** : le temps occupé du worker pendant la compilation.
4. **La mémoire et les octets** : le module du compilateur brut et gzippé ; la mémoire de la page après 100 compilations de la plus grosse source contre après 1 (aucune croissance au-delà d’une page de 64 Kio, rien de gardé entre les compilations).
5. **La facilité** : les lignes de la colle de chaque option (Rust et TypeScript), les notions qu’elle demande (une ABI, les appels de WASI), et ce que chacune change dans `perasc`.

## Les critères, enregistrés maintenant

Une option est gardée quand B1 à B3 tiennent et :

- chaque exemple donne les octets et les diagnostics natifs, chaque fonction lancée le résultat natif ;
- une compilation du premier exemple du guide prend au plus 100 ms dans Chromium sur cette machine, la borne haute de son intervalle à 95 % comprise (une réponse lue comme immédiate) ; la borne est essayée deux fois sur le même code avant que les options soient chronométrées (constat M054), et écrite de nouveau ici si le bruit le demande ;
- le module du compilateur fait au plus 2 Mio gzippés (à peu près la taille des scripts que le site charge déjà pour un diagramme) ;
- la mémoire après 100 compilations au plus une page de 64 Kio au-dessus de la mémoire après 1.

Parmi les options gardées, celle qui change le moins `perasc` (w2, si elle tient, ne change rien), à moins que l’autre prenne au plus 0,80 de son temps sur chaque source ou 0,80 de ses octets gzippés, tout l’intervalle dessous.

## Ce que ceci ne peut pas montrer, dit maintenant

- **Un seul moteur** : Chromium ; Firefox et WebKit font tourner WebAssembly et des workers aussi, et ne sont pas chronométrés ici.
- **Une page statique** : rien n’en est enregistré ni partagé ; un lien qui porte la source est une étape ultérieure.
- **Les modules owned seulement** dans la page ; le mode géré, qui donne du JavaScript, vient ensuite.

## Registre

**2026-12-11, les prototypes construits, pas encore mesurés.** Les deux options tournent dans la page `docs/*/try.md` par le même worker et les mêmes fonctions (`website/src/try/`) : w1 est `crates/perasc-web`, w2 `perasc` pour `wasm32-wasip1` sous `website/src/try/wasi.ts`, qui écrit exactement les dix-huit appels WASI que `perasc` importe. Le site ne charge le script de la page que là où elle tient le bac à sable, et le compilateur que depuis elle.

Écarts au protocole, dits avant la mesure :

- **w2 change `perasc` aussi, et w1 de même.** Les deux refusaient toute variable de module avec une valeur, là où `perasc` natif la compile (constat F332) : l’interpréteur qui calcule une valeur initiale pendant la compilation lance un fil, que WebAssembly n’a pas. Sur WebAssembly il tourne désormais sur le fil courant ; les constructions natives sont inchangées. La règle « l’option qui change `perasc` le moins » se lit avec ce changement compté dans les deux.
- **La vérification d’exactitude a trouvé un bogue du guide** (constat F333) : son exemple des parts, étiqueté `peras build`, était refusé par `perasc build` avec l’allocateur de débogage par défaut. Corrigé dans la règle des parts ; le test de la documentation abaisse désormais avec vérification de débordement, comme `perasc build` par défaut, et échouait avant.
- **Les sources de l’exactitude** : les blocs `peras build` et `peras error` qui n’importent rien, dans les deux langues, les blocs identiques comptés une fois, et les `.peras` de `examples/*/src` ; les blocs `peras file` et `peras main`, qui importent, ne sont pas compilés dans la page.
- **La charge CPU** est le temps du worker sur la compilation, qui tourne sur son seul fil du début à la fin.
- **`wasm32-wasip1`** rejoint les cibles de `rust-toolchain.toml`, dont w2 a besoin.
