# 0073 : Les paquets

_English version: [../../en/decisions/0073-packages.md](../../en/decisions/0073-packages.md)._

_Statut : protocole enregistré le 2026-12-11, avant tout prototype et toute mesure, comme la règle du projet le demande ; prototypes p1, p2 et p3 construits et mesurés le 2026-12-11 ; **p1 entré le 2026-12-11**, choisi par la règle et par le propriétaire, p2 et p3 retirés ([le verdict](#le-verdict-2026-12-11)). C’est le dernier point de la phase 5 de la [feuille de route](../reference/roadmap.md), « Paquets : un manifeste, des versions, un registre », choisi par le propriétaire le 2026-12-11 comme prochain chantier. Selon la règle du propriétaire du 2026-11-17, l’option retenue doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’entre._

## Ce qui est demandé

La phase 5 de la feuille de route se termine par « Paquets : un manifeste, des versions, un registre ». Une fois ce point entré, la phase 5 est faite et la version passe à 0.5.0 ([décision 0063](0063-versions.md)). À quoi il sert : du code écrit en Peras par un projet, utilisé par un autre, sans en copier les fichiers.

## Ce que Peras a aujourd’hui, lu avant d’écrire ceci (constats M019, M020)

- **Un module possédé n’importe que depuis son propre dossier ou en dessous.** `import_path` dans `crates/perasc-driver/src/lib.rs` accepte `./x.peras` et `./lib/x.peras`, jamais `../`, un chemin absolu ou un nom nu comme `"geometry"`. Chaque fichier `.peras` qu’une construction atteint est compilé dans un seul module WebAssembly, avec une mémoire et un allocateur, les cycles refusés (`E0250`, [décision 0022](0022-owned-modules.md)).
- **Ce qui traverse les fichiers** : fonctions, structures et énumérations avec leurs méthodes, structures et énumérations génériques refaites dans le fichier qui importe ([décision 0059](0059-generics-and-methods-across-files.md), étapes a et b) ; pas encore une fonction générique (étape c, à venir), dont un paquet d’utilitaires génériques aurait besoin.
- **Un module géré** (`.apeiron`) se compile en JavaScript ; ses imports de paquets JavaScript sont ceux de Vite, résolus par les règles de Node. Ses imports de fichiers `.peras` suivent la même règle `./`.
- **Les outils suivent le graphe** : `perasc build --json` liste les fichiers dont un module est fait, `vite-plugin-peras` les surveille, et `perasc serve` répond à l’éditeur à travers eux ([décision 0042](0042-queries.md), [décision 0061](0061-an-open-editor-extension.md)).
- **`perasc` lui-même n’est pas encore sur npm** ([décision 0062](0062-perasc-through-npm.md), protocole enregistré, rien de mesuré) ; un projet issu de `create-peras` le trouve dans le `PATH` ([décision 0071](0071-create-peras.md)).
- **Les règles du dépôt sur les dépendances** : `minimumReleaseAge` de 24 heures, `pnpm audit` sans vulnérabilité, aucun script lancé à l’installation (la borne B-4 de la décision 0062). Un système de paquets pour Peras est jugé aussi contre elles.

## La référence (M053)

Ce que fait un utilisateur sans cela, **p0** : copier les fichiers `.peras` de la bibliothèque dans un dossier sous le fichier qui importe (`./vendor/geometry/…`), les mettre à jour à la main, et ne connaître leur version que par une note. C’est la seule voie aujourd’hui, puisque `../` est refusé. Chaque critère compare avec p0, dans les unités que l’utilisateur rencontre : commandes tapées, fichiers écrits, secondes avant la construction, octets.

## Ce que font les autres, d’après leur documentation telle que cette session la connaît (à vérifier sur leurs pages avant toute affirmation publique, M050)

- **npm (JavaScript)** : `package.json` nomme le paquet, sa version et ses dépendances par des plages semver ; un fichier de verrou fixe ce qui est installé ; le registre est npmjs.com. Un paquet dit quels fichiers il expose par `exports`. Les scripts d’installation s’exécutent par défaut dans npm et pas dans pnpm 10, qui demande avant de les lancer.
- **Cargo (Rust)** : `Cargo.toml` et `Cargo.lock` ; l’index de crates.io est un dépôt git, puis un index clairsemé en HTTP ; une crate est publiée comme sa source et compilée par chaque utilisateur. Deux versions majeures d’une même crate peuvent vivre dans une construction, et leurs types sont des types différents.
- **Modules Go** : le chemin d’import est l’URL du dépôt, les versions sont des étiquettes git, `go.sum` enregistre l’empreinte de chaque module, et une base publique d’empreintes les vérifie ; aucun registre central n’est nécessaire, un mandataire met en cache.
- **JSR (Deno, TypeScript)** : un registre de sources TypeScript, chaque paquet dans une portée (`@scope/name`), ses versions immuables, publiées avec leur provenance depuis la CI.
- **Zig** : `build.zig.zon` nomme chaque dépendance par une URL et l’empreinte de son contenu ; il n’y a pas de registre.

Ce qu’ils partagent, et que Peras prend à tous quelle que soit l’option : **un paquet est publié comme sa source** (Peras compile chaque fichier d’une construction dans un seul module, donc un paquet ne peut pas être livré déjà construit), **sa version est immuable une fois publiée**, et **ce qui est installé est fixé par une empreinte** dans un fichier de verrou.

## Ce que chaque option garde, fixé maintenant

1. **La syntaxe.** `import { Vec2, length } from "geometry";` pour le fichier d’entrée du paquet, `import { … } from "geometry/shapes.peras";` pour un autre de ses fichiers, comme un développeur TypeScript écrit un import nu. Les imports relatifs de la décision 0022 ne changent pas.
2. **Une construction, un module.** Les fichiers d’un paquet sont compilés dans le module de la construction qui importe, comme les fichiers du projet lui-même, vérifiés contre les signatures qu’ils exportent ; rien de nouveau ne traverse une frontière.
3. **Un paquet expose ce que son entrée exporte.** Un fichier d’un paquet qu’un autre paquet ne nomme pas n’est pas atteignable de l’extérieur.
4. **Aucun code ne s’exécute à l’installation**, rien n’est récupéré par le compilateur pendant une construction : résoudre est une étape à part, `build` lit ce qui est sur le disque.
5. **Paquets gérés** : un paquet peut aussi contenir des fichiers `.apeiron` ; un module géré les importe par le même import nu, résolu de la même façon. Les prototypes construisent d’abord des paquets possédés ; les gérés sont mesurés sur le même projet une fois le cas possédé en marche.

## Les options, chacune construite en prototype

- **p1, npm est le registre.** Un paquet Peras est un paquet npm : son `package.json` gagne un champ `"peras": "./src/index.peras"` (son entrée), ses fichiers sont listés dans `files`, ses versions sont celles de npm, son verrou celui du gestionnaire de paquets. `perasc` résout un import nu par les règles de Node, en remontant les `node_modules` depuis le fichier qui importe, en suivant les liens de pnpm. Installer, c’est `pnpm add geometry` ; les règles du dépôt (`minimumReleaseAge`, audit, provenance) s’appliquent telles quelles.
- **p2, un manifeste et un index propres à Peras.** Un `peras.toml` nomme le paquet et ses dépendances par des plages semver ; `perasc add` et `perasc resolve` écrivent `peras.lock` avec chaque version et empreinte, et récupèrent les sources dans un cache. L’index est un dépôt git d’un fichier par paquet (la première forme de Cargo), lu et vérifié par `perasc`, écrit en Rust ; les archives sont signées et vérifiées comme l’option E de la décision 0062 le décrit.
- **p3, pas de registre : un dépôt et une étiquette.** Comme Go et Zig : une dépendance est nommée par son dépôt et une étiquette de version dans `peras.toml`, l’empreinte de son contenu enregistrée dans `peras.lock` ; `perasc resolve` la récupère avec `git` dans un cache. Rien à héberger ; la confiance repose sur l’empreinte.

Deux questions reçoivent leur réponse des prototypes, pour chaque option, et ne sont pas tranchées maintenant :

- **Deux versions d’un même paquet dans une construction** (un projet a besoin de `geometry@2`, un de ses paquets de `geometry@1`) : soit les deux sont compilées, leurs types différents, comme le fait Cargo ; soit la construction est refusée avec le chemin vers chacune, ce que la sélection de version minimale de Go évite en en choisissant une. Le prototype construit le cas et la décision rapporte ce que donne chaque option.
- **Une fonction générique exportée par un paquet** : elle a besoin de l’étape (c) de la décision 0059. Le projet mesuré utilise des structures génériques (étape b, entrée) et aucune fonction générique ; si un prototype montre qu’un paquet ne peut pas être utile sans, l’étape (c) passe d’abord et la décision le dit.

## Non construites, et pourquoi

- **JSR comme registre** : il publie du JavaScript et du TypeScript et vérifie ce qu’on lui donne contre eux ; des sources `.peras` ne sont ni l’un ni l’autre. Dit ici pour que son absence soit un choix ; regardé à nouveau si JSR s’ouvre à d’autres langages.
- **Des paquets livrés déjà construits, un `.wasm` chacun** : chacun aurait sa propre mémoire et son allocateur, et chaque structure ou chaîne qui lui est passée serait copiée à travers une frontière, ce que la décision 0022 a refusé entre fichiers pour la même raison.

## Bornes strictes, vérifiées d’abord

Une option qui en manque une est écartée, quoi qu’elle apporte :

- **B-1, le même module.** Un projet construit avec ses paquets donne, octet pour octet, le module que le même projet donne avec les fichiers des paquets copiés dedans (p0). Un paquet change d’où viennent les fichiers, pas ce qui est compilé.
- **B-2, rien ne change pour un programme sans paquets.** `node scripts/check-regression.mjs` contre le commit d’avant : chaque module des bancs et des exemples identique, le compilateur pas plus lent (rapport médian au plus 1,05), sa taille rapportée et grandie seulement de ce que l’option apporte.
- **B-3, rien de publié pour mesurer.** Le registre de chaque option est local : des archives de `pnpm pack` installées depuis des fichiers pour p1, un index et des archives dans un dossier pour p2, des dépôts git nus sur le disque pour p3. Publier quoi que ce soit revient au propriétaire.
- **B-4, la sûreté de ce qui est installé.** Aucun script lancé à l’installation, rien de récupéré pendant une construction, chaque paquet fixé par une empreinte que son verrou enregistre et vérifiée à la lecture ; un paquet dont l’empreinte diffère est refusé avec les deux empreintes. Chaque vérification est écrite en Rust ou avec Node seul.
- **B-5, les règles du dépôt.** `pnpm audit` sans vulnérabilité ; aucune dépendance d’un autre langage que Rust ajoutée à `perasc` ; `minimumReleaseAge` gardé, jamais exclu.

## Critères, enregistrés avant toute mesure

Sur un projet, écrit une fois pour chaque option et pour p0 : une application de trois fichiers qui importe **trois paquets**, `geometry` (des structures avec méthodes et une structure générique), `palette` (des énumérations et des fonctions) et `scene`, qui dépend elle-même de `geometry`. Un quatrième paquet, `geometry@1`, est demandé par `scene` dans une seconde variante du projet, pour la question des deux versions.

1. **Vitesse.**
   - Le temps de `perasc build` sur le projet, chaque option contre p0, alternés dans un processus, 21 tours, trois séries, avec un A/A de p0 contre lui-même (constat M017) ; borne : au plus 1,05 de p0, là où seule la résolution d’un import nu diffère.
   - Le temps pour rendre le projet prêt depuis rien (résoudre, récupérer depuis le registre local, première construction), et après le changement de version d’un paquet ; rapporté en secondes à côté de la copie à la main de p0, chronométrée comme les commandes qu’un utilisateur tape.
2. **Charge CPU.** Le temps pendant lequel un cœur est occupé par la résolution et la construction, mesuré comme la décision 0012 le mesure, chaque option contre p0.
3. **Mémoire et octets.**
   - La mémoire résidente maximale de `perasc` pendant la construction, contre p0 ; borne : au plus 1,10 fois ou 1 Mio de plus.
   - Les octets du module : identiques à p0 (B-1).
   - Ce qui est installé sur le disque pour le projet, et ce dont `perasc` grandit pour l’option (les octets de son binaire).
4. **Facilité d’écriture et d’usage**, le même projet pour chaque option : les commandes tapées d’un dossier vide à un projet construit ; les fichiers écrits à la main ; les notions qu’un développeur TypeScript doit apprendre que npm ne lui a pas apprises ; les erreurs rencontrées, chacune avec son message, pour cinq fautes : un paquet non installé, un nom que le paquet n’exporte pas, un fichier d’un paquet qu’il n’expose pas, une empreinte qui diffère, et deux versions d’un même paquet.
5. **Les outils.** `perasc build --json` liste les fichiers d’un paquet, `vite-plugin-peras` reconstruit quand l’un change, et la définition d’un nom importé, dans l’éditeur, ouvre le fichier du paquet ; chacun vérifié par un script pour chaque option.

Le bruit : un A/A pour chaque rapport chronométré ; une borne dans l’intervalle de l’A/A ne décide rien, et la décision le dit (M042, M054). Les mesures remplissent les lignes G1 à G8 de la [décision 0054](0054-method-of-the-benchmarks.md), le script et ses tours bruts commités à côté des résultats (`scripts/bench-packages.mjs`, `bench/packages/`).

## Comment l’option est choisie, enregistré maintenant

Parmi les options qui tiennent chaque borne : celle qu’un développeur TypeScript utilise avec le moins de notions et de commandes nouvelles (critère 4), puis, si deux sont à égalité là, celle dont la vitesse et les octets sont les meilleurs, puis celle qui ajoute le moins à `perasc`. Si aucune option ne tient les bornes, rien n’entre et la décision dit pourquoi. Le propriétaire tranche entre les options que la règle laisse à égalité.

## Registre

### Ce qui a été construit (commit `fdbf7ae`)

- **Un seul endroit du compilateur.** `import_path` de `perasc-driver` donnait `None` pour tout nom qui ne commençait pas par `./` ; un nom nu va maintenant à `packages.rs`, qui le sépare en paquet et en fichier demandé (`"geometry"`, `"geometry/shapes.peras"`), trouve le paquet et rend le fichier qu’il expose. `build`, `check`, `build --json` et `perasc serve` passent tous par `import_path`, si bien que chacun suit un paquet sans une ligne à lui.
- **p1** : le paquet est trouvé comme Node en trouve un, dans le `node_modules` du dossier du fichier qui importe ou d’un dossier au-dessus, depuis le chemin réel du fichier, pour que les liens de pnpm mènent un paquet aux versions qu’il a demandées ; son `package.json` liste ce qu’il expose sous `"peras"`, une entrée ou une table de `"."` et `"./shapes.peras"` vers ses fichiers. Installer revient à pnpm.
- **p2 et p3** : `perasc add`, `perasc resolve` et, pour p2, `perasc publish` ; `peras.toml` (écrit par `perasc add`), `peras.lock`, chaque paquet sous `.peras/packages/nom@version/` ; p2 lisait un index d’une ligne JSON par version et des archives non compressées dans un dossier, p3 clonait une étiquette avec `git`. SHA-256, un lecteur et un écrivain d’archives et la part de TOML qu’un manifeste utilise ont été écrits en Rust, sans crate ajoutée : 1 033 lignes pour p2 et p3 ensemble (tests compris), là où p1 en compte 144.
- **Les erreurs.** Un paquet introuvable et un fichier qu’un paquet n’expose pas sont des `E0244`, avec ce qui l’installe.
- **Le projet** de `bench/packages/` : une application de trois fichiers qui importe `geometry` 2.0.0 (des structures avec méthodes, une structure générique, un second fichier `shapes.peras`), `palette` 1.0.0 (une énumération et des fonctions) et `scene` 2.0.0, qui importe `geometry` ; sa variante demande `scene` 1.0.0, qui importe `geometry` 1.0.0, à côté du `geometry` 2.0.0 du projet. Chaque registre est local (B-3) : un serveur du script pour npm, un dossier pour p2, des dépôts nus pour p3.

### Les bornes

- **B-1, le même module** : chaque option construit le projet, et sa variante, en les octets que p0 donne avec les fichiers copiés à la main, 1 407 et 1 514 octets.
- **B-2** : `check-regression` contre `eff0cad` : chacun des 406 modules identique (0 plus grand, 0 plus petit, 0 changé ; 170 refusés par les deux, tels qu’écrits), le temps du compilateur 1,002 fois son temps d’avant (médiane de 11 tours, 0,952 à 1,108), le compilateur 5 215 520 → 5 241 392 octets (+25 872, +0,5 %), le coût de la résolution de p1 et de ses messages, gardé ouvert en F336.
- **B-3** : rien de publié ; le registre npm servi par le script sur 127.0.0.1, les autres des dossiers.
- **B-4** : aucun script ne s’exécute à l’installation (aucun paquet du projet n’en a, et pnpm n’en lance aucun qu’on ne lui a pas permis) ; rien n’est récupéré par une construction. Un paquet dont les fichiers ont changé sous la même version est refusé : par pnpm, avec l’intégrité que garde son fichier de verrou (`ERR_PNPM_TARBALL_INTEGRITY`), par p2 et p3 avec l’empreinte que garde `peras.lock`, par p3 aussi quand l’étiquette est déplacée.
- **B-5** : `pnpm audit` propre ; aucune dépendance ajoutée à `perasc` (`serde_json` y était déjà) ; `minimumReleaseAge` gardé, le registre du script datant ses versions du 2026-12-01.

### La mesure (trois séries de 21 tours, `bench/packages/run-1` à `run-3`)

Intel Xeon à 2,10 GHz, 4 cœurs, Node 24.22.3, pnpm 12.16.1. Une construction du projet prend environ 8 ms, le démarrage du processus en majeure partie.

| Rapport à p0 (95 %) | Série 1               | Série 2               | Série 3               |
| ------------------- | --------------------- | --------------------- | --------------------- |
| p0 de nouveau (A/A) | 1,026 (0,924 à 1,075) | 0,994 (0,912 à 1,106) | 0,945 (0,889 à 1,001) |
| p1                  | 1,067 (0,997 à 1,118) | 1,014 (0,913 à 1,111) | 1,023 (0,944 à 1,095) |
| p2                  | 1,038 (0,998 à 1,116) | 1,087 (1,013 à 1,219) | 1,015 (0,924 à 1,139) |
| p3                  | 1,030 (0,938 à 1,119) | 0,994 (0,944 à 1,041) | 0,974 (0,868 à 1,069) |

- **Vitesse.** L’intervalle de l’A/A fait environ ±10 % : la borne de 1,05 tombe dedans et ne décide rien (M042, M054). Aucune option ne la dépasse dans les trois séries ; chacune la dépasse une fois au plus.
- **CPU**, depuis un cgroup où chaque construction tourne : le même tableau, chaque rapport entre 0,99 et 1,10, dans l’intervalle de l’A/A.
- **Mémoire**, la crête du cgroup : 1,76 à 1,96 Mio pour chaque version, p0 compris, loin sous 1,10 fois ou 1 Mio de plus.
- **Prêt**, la médiane des trois séries : depuis un dossier vide p1 prend environ 0,5 s (pnpm), p2 12 ms, p3 150 ms ; après le passage de `palette` de 1.0.0 à 1.1.0, 0,5 s, 10 ms et 60 ms. p2 lit son registre dans un dossier du même disque, sans réseau.
- **Sur le disque** : 11,7 Ko pour p1 (`node_modules` et le magasin de pnpm), 2,2 Ko pour p2 et p3, 1,9 Ko pour les copies de p0.
- **Facilité**, le même projet. p0 : copier cinq fichiers, modifier cinq imports, et déplacer le fichier de `scene` dans `vendor/` lui-même, puisqu’un fichier ne peut pas importer `../`. p1 : `pnpm add geometry palette scene`, la seule notion nouvelle pour un développeur TypeScript le champ `"peras"` du `package.json` d’un paquet. p2 : `perasc add geometry palette scene`, et `peras.toml`, `peras.lock`, `perasc add`, `perasc resolve` et un registre propre à Peras à apprendre. p3 : `perasc add` avec chaque dépôt et étiquette, les mêmes fichiers, et des étiquettes comme versions. Les erreurs se lisent de même dans les trois, sauf la commande qu’elles donnent.
- **Les outils.** `build --json` liste les fichiers des paquets, que `vite-plugin-peras` surveille ; `perasc serve` répond la définition de `Vec2` avec le fichier du paquet. Les deux de même dans les trois options.
- **Deux versions.** Dans chaque option, `geometry` 1.0.0 et 2.0.0 sont compilés côte à côte, comme deux types, comme le fait Cargo ; le module est celui de p0 avec les deux copiés.

### Écarts au protocole

1. Les archives de p2 ne sont pas signées : l’index garde l’empreinte SHA-256 de chaque archive, et le verrou celle de chaque paquet ; la signature (décision 0062, E) et un client HTTPS n’ont pas été construits, leurs coûts pas mesurés. Le registre de p2 est un dossier, ce qui favorise son temps pour être prêt.
2. p3 demande `git` sur la machine de l’utilisateur.
3. La crête de mémoire est le `memory.max_usage_in_bytes` du cgroup v1, qui compte le cache de pages que la construction lit, pas la seule mémoire résidente.
4. La reconstruction de Vite est vérifiée par les `inputs` de `build --json`, que le plugin surveille, pas en lançant Vite.
5. Les conseils des prototypes étaient en anglais dans les deux langues ; ceux de p1 sont maintenant dans les catalogues des deux.
6. Le projet part de `palette` 1.0.0 dans chaque option, tapé `palette@1.0.0`, pour que son module soit celui de p0 ; 1.1.0 sert au changement de version.

## Le verdict (2026-12-11)

Chaque option tient chaque borne, et la vitesse, le CPU et la mémoire ne les départagent pas : chacune est dans le bruit de p0 contre lui-même. Le premier critère de la règle décide : **p1** demande à un développeur TypeScript une notion nouvelle, le champ `"peras"`, et une commande qu’il connaît déjà, `pnpm add` ; p2 et p3 demandent chacun un manifeste, un verrou, deux commandes et un registre ou des étiquettes à eux. p1 garde aussi ce que le dépôt exige de chaque dépendance (`minimumReleaseAge`, `pnpm audit`, l’intégrité que pnpm vérifie) sans que Peras le réécrive. Le propriétaire a choisi p1 le 2026-12-11.

p2 et p3 sont retirés du compilateur : leur code est dans git à `fdbf7ae`, leurs chiffres ci-dessus et dans `bench/packages/run-1` à `run-3`. `scripts/bench-packages.mjs` garde p0 et p1, son `--check` les bornes. La phase 5 de la feuille de route est faite : la version passe à 0.5.0 ([décision 0063](0063-versions.md)).

Ce qui vient ensuite, hors de cette décision : un paquet qui exporte une fonction générique attend l’étape (c) de la [décision 0059](0059-generics-and-methods-across-files.md) ; un module managed (`.apeiron`) qui importe un paquet de Peras n’est pas encore résolu, Vite résolvant ses imports nus comme du JavaScript ; publier `perasc` lui-même sur npm est la [décision 0062](0062-perasc-through-npm.md).
