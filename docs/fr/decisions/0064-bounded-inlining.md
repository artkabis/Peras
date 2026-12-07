# 0064 : Les petites fonctions inlinées, dans des bornes

_Original anglais : [../../en/decisions/0064-bounded-inlining.md](../../en/decisions/0064-bounded-inlining.md)._

_Statut : protocole enregistré le 2026-12-07, avant tout prototype et toute mesure, comme le demande la règle du projet. Il répond au constat F230, avec F222 à côté : la décision 0051 n’a gardé aucune option sur P2 et A3, mais a mesuré le jardin plus rapide sous ses options bornées dans ses deux séries, ce que ses critères ne jugeaient pas. Demandé par le propriétaire le 2026-12-07. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’aboutit._

## Contexte

Ce que l’on sait, lu avant d’écrire ceci (constats M020, M058) :

- **Deux décisions ont mesuré l’inlining et n’ont rien gardé.** L’i1 de la [décision 0036](0036-inlining-and-invariants.md) inlinait toute petite fonction dont le corps est un seul `return e` : le jardin à 1,046 et 1,053 de son temps, 19 modules plus gros. La [décision 0051](0051-calls-in-hot-loops.md) inlinait des _feuilles_, des fonctions en ligne droite, sans boucle, d’au plus 40 nœuds une fois leurs propres appels inlinés, sous c1 dans les boucles et sous c2 à chaque appel, et sans la borne sous c1u et c2u ; ses critères demandaient P2 ou A3 à 0,95, ce qu’aucune option n’a atteint, son plancher à 0,969 sur P2.
- **Le jardin a été plus rapide sous les options bornées, dans les deux séries** (décision 0051, Intel Xeon à 2,10 GHz, 21 tours) : c1 0,964 et 0,942, c2 0,941 et 0,925, chaque tour de la seconde série de c2 sous 0,98, le contrôle A/A à 1,015 et 1,005. Elles inlinent `unit`, `mix`, `clamp` et `byte` (7 à 25 nœuds) et laissent `hash` (46) et `noise`. Sans la borne, c1u et c2u copient `noise`, 310 nœuds une fois ses appels inlinés, dans `fbm` et `ridge`, et le jardin est plus lent, 1,041 à 1,063. Ces chiffres sont des étendues, pas des intervalles, et la grille de la décision 0054 n’existait pas encore : selon elle, ils sont « non démontrés » (décision 0054, C1 et C2).
- **L’étang appelle `byte` trois fois par pixel et `tri` à chaque pixel d’une rangée** (constat F222) : écrit à la main, chacun a donné 0,966 et 0,965 de l’image (le profil par retrait de la décision 0029).
- **Où en sont les deux programmes face à TypeScript** : le jardin prend environ 0,84 du temps de TypeScript dans Chromium ([résultats](../../../bench/garden/RESULTS.md), 769,4 ms contre 913,8) ; l’étang environ 1,03, le temps de TypeScript sur celui de Peras à 0,97 (0,88 à 1,15) ([résultats](../../../bench/lanterns/RESULTS.md)). L’étang est l’un des programmes où Peras n’est pas encore devant.
- **Chaque option de la décision 0051 a grossi 53 à 73 modules**, et le constat M038 demande qu’un module ne grossisse que là où son temps est mesuré plus court : la décision 0049 a perdu b3 sur quatorze modules qui grossissaient sans gain.
- **V8 dimensionne son propre inlining d’après le module** (`crates/perasc-ir/src/inline.rs`) : quand la moitié des corps de fonctions font moins de 50 octets, il permet cinq fois la taille d’une fonction, sinon deux. Inliner les petites fonctions retire des petits corps du module et peut changer ce que V8 fait du reste. Une cause possible de la perte de c1u sur le jardin, non démontrée (constat M001).
- **Le code des options de la décision 0051 est dans git** à `bd7dab1` (`crates/perasc-ir/src/leaves.rs`, `PERAS_PROTO_INLINE`), ses tests avec lui : les prototypes partent de lui, pas de rien.

## Ce qu’un utilisateur a sans elle (constat M053)

