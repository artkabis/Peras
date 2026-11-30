# 0049 : Les vérifications hors des boucles chaudes

_Original anglais : [../../en/decisions/0049-checks-out-of-hot-loops.md](../../en/decisions/0049-checks-out-of-hot-loops.md)._

_Statut : protocole enregistré le 2026-11-30, avant tout prototype, comme le demande la règle du projet, après que le constat F229 a mesuré son plancher. Demandée par le propriétaire le 2026-11-30, après F229 : l’écart de P2 à Rust sur un fil tient à ses vérifications et à ses appels, les vérifications d’abord. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’est installé._

## Contexte

Ce que fait le compilateur aujourd’hui, lu avant d’écrire ceci (constat M020) :

- **`crates/perasc-ir/src/bounds.rs` retire les vérifications qu’une boucle comptée prouve.** Une boucle `for (let i = début; i < borne; i++)` dont le pas est `i = i + 1`, dont la borne ne change pas et dont le corps est _calme_ prouve `0 <= i < borne` ; une vérification de `i` face à la longueur d’un tampon disparaît quand cette longueur est au moins `borne`, connue ou gardée une fois avant la boucle, la boucle alors versionnée : la boucle sans vérifications quand la garde tient, la boucle telle qu’écrite sinon, pour qu’un programme s’arrête là où il s’arrêtait, après les mêmes effets.
- **Un corps calme n’appelle aucune fonction** (`quiet_expr` : `Call`, `CallIndirect`, `CallMany` ne sont pas calmes), puisqu’une fonction appelée pourrait changer une longueur par un paramètre `inout`. La boucle du pixel de P2 appelle `rgba` et `word` et garde chaque vérification (F229).
- **Seul l’indice de la boucle elle-même est lu comme borné** (`checks_of`) : une vérification de `(v & 255) * 3 + k` face à la longueur de la palette, ou de `y * width + x` face à celle de l’image, reste.
- **La décision 0031 prouve déjà quelles fonctions ne changent rien** (`pure_functions` dans `crates/perasc-ir/src/lower/parallel.rs`) : avec chaque fonction qu’elles appellent, elles ne créent, ne déplacent et ne libèrent aucun tampon, n’écrivent aucun élément, ne lisent ni n’écrivent aucune variable de module, et n’appellent aucune valeur de fonction.
- **Lire la longueur et l’adresse de chaque tampon dans des variables locales avant une boucle a été mesuré, et était plus lent** (la documentation du module : 23 ms contre 21 sur le noyau des particules) : V8 garde lui-même ces lectures hors de la boucle. Ce n’est pas une option ici.
- **Le plancher, F229, par Rust auquel les coûts de Peras sont ajoutés** : les vérifications coûtent à Rust 1,199 de son temps seules et 1,118 en plus des appels ; Peras sans ses vérifications et avec ses appels prendrait environ 0,89 de son temps sur P2, et environ 0,79 avec ses appels insérés aussi, celui de Rust.

## Les options

- **b0, rien.** La référence.
- **b1, des appels purs dans un corps calme** : un appel à une fonction dont `pure_functions` prouve qu’elle ne change rien, avec des arguments calmes, garde un corps calme.
- **b2, des indices bornés** : à côté de l’indice de la boucle, une vérification d’un indice de la forme `(e & m) * k + c`, avec `m`, `k` et `c` des constantes de zéro ou plus et aucun dépassement possible, est inutile quand le tampon a au moins `m * k + c + 1` éléments ; et de la forme `base + i`, avec `base` une variable locale que la boucle n’assigne pas, quand `base >= 0` et que le tampon a au moins `base + borne` éléments. Chacune gardée une fois avant la boucle, comme aujourd’hui.
- **b3, les deux**, mesurées à part et ensemble (constat M043).

## Les programmes

- **P2**, l’image pleine de la décision 0047 avec f3, `bench/frame/plasma-f3.peras`, et **A3** avec f3, `bench/frame/particles-f3.peras`, face à TypeScript.
- **Le jardin** (décision 0013) et **les noyaux sous Chromium** (`bench/browser`), où les vérifications sont déjà retirées : rien ne peut y être plus lent.
- **Chaque module du dépôt**, par `scripts/check-regression.mjs`.

## Ce qui est mesuré, enregistré maintenant

1. **L’exactitude** : le test différentiel (`crates/perasc-driver/tests/differential.rs`), son générateur étendu à des boucles comptées qui appellent de petites fonctions pures et indexent des tampons par un masque fois une constante et par une base invariante plus l’indice, certaines hors des bornes, passé avec `PERAS_DIFFERENTIAL_SEEDS=2000`, et échoué avec chaque option cassée exprès (constat M015) ; chaque résultat de P2, d’A3 et du jardin le même que celui de la référence ; un programme qui s’arrête s’arrête au même élément, après les mêmes effets.
2. **La vitesse** : chaque option face à b0 dans un seul processus, l’ordre alterné à chaque tour, 21 tours, avec un contrôle A/A, b0 face à lui-même (constat M042) ; P2, A3 et le jardin dans Node, les noyaux sous Chromium.
3. **La charge CPU** : le temps qu’un cœur est tenu occupé sur les images de P2, comme la décision 0012 le mesure.
4. **La mémoire et les octets** : la taille de chaque module, brute et compressée, sous chaque option, par `check-regression` ; la mémoire à son pic pour P2, A3 et le jardin.
5. **Le compilateur** : son temps (rapport médian au plus 1,05) et sa taille.
6. **La facilité** : aucune de ces options ne change ce qu’écrit un utilisateur ; dit, pas mesuré.

