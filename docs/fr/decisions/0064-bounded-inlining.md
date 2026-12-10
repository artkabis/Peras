# 0064 : Les petites fonctions inlinées, dans des bornes

_Original anglais : [../../en/decisions/0064-bounded-inlining.md](../../en/decisions/0064-bounded-inlining.md)._

_Statut : protocole enregistré le 2026-12-07, avant tout prototype et toute mesure, comme le demande la règle du projet ; prototypes construits le 2026-12-07 ; les octets de chaque module et le temps du compilateur lus le 2026-12-10, avant tout chronométrage : n1 et n2 échouent sur les octets (65 et 81 modules plus grands, constat M038), n3 sur le temps du compilateur (1,252) ; le jardin et l’étang chronométrés le 2026-12-10 à `a62c941`, planchers compris : aucun plancher n’atteint 0,95 (le jardin 1,050, l’étang 0,984), si bien qu’aucune option ne peut non plus passer le critère de vitesse. Aucune choisie, n0 gardé, par le propriétaire le 2026-12-10 ; les prototypes retirés du compilateur le même jour, leur code dans git à `a62c941`. Il répond au constat F230, avec F222 à côté : la décision 0051 n’a gardé aucune option sur P2 et A3, mais a mesuré le jardin plus rapide sous ses options bornées dans ses deux séries, ce que ses critères ne jugeaient pas. Demandé par le propriétaire le 2026-12-07. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’aboutit._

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

## Registre

### Écarts au protocole, avant toute mesure (2026-12-07)

- **Les feuilles et leurs tailles, lues sous chaque option avant que le moindre temps soit pris** (constat M003), par `PERAS_PROTO_INLINE_TRACE` : pour le jardin, `unit` 7 nœuds, `mix` 8, `clamp` 14, `byte` 25 (`hash`, 46, n’est pas une feuille) ; pour l’étang, `unit` 7, `tri` 10, `byte` 22 ; pour P2, `word` 14, `byteAt` 22, `setPixel` 35, `channel` 36 ; pour A3 les mêmes et `Scene.random` 17 ; le registre n’en a aucune. Toute borne de 25 à 45 retient les mêmes feuilles sur le jardin et l’étang ; sur P2 et A3, une borne sous 36 laisserait `channel` et `setPixel`. La borne reste 40, comme enregistré.
- **n3 ne garde aucune feuille sur le jardin ni sur l’étang.** Chaque feuille essayée seule grossit le module une fois inlinée à chaque appel : les 6 166 octets du jardin deviennent 6 302 (`mix`) à 6 417 (`byte`), les 14 652 de l’étang deviennent 14 878 (`byte`) à 15 253 (`tri`). Sous n3, leurs modules sont ceux de n0, leur ratio 1,000 selon le constat M037, et n3 ne peut pas remplir le critère de vitesse ; il est tout de même construit et chronométré avec les autres, et ses octets lus sur chaque module. Sur P2 et A3, il garde `byteAt`, qu’aucune boucle n’appelle et dont le retrait laisse le module à la même taille.
- **« Retirée » est un bouchon** : une feuille que plus rien ne nomme garde son indice, pour qu’aucune autre fonction ne soit renumérotée, et son corps devient un seul `return` de zéros, quelques octets ; n3 pèse ces octets avec le reste.
- **Le registre n’a aucune feuille** : son module est le même sous chaque option, son ratio 1,000 (constat M037) ; il est chronométré quand même, comme enregistré.
- **Les planchers sont écrits**, [`bench/inline/garden-floor.peras`](../../../bench/inline/garden-floor.peras) et [`bench/inline/pond-floor.peras`](../../../bench/inline/pond-floor.peras), produits à partir des programmes en remplaçant chaque appel par le corps de la feuille à chaque appel, comme le fait n2, chaque argument de `tri` dans une variable locale à lui ; `node scripts/bench-inline.mjs --check` trouve que chaque version, planchers et TypeScript compris, donne deux fois le résultat de n0.

### Les prototypes (2026-12-07)

Derrière `PERAS_PROTO_INLINE` (`perasc_check::proto_inline`), n0 par défaut, dans `crates/perasc-ir/src/leaves.rs`, la passe de la décision 0051 reprise de git à `bd7dab1` : n1 est son c1, n2 son c2, et c1u et c2u sont partis. n3 est `inline_leaves_sized`, que le driver appelle avant `optimize` avec la taille du module qu’écrit le backend direct (`crates/perasc-driver/src/lib.rs`) ; `optimize` seul ne fait rien sous n3, si bien que le backend Rust et les tests qui appellent `optimize` y voient n0. `PERAS_PROTO_INLINE_TRACE` affiche les feuilles, leurs tailles et chaque essai de n3, pour les lire avant toute mesure.

