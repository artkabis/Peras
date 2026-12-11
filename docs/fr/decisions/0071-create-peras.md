# 0071 : `create-peras`, un projet en une commande

_Version anglaise : [../../en/decisions/0071-create-peras.md](../../en/decisions/0071-create-peras.md)._

_Statut : protocole enregistré le 2026-12-11, avant tout prototype et toute mesure, comme la règle du projet le demande ; c1 et c2 construites et mesurées le même jour à `90629fa`, toutes deux passent chaque critère ; **c1 choisie par la règle enregistrée et entrée** le même jour, c2 retirée (dans git à `90629fa`). C’est l’élément `create-peras` de la phase 7 de la [feuille de route](../reference/roadmap.md), lancé par le propriétaire le 2026-12-11 (« Finissons la phase 7 »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’entre._

## Ce qui est demandé

La feuille de route : « `create-peras`, pour démarrer un projet en une commande ». Le critère de la spécification pour son étape d’intégration : « `pnpm create peras` produit un projet qui se construit, se teste et passe les audits » ([spécification](../spec.md)). La décision 0061 compte `create-peras` parmi les commandes que lancera l’extension d’éditeur.

## Ce que Peras a aujourd’hui, lu avant d’écrire ceci (constats M019, M020)

- **`packages/create-peras`** contient un `package.json` et rien d’autre : « Arrives with the integration milestone ».
- **Un projet à la main** est le chemin de [premiers pas](../guide/getting-started.md), ou une copie de `examples/fib` : un `package.json` avec `vite` et `vite-plugin-peras`, un `vite.config.ts` qui nomme `perasc`, un `tsconfig.json` avec `allowArbitraryExtensions`, un `index.html`, un `src/main.ts`, un fichier `.peras` ; pour les tests, `vitest`, `vitest-peras` et un `vitest.config.ts` ([tests](../guide/tests.md)). Sept fichiers avant une ligne de Peras.
- **Rien n’est publié sur npm** (les paquets sont `private` ; la décision 0062, `perasc` par npm, est enregistrée et non mesurée). Un utilisateur construit `perasc` depuis le dépôt et les paquets en viennent. `create-peras` ne peut pas changer cela ; il écrit un projet qui fonctionne avec `perasc` sur le `PATH` ou nommé par `PERASC`, et avec les paquets du dépôt jusqu’à leur publication, qui reste au propriétaire.

## Ce qu’un utilisateur a sans lui (constat M053)

`examples/fib` copié à la main et modifié : ses chemins vers le dépôt (`../../target/release/perasc`, `workspace:*`) réécrits, sa mise en place des tests ajoutée. L’unité que rencontre l’utilisateur : les fichiers écrits à la main et les commandes tapées avant que `vite build` et `vitest run` passent.

## Les options

- **c1, un dossier gabarit** : les fichiers du projet gardés comme fichiers dans `packages/create-peras/template/`, copiés par un script des seuls modules de Node, quelques noms remplacés (le nom du projet, où se trouvent `perasc` et les paquets). Le gabarit est formaté, linté et vérifié par les contrôles du dépôt comme tout autre fichier.
- **c2, les fichiers écrits par le script** : un seul `index.mjs` tenant le texte de chaque fichier dans une chaîne ; rien à copier, le paquet un seul fichier.
- **Non construites, dit maintenant** : un gabarit récupéré sur GitHub à chaque lancement, comme le fait `degit` (un appel réseau par projet, et une dépendance à GitHub que le dépôt n’a pas autrement) ; une invite posant des questions (un framework, TypeScript ou non) : un projet, celui que décrit le guide, jusqu’à ce qu’un utilisateur en demande un autre.

Les deux options écrivent le même projet :

- `package.json` (scripts `dev`, `build`, `test`, `check` ; `vite`, `vitest`, `typescript`, `vite-plugin-peras`, `vitest-peras`), `vite.config.ts`, `vitest.config.ts`, `tsconfig.json`, `index.html`, `src/main.ts`, `src/hello.peras` avec une fonction exportée et un bloc `test`, `pnpm-workspace.yaml` portant la règle du dépôt, rien d’installé qui ait été publié il y a moins de 24 heures (`minimumReleaseAge: 1440`), `.gitignore`, `README.md` disant comment le lancer. Les versions de `vite`, `vitest` et `typescript` sont celles du dépôt, exactes.
- Les paquets du dépôt par `--from <chemin du dépôt>`, écrits comme dépendances `link:`, jusqu’à leur publication ; `perasc` depuis `PERASC`, puis le `target/release/perasc` du dépôt quand `--from` est donné, puis le `PATH`.

## Ce qui est mesuré, enregistré maintenant

Un script commité, `scripts/bench-create.mjs`, à un commit nommé, qui écrit `packages/create-peras/RESULTS.md` et ses tours bruts :

1. **La justesse, le critère de la spécification, avant tout temps** : pour chaque option, un projet écrit dans `target/`, puis `pnpm install --prefer-offline` (les paquets pris dans le magasin que le dépôt a déjà rempli, le registre lu pour leurs seules métadonnées : `--offline` a été essayé le 2026-12-11 et échoue sans elles, `ERR_PNPM_NO_OFFLINE_META`), `pnpm run build` (`vite build`, le `.peras` compilé), `pnpm run test` (`vitest run`, le bloc `test` lancé et réussi), `tsc --noEmit`, et `pnpm audit` sans vulnérabilité ; la page construite est ouverte dans Chromium et montre le résultat de la fonction.
2. **La vitesse** : le temps de la commande aux fichiers écrits, les deux options alternées, 21 tours, un A/A à côté (la même option deux fois) ; et le temps du chemin entier, de la commande à `vite build` fini, une fois par option, rapporté, ne décidant rien (l’installation le domine).
3. **La charge CPU** : CPU sur temps réel de la commande.
4. **Les octets** : les fichiers du paquet, bruts et gzippés, ce que livrerait `pnpm pack` ; le projet écrit, ses fichiers et ses octets.
5. **La facilité** : pour l’utilisateur, les commandes tapées et les fichiers écrits à la main de rien à un build et un test qui passent, contre la référence ; pour le dépôt, les lignes de chaque option et si son gabarit est atteint par les contrôles du dépôt (formaté, linté, vérifié par les types).

## Les critères, enregistrés maintenant

Une option est gardée quand :

- le critère de la spécification tient : son projet se construit, son test passe, ses types se vérifient et son audit est propre, et sa page montre le résultat dans Chromium ;
- la commande prend au plus 1 s sur cette machine (l’attente d’un utilisateur ; les deux options sont attendues très en dessous, et la borne n’échoue que sur une erreur) ;
- le paquet fait au plus 64 Kio bruts ;
- un utilisateur tape au plus deux commandes avant que le build et le test passent, installation comprise, et n’écrit aucun fichier à la main.

Parmi les options gardées, celle dont le gabarit est atteint par les contrôles du dépôt (c1, s’il tient), puisqu’un gabarit non contrôlé casse sans être vu quand les paquets changent ; puis le paquet le plus petit. Une différence de temps dans le bruit de l’A/A ne décide rien.

## Ce que ceci ne peut pas montrer, dit maintenant

- **Rien n’est publié** : le projet est testé avec les paquets liés depuis le dépôt et `pnpm install --prefer-offline` ; ce qu’un utilisateur obtient de npm relève de la décision 0062 et du propriétaire.
- **Une machine, Linux** : les chemins Windows et `pnpm create` depuis npm ne sont pas lancés.
- **Le langage n’est pas touché** : aucune crate, aucun module de Peras ne change ; le contrôle de régression du compilateur n’a rien à comparer, et sa ligne est dite sans objet.

## Registre

### Les options, mesurées (2026-12-11)

`node scripts/bench-create.mjs` à `90629fa`, Intel Xeon à 2,10 GHz, 4 cœurs, Node 24.22.3, Chromium 158, 21 tours, rien d’autre ne tournant ([RESULTS.md](../../../packages/create-peras/RESULTS.md), chaque tour dans son JSON).

**Le critère de la spécification, avant tout temps** : le projet de chaque option, écrit avec `--from` ce dépôt, a passé `pnpm install --prefer-offline`, `pnpm test` (le bloc `test` de `src/hello.peras` lancé et réussi), `pnpm build`, `tsc --noEmit` et `pnpm audit` sans vulnérabilité, et sa page a montré `square(12) = 144` dans Chromium. Les deux écrivent les mêmes 10 fichiers, 3 523 octets (2 319 gzippés) ; l’installation a pris 816 et 818 ms, le chemin entier de la commande au build fini 2 307 et 2 274 ms, une fois chacune, ne décidant rien.

| Option        | Commande, ms (médiane) | / c1, médiane (95 %)  | CPU / temps réel | Paquet, octets bruts (gzip) | Fichiers | Lignes de son script |
| ------------- | ---------------------: | --------------------- | ---------------: | --------------------------- | -------: | -------------------: |
| c1            |                   0,51 | 1,000                 |             1,02 | 6 833 (3 840)               |       11 |                   75 |
| c2            |                   0,23 | 0,472 (0,426 à 0,524) |             1,02 | 6 975 (3 022)               |        1 |                  101 |
| c1 de nouveau |                   0,53 | 1,017 (0,927 à 1,292) |             1,02 |                             |          |                      |

**Face aux critères** : les deux projets remplissent le critère de la spécification ; la commande prend une demi-milliseconde, deux mille fois sous la borne de 1 s ; chaque paquet fait moins de 7 Ko, sous 64 Kio ; un utilisateur tape deux commandes, la commande et `pnpm install`, avant que le test et le build passent, et n’écrit aucun fichier à la main, là où la référence est `examples/fib` copié et sept fichiers changés à la main. **Les deux options passent.**

**La règle enregistrée choisit c1** : son gabarit est fait de fichiers que les contrôles du dépôt atteignent, formatés par Prettier avec tous les autres, son `.peras` lu par un éditeur comme du Peras ; les textes de c2 sont des chaînes dans un script, qu’aucun formateur ne lit. Aucun gabarit n’est linté ni vérifié par les types par le dépôt lui-même, ses imports n’étant pas installés à côté (le lint laisse `packages/create-peras/template/` au projet qu’il fait) ; `scripts/bench-create.mjs --check` vérifie les types et construit le projet que fait chacune, ce qui les atteint pareillement. c2 est plus rapide d’un quart de milliseconde, son intervalle hors de celui de l’A/A, dans une commande qui n’attend rien qu’un utilisateur voie, et son paquet est 2,1 % plus gros brut et 21 % plus petit gzippé ; la règle met les contrôles d’abord, et un temps dans l’attente d’un utilisateur ne décide rien.

**Ce que cela donne à un utilisateur** : `node packages/create-peras/index.mjs mon-app --from <le dépôt>`, puis `pnpm install`, et `pnpm test`, `pnpm build` et `pnpm dev` fonctionnent, là où sept fichiers étaient copiés et modifiés à la main. Le projet porte la règle du dépôt : aucune version de moins de 24 heures.

### c1 entre (2026-12-11)

c2 retirée ; `packages/create-peras/package.json` nomme `index.mjs` comme son `bin` et livre `index.mjs` et `template/`, toujours `private` : la publication est au propriétaire (décision 0062). L’élément de la feuille de route est fait, les [premiers pas](../guide/getting-started.md) du guide disent comment s’en servir, `agents/today.md` ce qu’il fait. `check-regression` est sans objet, comme enregistré : aucune crate ni aucun module de Peras ne change.
