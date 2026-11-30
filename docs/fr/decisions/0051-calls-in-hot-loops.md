# 0051 : Les appels dans les boucles chaudes

_Original anglais : [../../en/decisions/0051-calls-in-hot-loops.md](../../en/decisions/0051-calls-in-hot-loops.md)._

_Statut : protocole enregistré le 2026-11-30, avant tout prototype, comme le demande la règle du projet, son plancher déjà mesuré en retirant de Peras (constats M041, M046). Demandée par le propriétaire le 2026-11-30 : les appels du constat F229, après que la décision 0049 a mesuré les vérifications. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’est installé._

## Contexte

Ce que fait le compilateur aujourd’hui, lu avant d’écrire ceci (constat M020) :

- **La boucle de pixels de P2 appelle six fonctions par pixel** (`bench/frame/plasma-f3.peras`, son IR à `5e820b7`) : `rgba`, qui appelle quatre fois `channel`, et `setPixel`, qui appelle `word`. Chacune est un seul `return` d’une expression : `channel` un bornage et un arrondi, `rgba` une structure de quatre canaux, `word` quatre décalages et ou, `setPixel` un élément écrit.
- **Aucune passe de l’optimiseur ne tourne sur la fonction qui tient la boucle** : `optimize` (`crates/perasc-ir/src/opt.rs`) saute chaque fonction qui utilise le tas ou appelle une fonction à plusieurs résultats, et `Plasma_draw` fait les deux ; `rgba` donne quatre résultats et `setPixel` écrit dans un buffer prêté.
- **L’option i1 de la décision 0036 intégrait les petites fonctions** dont le corps est un seul `return e` sans boucle, appel à elle-même ni valeur du tas, dans les fonctions où tourne l’optimiseur ; elle a agrandi 19 modules et ralenti le jardin de 5 %, et i0 a été gardée. Elle ne pouvait atteindre P2 : ses appelées donnent plusieurs résultats ou écrivent dans un buffer prêté, et son appelante est de celles que l’optimiseur saute.
- **Le plancher, en retirant de Peras** (constat F229) : P2 avec le pixel écrit à la main dans la boucle, sans appel, **0,927** de son temps, 21 tours de 120 images dans un seul processus, chaque version donnant les pixels de TypeScript.

## Les options

- **c0, rien.** La référence.
- **c1, les appels dans une boucle à de petites fonctions feuilles intégrés** : un appel dans une boucle, dans n’importe quelle fonction du module, celles du tas comprises, à une fonction du module dont le corps est du code en ligne droite (sans boucle, sans appel à elle-même), d’au plus 40 nœuds une fois ses propres appels de ce genre intégrés, qui ne crée ni ne libère aucun buffer, peut lire ou écrire les buffers qu’on lui prête, et donne un nombre quelconque de résultats, est remplacé par ce corps : chaque argument évalué une fois, dans l’ordre, dans une variable à lui ; chaque résultat dans les cibles de l’appel. Un appel hors de toute boucle reste.
- **c2, la même chose à chaque appel**, dans une boucle ou non : la portée d’i1 élargie aux résultats multiples et aux buffers prêtés.
- **Non construite, dit maintenant : laisser faire le moteur.** V8 peut intégrer lui-même des appels WebAssembly ; ce qu’il fait aujourd’hui est c0, qui est mesurée.

## Les programmes

- **P2**, l’image pleine de la décision 0047 avec f3, `bench/frame/plasma-f3.peras`, et **A3** avec f3, `bench/frame/particles-f3.peras`, face à TypeScript.
- **Le grand livre** de la décision 0046, `bench/next/ledger.peras`, 1,59 fois le temps de TypeScript.
- **Le jardin** (décision 0013), qu’i1 a ralenti, et **les noyaux sous Chromium** (`bench/browser`) : rien ne doit ralentir.
- **Chaque module du dépôt**, par `scripts/check-regression.mjs`.

## Ce qui est mesuré, enregistré maintenant

1. **Exactitude** : le test différentiel, son générateur étendu d’appels dans des boucles et hors d’elles à de petites fonctions qui donnent plusieurs résultats, lisent et écrivent un buffer prêté, s’appellent entre elles, et prennent des arguments à effets dont l’ordre compte, certains provoquant un arrêt ; passé avec `PERAS_DIFFERENTIAL_SEEDS=2000`, et échoué avec chaque option cassée exprès (constat M015) ; chaque résultat de P2, A3, du grand livre et du jardin le même que celui de c0.
2. **Vitesse** : chaque option face à c0 dans un seul processus, l’ordre alterné tour par tour, 21 tours, avec un contrôle A/A, c0 face à elle-même (constat M042) ; P2, A3, le grand livre et le jardin sous Node, les noyaux sous Chromium.
3. **Charge du processeur** : le temps pendant lequel un cœur est occupé sur les images de P2.
4. **Mémoire et octets** : la taille de chaque module, brute et compressée, sous chaque option, par `check-regression` ; la mémoire à son pic pour P2, A3 et le jardin.
5. **Le compilateur** : son temps (ratio médian d’au plus 1,05) et sa taille.
6. **Facilité** : aucune option ne change ce qu’écrit un utilisateur ; dit, non mesuré.

## Les critères, enregistrés maintenant

Une option est gardée quand : chaque résultat est le même, et chaque arrêt ; elle passe le test différentiel et l’échoue une fois cassée ; P2 ou A3 prend au plus 0,95 du temps de c0, la médiane du contrôle A/A entre 0,95 et 1,05 ; le grand livre, le jardin et chaque noyau prennent au plus 1,05 du temps de c0 ; aucun module n’est plus grand, sauf ceux dont elle mesure le temps plus rapide, chacun nommé avec ses chiffres (constat M038) ; le compilateur n’est pas plus lent que 1,05. Des options gardées, c1 plutôt que c2 sauf si c2 prend au plus 0,95 du temps de c1 sur P2, puisque c1 fait grandir moins de code.

## Ce que ceci ne peut pas montrer, dit maintenant

Le plancher, 0,927, laisse une marge de 0,023 sous le critère : une option qui intègre chaque appel de la boucle de P2 et atteint le plancher passe, une qui garde un appel peut ne pas passer. Un corps copié dans une boucle fait grandir la fonction que compile le moteur, ce qui peut changer ce que le moteur intègre ou comment il répartit les registres ; le jardin est là pour le trouver, comme il l’a trouvé sous i1, non pour prouver que cela ne peut arriver.

## Enregistrement

_À venir : les prototypes, les mesures, la proposition._