Justesse : les suites de `perasc-ir` et `perasc-driver` passent sous n0, n1, n2 et n3 ; les trois tests que la décision 0051 avait emportés avec ses options sont revenus (`leaves_inlined_keep_every_result_and_every_trap`, `a_leaf_copied_in_a_loop_reads_its_variables_as_zero_again`, `a_leaf_whose_targets_are_its_arguments_reads_them_before_it_writes_them`), et un est nouveau, `leaves_kept_by_size_keep_every_result_and_every_trap`, qui lance n3 avec une taille qui ne grandit jamais, chaque feuille gardée et remplacée par un bouchon, et avec une taille qui grandit à chaque essai, rien de gardé, chaque résultat et chaque arrêt ceux du programme. `values_that_could_change_stay_in_their_loop` vérifie la forme de n0 et laisse maintenant n1 et n2 inliner `g`, comme la décision 0051 l’a trouvé juste. Le test différentiel lance n3 avec une taille qui ne grandit jamais, le plus qu’elle puisse faire, avant `optimize` ; il passe avec `PERAS_DIFFERENTIAL_SEEDS=2000` sous n1, n2 et n3.

Mutations (constat M015), chacune attrapée : chaque argument mis à la place de son paramètre, sous n2, fait échouer le test différentiel et deux des tests de l’optimiseur ; une feuille remplacée par un bouchon alors qu’un appel la nomme encore, sous n3, fait échouer le test différentiel ; une feuille gardée bien que le module grossisse, sous n3, fait échouer `leaves_kept_by_size_keep_every_result_and_every_trap`, que le test différentiel ne peut pas voir, puisqu’il ne lit aucune taille.

La mesure est faite par `scripts/bench-inline.mjs` (dans git à `a62c941`), commité avant que le moindre temps soit pris ; son `--check` tourne dans la CI.

### Les octets et le compilateur, lus avant tout chronométrage (2026-12-10)

`node scripts/check-regression.mjs 1deb65a PERAS_PROTO_INLINE=<option>`, à `1deb65a`, sur les 351 modules du dépôt (161 refusés exprès par les deux compilateurs), le temps du compilateur sur 11 manches, rien d’autre en cours :

| Option | Modules plus grands | Plus petits | Changés, même taille | Temps du compilateur, médiane (plage) | Taille du compilateur |
| ------ | ------------------: | ----------: | -------------------: | ------------------------------------- | --------------------- |
| n1     |                  65 |           0 |                    0 | 1,014 (0,931 à 1,127)                 | +0                    |
| n2     |                  81 |           0 |                    0 | 1,041 (0,935 à 1,132)                 | +0                    |
| n3     |                   0 |           7 |                    5 | 1,252 (1,225 à 1,307)                 | +0                    |

- **n1 et n2 échouent au critère des octets**, quelle que soit leur vitesse : parmi les modules qui grandissent, les noyaux, `bench/chars`, `bench/options`, `bench/tests` et `bench/parallel`, qu’aucun programme de cette décision ne chronomètre, si bien qu’ils ne peuvent pas chacun être « mesurés plus rapides » (constat M038). La taille du compilateur est la même, le prototype y étant déjà derrière sa variable.
- **n3 échoue au temps du compilateur** : 1,252 de n0, chaque manche au-dessus de 1,05, puisqu’il construit le module une fois par feuille pour le peser. Ses sept modules plus petits sont de `bench/frame` (canvas, méthodes du framebuffer, lignes et plancher du plasma, 62 à 120 octets de moins chacun, `byteAt` retiré) ; les cinq qui changent à taille égale sont les `f2` et `f3` de P2 et A3 et `plasma-methods`, un bouchon à la place d’un corps. Sur le jardin et l’étang, il ne garde aucune feuille, comme lu le 2026-12-07.
- **Aucune option ne peut donc être gardée selon les critères enregistrés**, avant tout chronométrage. La mesure de vitesse dirait encore ce qu’une intégration bornée pourrait gagner, par les planchers, et si une option d’une autre forme vaut d’être enregistrée : n1 ou n2 limitée aux modules chronométrés plus rapides n’en est pas une, puisque la règle demande qu’un module ne grandisse que là où son temps est mesuré plus rapide, et que le compilateur ne peut pas savoir lesquels.