Un utilisateur qui veut le gain aujourd’hui copie la petite fonction dans la boucle à la main : le plancher ci-dessous. Cela coûte des lignes et une fonction écrite deux fois. L’unité que l’utilisateur rencontre est le temps d’une image, en millisecondes, donné à côté de chaque ratio.

## Les options

- **n0, rien.** La référence.
- **n1, les feuilles inlinées dans les boucles** : le c1 de la décision 0051, un appel dans une boucle à une feuille d’au plus 40 nœuds remplacé par son corps.
- **n2, les feuilles inlinées à chaque appel** : le c2 de la décision 0051, la même borne, dans une boucle ou non.
- **n3, les feuilles inlinées là où le module ne grossit pas** : une feuille d’au plus 40 nœuds est inlinée à chaque appel et retirée une fois qu’aucun appel ne reste, seulement quand le module qu’écrit le backend direct n’est pas plus gros, en octets bruts, que sans elle ; les feuilles essayées une à une, la plus petite d’abord, chacune gardée seulement si le module ne grossit pas. Par construction, elle peut respecter le constat M038 sur chaque module ; le coût est dans le temps du compilateur, mesuré.
- **Non construit, dit maintenant** : la borne elle-même comme paramètre libre. La décision 0051 a lu les tailles sur le jardin ; une borne entre 25 et 45 y retient les mêmes feuilles. Les tailles sur l’étang, P2 et A3 sont lues sous chaque option avant toute mesure (constat M003), et une borne qui y retiendrait autre chose est notée comme un écart, avant que le moindre temps soit pris. Laisser faire le moteur, c’est n0.

## Les programmes

- **Jugés** : le jardin (décision 0013, `bench/garden/garden.peras`, une image de 1024 × 1024) et l’étang (décision 0029, `bench/lanterns/pond.peras`, l’image 600 en 1024 × 768 avec 1 000 lanternes), chacun construit pour la production (`--allocator tlsf`, constat M029), avec son TypeScript à côté pour que chaque option se lise aussi comme un ratio à TypeScript.
- **Gardés, aucun ne doit ralentir** : P2 (`bench/frame/plasma-f3.peras`), A3 (`bench/frame/particles-f3.peras`), le registre (`bench/next/ledger.peras`) et les noyaux de `bench/browser` dans Chromium.
- **Le plancher** (constat M041), commité avant toute mesure : `bench/inline/garden-floor.peras` et `bench/inline/pond-floor.peras`, chacun le programme avec ses feuilles écrites à la main là où les options les copieraient, son résultat celui du programme, octet pour octet. Il est mesuré dans les tours mêmes des options (constat M048), jamais cité d’une autre session.
- **Chaque module du dépôt**, par `node scripts/check-regression.mjs <le commit d’avant> PERAS_PROTO_INLINE=<option>` (constat M039).

## Ce qui est mesuré, enregistré maintenant

La mesure est faite par un script commité, `scripts/bench-inline.mjs`, à un commit nommé ; il écrit `bench/inline/bounded/results.json`, avec le commit, la machine, les versions de Node, Chromium et Rust, les options et le temps brut de chaque tour, et `RESULTS.md` à côté (décision 0054, C1). Il utilise `scripts/stats.mjs` pour chaque intervalle.