## Les critères, enregistrés maintenant

Une option est retenue quand : chaque résultat est le même, et chaque arrêt ; elle passe le test différentiel et y échoue quand elle est cassée ; P2 ou A3 prend au plus 0,95 du temps de b0, la médiane du contrôle A/A entre 0,95 et 1,05 ; le jardin et chaque noyau prennent au plus 1,05 du temps de b0 ; aucun module ne grossit, sauf ceux dont elle mesure le temps plus court, chacun nommé avec ses chiffres (constat M038) ; le compilateur n’est pas plus lent que 1,05. Parmi les options retenues, celle qui en fait le moins ; b3 plutôt que b1 ou b2 seulement si elle prend au plus 0,95 du temps de la meilleure sur P2.

## Ce que ceci ne peut pas montrer, dit maintenant

La garde d’une boucle versionnée coûte une branche avant elle et double son code ; un programme fait de nombreuses boucles courtes peut y perdre, ce que les modules du dépôt sont là pour trouver, pas pour prouver que cela ne peut arriver. Les appels restent : cette décision mesure les vérifications seules, et le 0,79 de F229 demande aussi les appels insérés, une décision à part. V8 compile le TypeScript de P2 plus vite que Rust ne le compile en WebAssembly (F228) : cette décision peut rapprocher Peras de Rust, pas le faire passer devant TypeScript sur un fil.

## Enregistrement

### Écarts au protocole, avant toute mesure (2026-11-30)

- **Une option ajoutée, b1l.** La lecture de l’IR optimisée de P2, une fois b1 construite, a montré sa boucle du pixel appelant `setPixel`, qui écrit un élément de l’image : pas une fonction qui ne change rien, donc b1 laisse la boucle telle quelle. Ce dont la passe a besoin est plus étroit que la pureté : qu’aucune longueur ne change. b1l laisse un appel garder un corps calme quand sa fonction, avec chaque fonction qu’elle appelle, n’agrandit, ne tronque, ne complète, ne libère et ne déplace aucun tampon, n’en crée aucun, n’écrit aucune variable de module et n’appelle aucune valeur de fonction, même si elle écrit un élément (`keep_lengths` dans `crates/perasc-ir/src/bounds.rs`). b3 est maintenant b1l et b2, et **b4**, b1 et b2, est mesurée à côté (constat M043). Les critères ne changent pas.
- **Les arrêts sont vérifiés par les tests de l’optimiseur, pas par le test différentiel.** L’oracle du test différentiel est l’interpréteur, qui échoue sur un programme qui s’arrête ; son générateur reçoit des boucles qui appellent de petites fonctions, l’une écrivant un élément, et indexent par un masque fois une constante et par une base invariante plus l’indice, avec des gardes qui échouent et des boucles exécutées telles qu’écrites, jamais au-delà d’une fin. Les arrêts au même élément après les mêmes écritures sont vérifiés par `bounded_indices_are_guarded_once_and_trap_the_same` et `a_call_that_keeps_lengths_keeps_a_body_quiet` dans `crates/perasc-ir/src/opt_tests.rs`, qui comparent chaque résultat et chaque arrêt du programme tel qu’écrit et optimisé, sous les options qui les construisent.

### Les prototypes (2026-11-30)

Derrière `PERAS_PROTO_BOUNDS` (`perasc_check::proto_bounds`), b0 par défaut : `quiet_calls` donne à la passe les fonctions qu’un corps calme peut appeler, aucune sous b0 et b2 ; `masked` trouve les variables locales `i32` dont chaque affectation est `e & m` ; `bounded_checks` donne, pour chaque vérification d’un indice qui n’est pas une variable locale, la garde qui la prouve, `len > largest` pour un indice fait d’une variable masquée fois et plus des constantes, `base >= 0 && bound >= 0 && bound <= len && base <= len - bound` pour une base plus l’indice, pour que rien ne déborde. Sur le `Plasma.draw` de P2, b1l versionne la boucle du pixel et b3 laisse sa copie rapide sans aucune vérification : sept vérifications avant, onze après, toutes dans les boucles telles qu’écrites.

Exactitude : toute la suite de `perasc-ir` et de `perasc-driver` passe sous b0, b3 et b4, et les tests de l’optimiseur sous les six ; le test différentiel passe sous b0 et b3 avec 300 graines. Mutations (constat M015) : la garde de b2 rendue `len >= largest` fait échouer `bounded_indices_are_guarded_once_and_trap_the_same`, le test différentiel passant, aucun programme généré n’atteignant une fin ; une troncature prise pour garder les longueurs passait chaque test, celui d’un appel qui retire un élément comptant les vérifications, qu’une boucle versionnée garde dans sa copie telle qu’écrite : le test compte maintenant aussi les boucles, et échoue (constat M027).

_À venir : les mesures, la proposition._
