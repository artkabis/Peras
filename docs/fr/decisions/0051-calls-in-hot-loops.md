# 0051 : Les appels dans les boucles chaudes

_Original anglais : [../../en/decisions/0051-calls-in-hot-loops.md](../../en/decisions/0051-calls-in-hot-loops.md)._

_Statut : protocole enregistré le 2026-11-30, avant tout prototype, comme le demande la règle du projet, son plancher déjà mesuré en retirant de Peras (constats M041, M046) ; prototypes construits le 2026-11-30, deux options ajoutées avant toute mesure. Demandée par le propriétaire le 2026-11-30 : les appels du constat F229, après que la décision 0049 a mesuré les vérifications. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’est installé._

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

### Écarts au protocole, avant toute mesure (2026-11-30)

- **« 40 nœuds » est maintenant défini, et deux options s’ajoutent, c1u et c2u.** Le protocole ne disait pas ce qu’est un nœud : c’est ce que compte [`crate::inline::size`](../../../crates/perasc-ir/src/inline.rs), chaque instruction et chaque expression pour un, le compte par lequel le compilateur borne déjà le déroulement de la récursion. Lu avec lui sur P2 avant toute mesure (constat M003) : `channel` fait 36 nœuds, `word` 14, `setPixel` avec `word` inséré 35, `byteAt` 22, et `rgba` avec ses quatre `channel` insérés 149. Sous c1, `rgba` n’est donc pas une feuille, et la boucle des pixels de P2 garde son appel à `rgba` et les quatre appels à `channel` qu’il fait : cinq de ses six appels restent, là où le protocole disait qu’une option qui garde un appel peut ne pas passer. Sous c2, `rgba` n’est pas une feuille non plus, mais ses propres appels à `channel` sont insérés dans son corps : un appel par pixel reste. **c1u** et **c2u** sont c1 et c2 sans la borne, chaque appel de la boucle de P2 inséré. Les critères ne changent pas ; la règle qui choisit entre les options gardées se lit : celle qui fait grandir le moins de code, c1 avant c2 et une borne avant aucune, sauf si une autre prend au plus 0,95 de son temps sur P2.
- **Un argument qui ne peut changer prend la place de son paramètre.** « Chaque argument évalué une fois, dans l’ordre, dans une variable locale à lui » : une constante, ou une variable locale qui n’est pas une cible de l’appel, prend la place d’un paramètre que la feuille n’affecte jamais, et un buffer prêté la place de son paramètre, puisque seul un paramètre peut être `borrowed` (la règle du vérificateur) ; évalués plus tard, ils donnent la même valeur et ne font rien. Tout autre argument va dans une variable locale à lui.
- **Un appel dans une expression n’est inséré que là où il est sûr de le calculer d’abord** : quand tout ce que l’instruction évalue avant lui est simple (aucun appel, aucune division, aucune lecture de la mémoire ni d’une variable du module) et que l’appel est toujours évalué, ni à droite de `&&` ou `||`, ni dans la condition d’une boucle. Sinon il reste un appel, comme sous l’option i1 de la décision 0036.
- **Les arrêts sont vérifiés par les tests de l’optimiseur, non par le test différentiel**, comme la décision 0049 l’a trouvé : son oracle, l’interpréteur, échoue sur un programme qui s’arrête. Son générateur gagne de petites fonctions qui peuvent s’arrêter (une division, un indice) avec des arguments qui ne les arrêtent pas ; chaque arrêt, par un indice et par une division, est vérifié par `leaves_inlined_keep_every_result_and_every_trap` dans `crates/perasc-ir/src/opt_tests.rs`, qui compare chaque résultat et chaque arrêt du programme tel qu’écrit et optimisé.
- **L’insertion passe la première dans `optimize`**, et les passes qui la suivent voient les copies : une boucle dont tous les appels sont partis peut être maintenant calme pour `bounds`, de la décision 0049, qui retire alors la vérification de l’indice de la boucle. C’est ce que le compilateur fait avec l’option, non un second changement : la décision 0049 a mesuré ce que ces vérifications coûtent à P2, 0,985 de son temps avec davantage d’entre elles retirées.

### Les prototypes (2026-11-30)

Derrière `PERAS_PROTO_INLINE` (`perasc_check::proto_inline`), c0 par défaut, dans [`crates/perasc-ir/src/leaves.rs`](../../../crates/perasc-ir/src/leaves.rs). Une feuille est une fonction dont les variables locales et les résultats sont des nombres ou des booléens, ses buffers des paramètres prêtés, dont le corps n’a ni boucle, ni libération, ni valeur de fonction, ni buffer fait, n’écrit un buffer prêté que par `buf.set` avec ses vérifications, et n’a plus d’appel une fois ses propres appels à des feuilles insérés ; une fonction qui s’appelle elle-même, ou qu’appelle une fonction qu’elle appelle, n’en est pas une. Une copie met chaque argument qui ne prend pas la place de son paramètre dans une variable locale à lui, dans l’ordre, remet à zéro une variable locale que la feuille peut lire avant de l’écrire (aucune dans le dépôt : l’abaissement affecte une variable là où elle est déclarée), et fait de chaque `return` les cibles de l’appel et, sauf pour la dernière instruction, un `leave` d’un bloc autour de la copie.

Sur `Plasma.draw` de P2, c1 insère `setPixel` et `word` et laisse l’appel à `rgba` ; c2 fait de même et insère les quatre `channel` dans `rgba` ; c1u et c2u laissent la boucle des pixels sans appel. Sur A3 (`particles-f3`), 16 appels dans le module sous c0, 10 sous c1, 7 sous c2, 9 sous c1u.

Exactitude :

- **Le test différentiel**, son générateur étendu (`duo`, qui rend tôt et divise ; `spread`, qui lit et écrit un buffer prêté et donne deux résultats ; `twin`, qui appelle `duo` et `inc` ; `flip`, une structure rendue ; `once`, qui les appelle hors de toute boucle ; et deux instructions qui les appellent dans des boucles, avec des arguments qui appellent `bumped`, dont l’ordre compte) : passé avec `PERAS_DIFFERENTIAL_SEEDS=2000` sous c0, c1, c2, c1u et c2u.
- **Mutations** (constat M015), chacune sous c1, c2 et c1u : chaque argument mis à la place de son paramètre échoue au test différentiel ; un `return` qui ne quitte pas la copie y échoue ; un appel calculé avant son instruction quand ce qui le précède n’est pas simple y échoue. Deux l’ont passé (constat M027) : la remise à zéro d’une variable lue avant d’être écrite, et une cible qui prend la place d’un paramètre. Aucun programme n’atteint l’une ou l’autre : l’abaissement affecte une variable là où elle est déclarée, et écrit les résultats d’un appel dans des temporaires avant de les copier dans les variables. Deux tests construisent maintenant une telle IR à la main à partir d’un programme compilé, et échouent sous chaque mutation : `a_leaf_copied_in_a_loop_reads_its_variables_as_zero_again`, qui retire la première affectation d’une feuille, et `a_leaf_whose_targets_are_its_arguments_reads_them_before_it_writes_them`, qui fond `t1, t2 = flip(a, b); a = t1; b = t2` en `a, b = flip(a, b)`.
- **La suite entière** passe sous c0 ; les suites de `perasc-ir` et de `perasc-driver` sous chaque option, sauf `values_that_could_change_stay_in_their_loop`, qui vérifie la forme de c0 : un appel à `g(n)`, qui donne `n`, reste dans sa boucle ; chaque option l’insère, comme elle le doit.

_À venir : les mesures, la proposition._