1. **La justesse, avant que le moindre temps soit pris** : chaque version donne deux fois le résultat de n0 sur une même instance (le SHA-256 du jardin au zoom 1, les pixels de l’étang, les images de P2 et d’A3) ; le test différentiel passe avec `PERAS_DIFFERENTIAL_SEEDS=2000` sous chaque option, son générateur gardant l’extension de la décision 0051, et échoue avec chaque option cassée exprès (constat M015) ; chaque arrêt le même, par `leaves_inlined_keep_every_result_and_every_trap` et les tests que la décision 0051 a gardés, rétablis avec le prototype.
2. **Le bruit, d’abord** : trois séries A/A, n0 contre lui-même, au nombre de tours enregistré ci-dessous, avant qu’aucune option soit chronométrée ; d’elles, le plus petit effet détectable, la plus grande demi-largeur de leurs intervalles à 95 % (décision 0054, C2). S’il dépasse la moitié de la distance de 1 à un seuil, 0,025 pour 0,95, le nombre de tours est augmenté jusqu’à ce qu’il ne la dépasse plus, et le nombre utilisé est écrit ici avant que les options soient chronométrées.
3. **La vitesse** : dans Node, dans un seul processus, n0, n0 encore (A/A), n1, n2, n3 et le plancher, l’ordre alternant tour après tour, deux images de chauffe par version à chaque tour, rien d’autre ne tournant (décision 0054, G7) ; 21 tours pour commencer, augmentés selon l’étape 2. Le ratio à n0 pris tour par tour, sa médiane et son intervalle à 95 % par un bootstrap de 10 000 tirages. Le jardin de nouveau dans Chromium (la page de `scripts/bench-garden.mjs`), comme série d’un second moteur (G10), qui ne décide rien seule.
4. **La charge CPU** : le temps pendant lequel un cœur est occupé sur les images de chaque version, `process.cpuUsage` sur le temps écoulé, comme le mesure la décision 0012.
5. **La mémoire et les octets** : la taille de chaque module, brute et gzippée, sous chaque option, par `check-regression` ; la mémoire à la fin des images pour chaque programme chronométré.
6. **Le compilateur** : son temps par `check-regression` (ratio médian d’au plus 1,05) et sa taille, la passe dedans.
7. **La facilité** : aucune option ne change ce qu’écrit un utilisateur ; les lignes du plancher face à celles du programme disent ce qu’un utilisateur économise, comptées, non mesurées sur des utilisateurs.

## Les critères, enregistrés maintenant

Une option est gardée quand tout ceci tient :

- chaque résultat est le même, et chaque arrêt ; le test différentiel passe, et échoue quand l’option est cassée ;
- le jardin **ou** l’étang prend au plus 0,95 du temps de n0, tout l’intervalle à 95 % sous 0,95, l’intervalle du contrôle A/A contenant 1 ;
- P2, A3, le registre, les noyaux, et celui du jardin ou de l’étang qui n’est pas sous 0,95, prennent chacun au plus 1,05 du temps de n0, le haut de l’intervalle à au plus 1,05 ;
- aucun module n’est plus gros, sauf ceux dont le temps est mesuré plus court, chacun nommé avec son intervalle entièrement sous 1 (constat M038) : un module qui grossit et n’est pas chronométré fait échouer l’option ;
- la mémoire à au plus 1,10 fois celle de n0 ou une page de 64 Kio de plus (constat M037) ;
- le compilateur pas plus lent que 1,05.

Un intervalle à cheval sur un seuil donne « non démontré », jamais une réussite (constat M001). Des options gardées, celle qui fait grossir le moins de code : n3 avant n1, n1 avant n2, sauf si une autre prend au plus 0,95 de son temps sur le jardin ou l’étang, son intervalle dessous.

## Ce que ceci ne peut pas montrer, dit maintenant

- **La mesure porte sur une seule famille de moteurs** : Node et Chromium sont tous deux V8. Firefox et WebKit ne sont pas lancés ; un verdict ici ne dit rien d’eux (G10 n’est rempli que pour V8).
- **Le plancher borne le gain** : si l’intervalle du plancher n’atteint pas 0,95 sur le jardin ou l’étang, aucune option ne peut remplir le critère, et la décision note le plancher comme sa mesure avant de construire davantage (constat M041).
- **La croissance d’un module n’est pesée par son temps que là où un benchmark le chronomètre** : sous n1 et n2, un module qui grossit et qu’aucun script ne chronomètre fait échouer l’option par la règle ci-dessus ; n3 existe pour qu’une option puisse passer sans chronométrer chaque module.
- **Les heuristiques de V8 peuvent changer** avec ses versions : un gain mesuré sur Node 24 est démontré pour cette version, et la version du moteur est écrite dans les résultats.
- Cette décision mesure les appels seuls ; les invariants de F222, le `tri` de la rangée calculé à chaque pixel, sont laissés à la passe des invariants de boucle telle qu’elle est.
