# 0058 : Un module importé dans un worker, et les messages qu’il reçoit pendant son chargement

_Original anglais : [../../en/decisions/0058-a-module-in-a-worker.md](../../en/decisions/0058-a-module-in-a-worker.md)._

_Statut : protocole enregistré le 2026-12-02, avant tout prototype et toute mesure, sous la grille de la décision 0054 ; demandée par le propriétaire le 2026-12-02 pour clore le constat F315. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’est installé._

## Contexte

Ce qui existe, lu avant d’écrire ceci (constat M020) :

- **Le constat F315** : un module Peras importé statiquement dans un worker de type module fait perdre au worker les messages qu’on lui envoie pendant le chargement du module. Reproduit le 2026-12-02 dans le Chromium de ce conteneur avec le plus petit module, `add(a, b)`, 59 octets de `.wasm` : un worker de deux lignes, `import { add } from "./add.js"` puis `addEventListener("message", …)`, ne répond jamais au `postMessage(41)` de la page ; le même worker important le module par `import()` attendu dans son écouteur répond 42.
- **Sa cause** : le chargeur qu’écrit `perasc build` termine son chargement par un `await` au niveau supérieur (`const { instance: $instance } = await $load();`, `crates/perasc-codegen-wasm/src/lib.rs`), qui retient chaque ligne après l’import dans le module qui l’importe, l’écouteur du worker compris ; Chromium livre le message avant qu’aucun écouteur n’existe et le jette, sans erreur d’un côté ni de l’autre.
- **`vite-plugin-peras`** garde les imports d’un chargeur, jusqu’à `// perasc:load`, et ses exports, à partir de `// perasc:exports`, et écrit son propre chargement entre les deux (`packages/vite-plugin-peras/src/index.ts`, `splitLoader`) : un changement du chargeur qui doit atteindre une page construite par Vite se fait hors de cette partie.
- **`check-regression`** compare chaque fichier qu’écrit une compilation, le chargeur `.js` compris : un changement de chaque chargeur rend chaque module plus grand.

## Les options

- **f0, le guide seul.** Le chargeur inchangé ; la section du guide sur les workers dit d’importer un module par `import()` attendu dans l’écouteur, comme le fait l’exemple de la décision 0052.
- **f1, un chargeur pour les workers, sur demande.** `perasc build --worker` écrit un chargeur qui, dans un worker, garde les messages arrivés pendant le chargement du module et les donne aux écouteurs du worker une fois ajoutés, dans leur ordre ; un import statique fonctionne alors. Toute autre compilation inchangée.
- **f2, chaque chargeur les garde dans un worker.** Le même code dans chaque chargeur, exécuté seulement là où le chargeur se trouve dans un worker (`WorkerGlobalScope`) ; un import statique fonctionne sans option.

Dans f1 et f2, les messages sont gardés dès avant le chargement du module, à la fin des imports du chargeur, et rendus après ses exports, pour qu’une page construite par `vite-plugin-peras` les garde aussi.

## Ce qui est mesuré, enregistré maintenant

1. **Les messages reçus** : une page crée un worker de type module et lui envoie 100 nombres d’un coup ; le worker répond à chacun par `add(n, 1)`. Pour chaque option, combien de réponses reviennent, et si elles sont dans l’ordre, à chaque tour ; f0 écrite avec l’import dans l’écouteur, f1 et f2 avec un import statique. De même avec le module construit par `vite-plugin-peras` pour f2.
2. **Le temps** : de la création du worker à sa 100ᵉ réponse, 21 tours, chacun dans une nouvelle page, l’ordre des options alterné, trois séries ; f0 chronométrée contre elle-même dans les mêmes tours (A/A) ; chaque option sur f0, tour par tour, la médiane et son intervalle à 95 %.
3. **Les octets** : ce que chaque option ajoute au chargeur du module mesuré et de chaque module des bancs et des exemples, par `check-regression`.
4. **La facilité** : les lignes du worker pour chaque option, et ce qu’un utilisateur doit savoir pour l’écrire.
5. **Le fil principal** : un module importé par une page, appelé au niveau supérieur du module qui l’importe, donne toujours sa réponse aussitôt (l’usage de la décision 0008, inchangé).

## Les critères, enregistrés maintenant

Une option est retenue quand : chacune des 100 réponses revient, dans l’ordre, à chaque tour ; son temps jusqu’à la 100ᵉ réponse est au plus 1,10 de celui de f0, ou dans le bruit A/A de f0, l’intervalle du bon côté ; le point 5 tient ; et, pour f1, `check-regression` trouve identique chaque module construit sans `--worker`. f2 rend chaque chargeur plus grand : sa croissance en octets est donnée, et **f2 n’est choisie que si le propriétaire accepte cette croissance** comme le prix du correctif, une croissance que la règle du projet n’autorise pas d’elle-même (aucun programme ne la choisit). Des options retenues, f2 si elle est acceptée, sinon f1 si elle est retenue, sinon f0.