### Le jardin et l’étang, chronométrés (2026-12-10)

`node scripts/bench-inline.mjs --aa --only garden,pond`, puis `node scripts/bench-inline.mjs --only garden,pond`, à `a62c941`, Intel Xeon à 2,30 GHz, 4 cœurs, Node 24.22.3, 21 manches, rien d’autre en cours ([AA.md](../../../bench/inline/bounded/AA.md), [RESULTS.md](../../../bench/inline/bounded/RESULTS.md), chaque manche dans leur JSON). P2, A3, le grand livre et les noyaux n’ont pas été chronométrés : une fois les planchers en échec, ils ne pouvaient changer aucun verdict (constat M041), un écart au protocole dit ici.

**Le bruit d’abord** : le plus petit effet détectable à 21 manches est de 0,0131 sur le jardin et de 0,0115 sur l’étang, la plus grande demi-largeur de trois séries A/A, sous les 0,025 que le protocole permet ; les manches restent 21.

| Version    | Jardin, / n0 (95 %)   | Jardin, ms | Étang, / n0 (95 %)    | Étang, ms | Octets, jardin / étang |
| ---------- | --------------------- | ---------: | --------------------- | --------: | ---------------------- |
| n0         | 1,000                 |      900,4 | 1,000                 |     47,05 | 6 166 / 14 652         |
| n0 again   | 0,998 (0,991 à 1,004) |      898,4 | 0,986 (0,975 à 1,015) |     46,16 | les mêmes              |
| n1         | 0,993 (0,983 à 0,998) |      895,4 | 0,958 (0,932 à 0,983) |     44,72 | 6 595 / 16 002         |
| n2         | 1,009 (1,002 à 1,012) |      907,5 | 0,936 (0,928 à 0,976) |     44,32 | 6 997 / 16 002         |
| n3         | 1,002 (0,990 à 1,013) |      897,5 | 0,992 (0,945 à 1,006) |     45,19 | ceux de n0             |
| plancher   | 1,050 (1,028 à 1,054) |      940,9 | 0,984 (0,954 à 0,998) |     46,35 | 6 526 / 15 503         |
| TypeScript | 1,091 (1,086 à 1,108) |      986,1 | 1,137 (1,106 à 1,180) |     53,37 | –                      |

Chaque version a donné deux fois le résultat de n0 avant tout chronométrage ; la mémoire est celle de n0 pour chaque version (4 160 Kio et 46 144 Kio) ; le temps processeur sur le temps réel, de 0,99 à 1,03.

### Verdict, selon les critères enregistrés

- **Les planchers bornent le gain, et aucun n’atteint 0,95** : les feuilles écrites à la main rendent le jardin plus lent, 1,050, et l’étang 0,984, son intervalle ne descendant qu’à 0,954. Selon le constat M041, aucune option ne peut passer le critère de vitesse.
- **n2 sur l’étang**, 0,936, est la seule médiane sous 0,95, et son intervalle atteint 0,976 : non montré (constat M001). Elle est plus rapide que son propre plancher, qui copie les mêmes feuilles ; les deux diffèrent par ce que V8 fait ensuite du module, ce que ces chiffres n’expliquent pas.
- **Le gain du jardin de la décision 0051 n’est pas retrouvé** : c1 de 0,942 à 0,964 et c2 de 0,925 à 0,941 là-bas, sur un autre Xeon à 2,10 GHz et un Node plus ancien, quand n1 est ici à 0,993 et n2 à 1,009. Les 6 % du constat F230 ne sont pas montrés sur cette machine.
- Avec les octets et le compilateur lus avant, **aucune option n’est gardée**. Proposition : n0 reste, rien n’aboutit, et les prototypes (`crates/perasc-ir/src/leaves.rs`, `PERAS_PROTO_INLINE`, leurs tests) quittent le compilateur comme la règle le demande une fois que le propriétaire aura décidé, leur code dans git à `a62c941`.

### Les prototypes retirés (2026-12-10)

`crates/perasc-ir/src/leaves.rs`, `PERAS_PROTO_INLINE` et leurs tests quittent le compilateur, et `scripts/bench-inline.mjs` le dépôt, son `--check` la CI. `node scripts/check-regression.mjs 5100192` : les 351 modules identiques, le temps du compilateur 0,995 (0,864 à 1,035), le compilateur 5 298 776 → 5 196 360 octets (−102 416).
