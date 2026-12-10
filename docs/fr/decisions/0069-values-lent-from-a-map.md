# 0069 : Une valeur lue dans une table, prêtée plutôt que copiée

_Version anglaise : [../../en/decisions/0069-values-lent-from-a-map.md](../../en/decisions/0069-values-lent-from-a-map.md)._

_Statut : protocole enregistré le 2026-12-10, avant tout plancher, prototype ou mesure, comme la règle du projet le demande ; les planchers mesurés le 2026-12-10 à `e63f828`, chacun sous 0,80 (W3 0,535, W4 0,682, W5 0,465) : les options peuvent être construites. Elle répond à l’idée I029 et au constat F220, lancée par le propriétaire le 2026-12-10 (« Oui »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’entre._

## Contexte

Ce que Peras fait aujourd’hui, lu avant d’écrire ceci (constats M019, M020) :

- **`m.get(k).unwrapOr(repli)` copie la valeur qu’il trouve.** L’étape 2 de la décision 0017 l’abaisse en une seule recherche, la valeur lue là où elle est et copiée une fois (`map_get_or`, `crates/perasc-ir/src/lower/maps.rs`) : une chaîne ou un tableau est cloné hors de l’entrée (`BufOp::Clone`) et libéré à la fin de sa portée, parce que la table garde le sien. Le repli n’est fait que quand la clé manque.
- **La copie est la même dans une expression et dans une liaison.** `total + names.get(id).unwrapOr(…).length`, la valeur jamais nommée, construit un module 6 octets plus petit que le même avec `const label = …`, et prend le même temps (70,5 contre 69,1 ms sur une série de 15 manches, une sonde du 2026-12-10, pas une mesure sous ce protocole).
- **Ce qu’elle coûte, par retrait** (constat F220, `node scripts/profile-options.mjs` à `e63366c`, Node 24, 21 manches) : sur le W3 de la décision 0028, un million de recherches dans une table de 900 chaînes trouvées neuf fois sur dix, la copie fait 0,52 du temps : avec les longueurs dans la table à la place des chaînes, 0,480 (0,467 à 0,495) ; la recherche seule, 0,412 ; le module managed, 0,269.
- **Un utilisateur peut l’éviter aujourd’hui, à la main** : un index de la clé vers une position dans un tableau, l’élément lu sur place (`labels[at].length`, qui ne copie pas). Sur W3, cela a pris 31,2 ms contre 52,8 pour W3 tel qu’écrit, environ 0,59, sur une série de 15 manches (une sonde du 2026-12-10). Lier l’élément, `const label = labels[at]`, est refusé (E0209) : un élément est déplacé ou copié avec `.copy()`, jamais prêté à un nom.
- **Les valeurs prêtées existent déjà dans Peras** : un littéral seulement lu est prêté depuis un en-tête statique et jamais copié (décision 0016, constat F211) ; un paramètre qui n’est pas `sink` emprunte son argument. Une valeur lue dans une table serait prêtée de la même façon, tant que rien ne peut changer la table.
- **Ce qu’un prêt risque** : une écriture dans la table (`set`, `delete`, `clear`) peut déplacer ou libérer l’entrée, et un prêt gardé au-delà lirait de la mémoire libérée, en silence en production. Chaque option est jugée d’abord là-dessus.

## Ce qu’un utilisateur a sans elle (constat M053)

Deux façons : la copie, telle qu’écrite (`m.get(k).unwrapOr(…)`), la référence ; ou l’index et le tableau écrits à la main, qui est le plancher de chaque programme ci-dessous et coûte des lignes, une seconde structure tenue en accord avec la table, et le repli écrit dans une branche. L’unité qu’un utilisateur rencontre est le temps de la boucle, en millisecondes, donné à côté de chaque rapport.

## Les options

- **l0, la copie** : l’abaissement d’aujourd’hui, la référence.
- **l1, prêtée dans une seule expression** : la valeur trouvée est prêtée quand `m.get(k).unwrapOr(r)` est lue à l’intérieur de l’expression qui la contient et ne va pas plus loin : un champ, `.length`, une comparaison, une concaténation, un gabarit, un argument d’un paramètre qui emprunte. Le repli, quand il est fait, est libéré après l’expression, comme une copie l’est aujourd’hui. Rien ne peut écrire la table à l’intérieur d’une expression sinon un appel, et un appel qui prend la table (`inout` ou `sink`) ou qui n’est pas une fonction du module lui-même fait copier l’abaissement comme le fait l0.
- **l2, prêtée à une liaison** : l1, et un `const` lié à `m.get(k).unwrapOr(r)` est prêté quand chacun de ses usages jusqu’à la fin de sa portée est une lecture comme ci-dessus, et qu’aucune instruction entre la liaison et son dernier usage n’écrit la table, ne la passe en `inout` ou `sink`, ni n’appelle une fonction qui n’est pas du module lui-même ; un drapeau posé quand le repli a été fait dit quoi libérer. Un `let`, ou une liaison passée en `sink`, copie comme l0.
- **Non construites, dit maintenant** : une chaîne partagée par un compteur (le `Rc` de la décision 0032 donne déjà ce contrat à qui le demande ; compter chaque chaîne change la disposition de toutes, le terrain de l’idée I030, pas celui-ci) ; un prêt à travers un appel (il faut savoir ce que chaque fonction peut écrire, une passe à elle) ; un `get` rendant une vue que l’utilisateur nomme comme telle (un changement du langage, que l1 et l2 ne font pas).

## Les planchers d’abord (constat M041)

Le plancher de chaque programme est écrit à la main en Peras avec l’index et le tableau, l’élément lu sur place, son résultat celui du programme, octet pour octet, commité avant toute mesure dans `bench/lend/`. C’est le moins que les options peuvent coûter, et aussi ce qu’un utilisateur écrit aujourd’hui ; si l’intervalle d’aucun plancher ne passe sous la borne du gain ci-dessous, aucune option n’est construite, et la décision consigne les planchers comme sa mesure.

## Les programmes

- **W3**, la recherche de la décision 0028 avec un repli en chaîne (`bench/options/profile/w3v0.peras`) : la longueur de la valeur lue, une liaison (`const label`). l1 l’atteint une fois écrite en une seule expression, ce que le programme donne aussi (W3e).
- **W4, des libellés**, écrit pour cette décision (`bench/lend/w4.peras`) : une table de 200 clés vers leurs libellés, comme les traductions d’une page sont gardées, et 1 000 000 de lignes faites chacune de deux libellés et d’un nombre dans un gabarit ; les libellés lus, jamais gardés. Un libellé sur vingt manque et se replie sur sa clé.
- **W5, des enregistrements**, écrit pour cette décision (`bench/lend/w5.peras`) : une table d’un identifiant vers une structure d’un nom et d’un prix, 1 000 000 de lectures du prix et de la longueur du nom ; la chaîne de la structure est ce qui serait copié.
- **Gardés, aucun ne peut être plus lent** : le tableau de bord de la décision 0014 (`bench/data/dashboard.peras`), dont le `pairs.get(key).unwrapOr(…)` est changé et remis et doit garder sa copie ; le grand livre (`bench/next/ledger.peras`) ; chaque module du dépôt par `check-regression`.

## Ce qui est mesuré, enregistré maintenant

La mesure est faite par un script commité, `scripts/bench-lend.mjs`, à un commit nommé ; il écrit `bench/lend/results.json`, avec le commit, la machine, les versions de Node et de Rust et le temps brut de chaque manche, et `RESULTS.md` à côté (décision 0054, C1) ; chaque intervalle par `scripts/stats.mjs`.

1. **L’exactitude, avant tout chronométrage** : chaque version donne deux fois le résultat de l0 sur une même instance ; le test différentiel passe avec `PERAS_DIFFERENTIAL_SEEDS=2000` sous chaque option, son générateur étendu à des tables de chaînes lues et écrites dans une même portée, et échoue avec chaque option cassée exprès (constat M015) : un prêt gardé au-delà d’un `set`, sous l2, doit être attrapé. Des tests vérifient qu’une écriture dans la table, un `sink` de celle-ci et un appel à une fonction qui n’est pas du module lui-même font chacun copier l’abaissement, sur les deux allocateurs, la vérification d’usage après libération de l’allocateur de débogage comprise.
2. **Le bruit, d’abord** : trois séries A/A, l0 contre lui-même, à 21 manches ; le plus petit effet détectable est la plus grande demi-largeur de leurs intervalles à 95 % (décision 0054, C2). S’il dépasse la moitié de la distance de 1 à la borne du gain, 0,10 pour 0,80, les manches sont augmentées jusqu’à ce qu’il ne la dépasse plus, et le nombre retenu est écrit ici avant que les options soient chronométrées.
3. **La vitesse** : dans Node 24, dans un seul processus, l0, l0 again, l1, l2 et le plancher, l’ordre alterné manche par manche, deux appels de mise en route par version à chaque manche, rien d’autre en cours (décision 0054, G7). Le rapport à l0 pris manche par manche, sa médiane et son intervalle à 95 % par un bootstrap de 10 000 tirages. W3 et W4 à nouveau dans Chromium, un second moteur (G10), qui ne décide rien seul.
4. **La charge du processeur** : le temps où un cœur est tenu occupé sur la boucle de chaque version, `process.cpuUsage` sur le temps réel, comme la décision 0012 le mesure.
5. **La mémoire et les octets** : la taille de chaque module, brute et compressée, sous chaque option, par `check-regression` ; la mémoire à la fin de la boucle, et les blocs laissés en vie sous l’allocateur de débogage, pour chaque programme chronométré.
6. **Le compilateur** : son temps par `check-regression` (rapport médian au plus 1,05) et sa taille, la passe dedans.
7. **La facilité** : ce qu’un utilisateur écrit ne change pas sous l1 ou l2 ; les lignes du plancher contre celles du programme disent ce que les options épargnent à un utilisateur, comptées.

## Les critères, enregistrés maintenant

Une option est gardée quand tout ceci tient :

- chaque résultat est le même, le test différentiel passe et échoue quand l’option est cassée, et aucun bloc n’est lu après sa libération, sous l’allocateur de débogage, sur chaque programme et test ;
- W3 ou W4 prend au plus 0,80 du temps de l0, tout l’intervalle à 95 % sous 0,80, l’intervalle du contrôle A/A contenant 1 ;
- chaque autre programme chronométré, et les gardés, au plus 1,02 du temps de l0, le haut de l’intervalle au plus 1,02 ;
- aucun module n’est plus grand, sauf ceux dont le temps est mesuré plus rapide, chacun nommé avec son intervalle entièrement sous 1 (constat M038) ;
- la mémoire au plus 1,10 fois celle de l0 ou une page de 64 Kio de plus (constat M037) ;
- le compilateur pas plus lent que 1,05.

Un intervalle qui chevauche un seuil donne « non montré », jamais un succès (constat M001). Des options gardées, celle qui prête en moins d’endroits : l1 avant l2, sauf si l2 prend au plus 0,90 du temps de l1 sur W3 ou W4, son intervalle dessous.

## Ce que ceci ne peut montrer, dit maintenant

- **Une seule famille de moteurs** : Node et Chromium sont tous deux V8 ; Firefox et WebKit ne sont pas lancés (G10 pour V8 seul).
- **Les programmes sont petits et écrits pour cette décision**, sauf W3 : une application réelle dont les recherches ne font que lire n’est pas dans le dépôt ; le tableau de bord en est la plus proche, et il change ce qu’il lit.
- **La sûreté d’un prêt est montrée par des tests et par le test différentiel**, pas prouvée ; une option qui repose sur une règle que les tests n’atteignent pas n’est pas gardée.

## Registre

### Les planchers, mesurés (2026-12-10)

`node scripts/bench-lend.mjs --aa`, puis `node scripts/bench-lend.mjs`, à `e63f828`, Intel Xeon à 2,10 GHz, 4 cœurs, Node 24.22.3, 21 manches, rien d’autre en cours ([AA.md](../../../bench/lend/AA.md), [RESULTS.md](../../../bench/lend/RESULTS.md), chaque manche dans leur JSON). Chaque version a donné deux fois le résultat de l0 à 1 000 et à 1 000 000 avant tout chronométrage.

**Le bruit d’abord** : le plus petit effet détectable à 21 manches est de 0,024 sur W3 et W3e, 0,020 sur W4 et 0,014 sur W5, la plus grande demi-largeur de trois séries A/A, sous les 0,10 que le protocole permet ; les manches restent 21.

| Programme | l0, ms | l0 again, / l0 (95 %) | Plancher, / l0 (95 %)     | Plancher, ms | Octets, l0 / plancher |
| --------- | -----: | --------------------- | ------------------------- | -----------: | --------------------- |
| W3        |  49,22 | 1,012 (0,984 à 1,038) | **0,535** (0,524 à 0,540) |        26,32 | 6 257 / 6 415         |
| W3e       |  48,65 | 0,992 (0,974 à 1,010) | **0,525** (0,520 à 0,542) |        25,70 | 6 251 / 6 415         |
| W4        |  67,91 | 1,001 (0,988 à 1,028) | **0,682** (0,669 à 0,695) |        46,74 | 6 769 / 7 028         |
| W5        |  42,50 | 1,005 (0,977 à 1,011) | **0,465** (0,460 à 0,474) |        19,59 | 6 316 / 6 439         |

La mémoire est celle de l0 sous chaque plancher (64 ou 128 Kio) ; le temps processeur sur le temps réel, 1,00.

- **Chaque plancher est sous la borne du gain de 0,80**, tout son intervalle avec lui : les options valent d’être construites (constat M041). Ce que coûte une copie est de 0,32 à 0,54 du temps de la boucle, le moins sur W4, où chaque libellé est aussi ajouté au texte.
- **Les planchers sont ce qu’un utilisateur écrit aujourd’hui** : un index et un tableau à côté de la table, tenus en accord avec elle, et le repli dans une branche ; 6 lignes de plus par programme, et un module plus grand de 123 à 259 octets. Les options donneraient la même chose sans une ligne changée.

### Un écart avant qu’aucune option ne soit chronométrée : l1a et l2a (2026-12-10)

l1 et l2 tels qu’enregistrés ne peuvent être construits sans changer les règles de l’IR, ce qui est dit ici avant qu’aucun temps ne soit pris. Leur valeur est celle de la table, prêtée, ou un repli que l’abaissement fabrique, possédé : une variable qui tient un bloc sur un chemin et pas sur l’autre. Le vérificateur de libération (`own.rs`) la refuse, à raison : une variable locale possédée doit tenir son bloc sur tous les chemins qui se rejoignent ou sur aucun ; et seul un paramètre peut être une variable prêtée, si bien que la valeur ne peut pas non plus être nommée. Un drapeau qui dit quoi libérer, comme l2 le prévoyait, est une nouvelle sorte de variable que le vérificateur devrait apprendre.

Le propriétaire a choisi, le 2026-12-10, de construire d’abord le cas qui n’a besoin d’aucun changement de ce genre : **un prêt seulement quand le repli est lui-même prêté**, un littéral, une variable ou une structure faite d’eux. Les deux côtés sont alors prêtés, et l’abaissement les lit par une nouvelle fonction du runtime, `map_value_or_h(map, entry, slot, fallback)`, le tampon de la table quand l’entrée existe, sinon le repli, relue à chaque usage ; un scalaire de la valeur est choisi une fois. Les options chronométrées deviennent :

- **l1a** : l1 restreint à de tels replis, dans une seule expression (`PERAS_PROTO_LEND=l1a`) ;
- **l2a** : l1a, et une `const` liée à une telle lecture (`PERAS_PROTO_LEND=l2a`) ;
- l1 et l2 pour tout repli restent non construits ; un repli que le programme fabrique, comme le gabarit de W3 ou la copie de W4, garde la copie sous les deux.

La règle qui garde un prêt valide est celle de l2, appliquée aux deux : rien, de la lecture à la fin de la fonction, ne change ni ne déplace la table, les variables de la clé ou celles du repli (les `mutations` et `moves` de l’analyse de propriété, comme les valeurs partagées de la décision 0032 sont prêtées). Dans une seule expression, le vérificateur refuse déjà tout changement d’une table qu’un argument lit (E0207, `joined(m.get(k).unwrapOr("x"), touch(&m, k))`), si bien que l1a ne peut être cassé par un changement dans son expression.

**Programmes ajoutés, écrits avant tout temps** : W3 et W4 fabriquent leur repli (un gabarit, une copie), aucune option ne les atteint donc. W3l (`bench/lend/w3l.peras`) est W3 avec le repli littéral `"unknown"`, lié à une `const` (le cas de l2a) ; W3le (`w3le.peras`) est la même lecture dans une seule expression (celui de l1a) ; leur plancher (`w3l-floor.peras`) est celui de W3 avec le même littéral. Le repli de W5, `Product("none", 0)`, est une structure de littéraux : l2a l’atteint. Le « W3 ou W4 » du critère se lit « W3l ou W3le » pour cet écart, le programme enregistré avec le seul changement qui permet à une option de l’atteindre ; W5 garde son rôle enregistré, au plus 1,02 du temps de l0. Un coup d’œil a été pris avant que ceci ne soit écrit, dit ici pour qu’il ne soit pas pris pour une mesure (constat M066) : neuf tours d’un seul processus sans A/A, W5 et W3l sous l2a à 0,60 et 0,58 de l0 ; il ne décide rien.

**La justesse, vérifiée avant tout temps** (mesure 1 du protocole) :

- la fixture `crates/perasc-driver/tests/fixtures/lend.peras`, douze fonctions : cinq `lent_` prêtées là où leur option les atteint (une `const`, une expression, une variable en repli, une structure, une lecture après un `set` dans une boucle), sept `copied_` qui gardent la copie (`set`, `delete`, `clear`, un `sink` de la table, la table réaffectée, le repli changé, un gabarit), chacune à sept tailles, en WebAssembly sur l’allocateur de débogage et dans l’interpréteur, rien de laissé en vie (`a_value_read_from_a_map_is_lent_only_where_nothing_changes_it`) ; la règle cassée exprès (chaque prêt gardé), chaque fonction `copied_` donne une valeur fausse et le test échoue ;
- le test différentiel, son générateur étendu de deux tables remplies avant la boucle et lues avec des replis prêtés, et d’une instruction qui écrit l’une d’elles entre la lecture et l’usage. Son oracle est l’IR abaissé, qu’un prêt gardé trop longtemps change pareillement des deux côtés (constat M026) : cassé exprès, il passait. Un test est ajouté, `lent_programs_compute_what_copied_ones_do`, qui compare chaque programme sous l’option au même programme sous l0, relancé dans un processus enfant ; la règle de l2a cassée, il échoue (graine 8), et la lecture de l1a cassée dans l’interpréteur, il échoue (graine 6) ;
- l’allocateur de débogage n’arrête pas la lecture de la longueur d’un bloc libéré : il lit son poison (constat F331) ; un prêt gardé trop longtemps est attrapé par les valeurs, pas par un piège.

Étendre le générateur a trouvé un bogue du compilateur sous l0, F330, corrigé dans le même changement : une variable déplacée dans un repli paresseux, `m.get(k).unwrapOr(Pair(name, 0))`, n’était déplacée que sur le chemin du repli, et le vérificateur refusait le module.

`bench-lend.mjs` construit l1a et l2a sous `--options`, et sous `--check` aussi, si bien que la CI vérifie les résultats des options sur chaque programme.