## Ce que ceci ne peut pas montrer, dit maintenant

Un moteur, le Chromium de ce conteneur ; Firefox et Safari ne sont pas installés ici, et le G10 de la décision 0054 n’est pas tenu : s’ils jettent aussi de tels messages n’est pas mesuré. Un module, le plus petit ; un module plus grand met plus longtemps à charger et garde plus de messages, ce que le point 1 compte aussi.

## Enregistrement

- **2026-12-02, f1 et f2 construites, avant leur mesure.** Un seul morceau de code dans le chargeur, `WORKER_HOLD` et `WORKER_REPLAY` (`crates/perasc-codegen-wasm/src/lib.rs`) : là où le chargeur se trouve dans un worker (`WorkerGlobalScope`), un écouteur ajouté avant le chargement du module garde chaque message et l’arrête ; une fois le module chargé et le module qui l’importe exécuté avec ses écouteurs ajoutés (un `setTimeout` après le chargement), les messages gardés sont rendus dans leur ordre, l’écouteur retiré d’abord, ceux arrivés entre-temps gardés aussi, pour qu’aucun n’en dépasse un autre. La garde est à la fin des imports et le rendu juste après `// perasc:exports`, que `vite-plugin-peras` garde. f1 : `perasc build --worker`, accepté seulement sous `PERAS_PROTO_WORKER=f1` ; f2 : la même chose dans chaque chargeur sous `PERAS_PROTO_WORKER=f2`. Le chargeur du module mesuré passe de 931 à 1 402 octets, 471 ; tel que Vite écrit celui de f2, 1 101. Le script, `node scripts/bench-worker.mjs`, son module `bench/worker/add.peras` ; son `--check`, un tour, dans le job de la CI qui a Chromium. Cassé exprès, les messages gardés jamais rendus : f1, f2 et Vite n’ont aucune réponse, et la vérification échoue.
  - **f0 telle qu’écrite d’abord désordonnait les messages** : un `import()` fait dans l’écouteur à chaque message donne chaque réponse, mais dans un autre ordre (60, 70, 27, 47, … au premier tour essayé), la promesse de chaque appel se réglant à son heure ; l’exemple de la décision 0052 lance l’import une fois, en tête du worker, et attend cette seule promesse à chaque message, ce qui garde l’ordre. f0 est mesurée comme l’exemple l’écrit, comme enregistré ; un guide qui dit « importer dans l’écouteur » sans dire « une fois » mène à la première façon, ce qui compte contre la facilité de f0 (point 4).
  - **`check-regression` contre `adaadd2`** : sans l’option, les 321 modules identiques, le temps du compilateur à 0,999, le compilateur plus grand de 1 712 octets ; avec `PERAS_PROTO_WORKER=f2`, 289 modules plus grands de 471 octets chacun, 136 119 en tout, les 32 autres, tous managed, n’ayant pas de chargeur de `.wasm`, le temps du compilateur à 0,987.
- **2026-12-02, la mesure.** À `581c43b`, [bench/worker/RESULTS.md](../../../bench/worker/RESULTS.md), de 12:38 à 12:39 UTC, 21 tours, trois séries, chaque tour une nouvelle page dans Chromium. **Point 1** : chaque version reçoit les 100 réponses, dans l’ordre, à chacun de ses 63 tours : f0 telle que l’exemple l’écrit, f1, f2 et f2 telle que Vite l’écrit. **Point 2**, le temps jusqu’à la 100ᵉ réponse sur celui de f0 : f1 0,829 (0,770 à 0,880), f2 0,839 (0,786 à 0,882), Vite 0,843 (0,802 à 0,904), f0 contre elle-même 1,012 (0,960 à 1,075), demi-largeurs de 0,058 à 0,129 ; en millisecondes 15,7, 16,1 et 16,1 là où f0 prend 18,9 : un import statique répond plus tôt que f0, dont chaque message attend sa promesse. **Point 3** : comme plus haut, f1 rien pour une compilation qui ne le demande pas, f2 471 octets dans chacun de 289 chargeurs. **Point 4** : les lignes du worker, f0 5 avec une promesse lancée une fois (et le piège plus haut), f1, f2 et Vite 2, un import statique ; f1 demande à l’utilisateur de connaître `--worker`, f2 rien. **Point 5** : le fil principal reçoit 42 avec chaque chargeur.
- **Ce que donnent les critères enregistrés : f1 et f2 sont retenues toutes deux**, chaque réponse dans l’ordre à chaque tour, leur temps au plus 0,904 de celui de f0, le fil principal comme avant, et les modules par défaut de f1 identiques. Selon la règle enregistrée, f2 si le propriétaire accepte sa croissance, sinon f1.

_À venir : le choix du propriétaire._
