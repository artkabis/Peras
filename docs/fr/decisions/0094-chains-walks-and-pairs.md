# Décision 0094 : chaînes, parcours et paires

[English version](../../en/decisions/0094-chains-walks-and-pairs.md)

_Statut : atterrie le 2026-12-28, c2, w2, k1, p1 et e1, toutes les bornes de sa règle tenues à la dernière série ([plus bas](#la-dernière-série--ce-que-dit-la-règle-2026-12-28)) : une chaîne de `map` et de `filter` est une seule boucle, dans les deux modes. Protocole enregistré le même jour, avant toute mesure. Le dernier point de la phase 3, « itérateurs » ([feuille de route](../reference/roadmap.md)). Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression._

## Contexte

La feuille de route dit « itérateurs ». Ce qu’un programme écrit sous ce nom a été compté le 2026-12-28, par un script qui lit l’arbre de TypeScript, dans le TypeScript et le JavaScript de ce dépôt (391 fichiers, 68 306 lignes) et dans ses 298 paquets installés (7 001 fichiers, 1 138 391 lignes) :

| Ce qui est écrit                                                |     Dépôt |   Paquets |
| --------------------------------------------------------------- | --------: | --------: |
| `for (const x of …)`                                            |     1 171 |     4 521 |
| &nbsp;&nbsp;avec une paire défaite, `[k, v]`                    |       319 |       517 |
| `x.forEach(…)`                                                  |        58 |     2 309 |
| `x.keys()`, `x.values()`, `x.entries()`                         |        87 |       784 |
| &nbsp;&nbsp;gardé dans une variable, `next()` appelé dessus     |         0 |        25 |
| `map` ou `filter` suivi d’une autre méthode ou d’une boucle     |       245 |       928 |
| &nbsp;&nbsp;dont les étapes ne font que calculer                |       146 |       390 |
| &nbsp;&nbsp;dont les étapes appellent une fonction du programme |        42 |       245 |
| une flèche qui prend une paire, `([k, v]) => …`, sur toutes     | 174/1 471 | 219/7 829 |
| des générateurs, `function*`, sur toutes les fonctions          |         1 |       161 |
| `take`, `drop`, `toArray` des itérateurs de JavaScript          |         0 |         7 |

Sur les deux, une chaîne est un `map` puis un `join` une fois sur deux (585 sur 1 173) ; puis un `filter` et un `map` (146), un `map` et un `filter` (119), ou finit par un `length` (104), un autre `join` (75), `forEach` (54), un autre `map` (28) ou `filter` (20), `reduce` (19), et `some`, `every`, `find` ou `findIndex` (18).

Un itérateur au sens d’un type avec `next()` n’est donc presque jamais ce qui manque : c’est la boucle sur les clés, les valeurs et les paires, `forEach`, et des chaînes qui ne coûtent rien entre deux étapes. Aujourd’hui, `forEach`, `keys()`, `values()` et `entries()` donnent E0215 et `[k, v]` donne E0102 ; une chaîne fait un tableau à chaque étape sauf la dernière, `filter(…).length` seul excepté ([décision 0004](0004-strings-without-allocation.md)).

**La méthode et la référence viennent de deux articles**, lus pour cette décision ([recherche](../research.md)) : Kiselyov, Kobayashi et Palladinos (2024), et avant lui l’article de POPL 2017. Une chaîne est construite directement dans sa dernière forme, une boucle, étape après étape, chaque étape écrite une fois et donnant sa valeur au plus une fois à la suivante ; rien de compilé n’est réécrit ensuite. Et elle est jugée face à la boucle qu’une personne écrirait. Ils ne disent pas ce que devient une étape qui a un effet ou qui arrête le programme : leurs fonctions sont totales. Cette règle-là est propre à cette décision.

## Les options

Quatre parties, chacune atterrissant ou non sans les autres.

**Une chaîne.** `map` et `filter`, puis `map`, `filter`, `reduce`, `join`, `length`, `find`, `findIndex`, `some`, `every`, `forEach` ou un `for…of`.

- **c0**, aujourd’hui : un tableau à chaque étape sauf la dernière.
- **c1** : une seule boucle, quand personne ne peut distinguer les deux. Les étapes sont _calmes_ : elles ne changent rien, ne peuvent pas arrêter le programme (ni index, ni division par ce qui peut être zéro, ni calcul entier là où un dépassement arrête le programme), finissent toujours, et n’appellent rien du programme. Ce qui tourne entre deux éléments, la dernière fonction ou le corps de la boucle, est _vu en entier_ : il n’attend rien, n’appelle rien d’inconnu (une valeur de fonction, JavaScript), et ne change ni ne déplace rien de ce que la chaîne lit. Au moindre doute, c0.
- **c2** : c1, et une fonction du programme est calme aussi quand son corps l’est : elle ne change que ses propres variables, ne boucle que sur des tableaux, ne s’appelle nulle part elle-même.
- **c3**, le plafond : toujours une seule boucle. Elle change ce que fait un programme quand une étape a un effet, donc elle ne peut pas atterrir ; elle dit ce que la règle coûte.

Dans un module géré, la boucle s’écrit **w1**, `for (const x of xs)`, ou **w2**, comptée, `for (let i = 0; i < xs.length; i++)` : un coup d’œil a donné au `for…of` du moteur 1,7 à 3,6 ns par élément, à une boucle comptée 0,5 à 0,6.

**Un parcours.** **k0**, aujourd’hui : E0215. **k1** : `keys()`, `values()` et `entries()` d’un tableau, d’une map ou d’un ensemble donnent un tableau aux types, que le compilateur ne fait pas quand il est parcouru aussitôt ou commence une chaîne. Pas construit : un type avec `next()`, que 25 endroits demanderaient, contre 5 692 boucles.

**Une paire.** **p0**, aujourd’hui : `e.0`, `e.1`. **p1** : `for (const [k, v] of m)` et `([k, v]) => …`, chaque nom désignant sa partie là où elle est, rien n’étant copié ; un nom laissé de côté, `[, v]`, aussi.

**`forEach`.** **e0**, aujourd’hui : E0215. **e1** : comme instruction, la boucle que c’est, `return` passant à l’élément suivant, `break` refusé comme en JavaScript ; un `return` dans une boucle à l’intérieur est refusé (4 sur 2 309). Une méthode de ce nom dans le module reste une méthode. **e2** : toujours refusé, son erreur écrivant le `for…of` à la place.

N’en font pas partie, chacun gardé dans [les idées](../ideas.md) avec son compte : les générateurs, `flatMap`, `zip`, `take` et `drop`, une paire ou une structure défaite dans une déclaration, `{ a, b }` dans une boucle.

## Les programmes

Du TypeScript écrit comme un développeur l’écrit, puis Peras comme aujourd’hui, Peras par les options, et la boucle écrite à la main en Peras ; un million d’éléments là où il faut une taille, 100 000 quand ce sont des textes.

- **P1**, ceux des articles : `squares` (`map`, `reduce`), `evens` (`filter` sur un reste, `map`, `reduce`), `maps` (sept `map`, `reduce`), `filters` (sept `filter`, `length`).
- **P2**, ce que les programmes écrivent le plus : `tags` (`map`, `join`), `named` (`filter`, `map`, `join`), `kept` (`filter`, `map`, un tableau), `lines` (`split`, `map`, `filter`, un tableau de textes), `first` (`filter`, `map`, `find`, passé le milieu), `twice` (`map`, `map`, un tableau).
- **P3**, `small` : 100 000 chaînes de `filter`, `map` et `reduce` sur huit nombres.
- **P4**, `called` : les étapes de `evens`, chacune une fonction du programme.
- **P5**, parcours et paires : `values` (les valeurs d’une map additionnées), `keys` (les clés d’une map, `filter`, `join`), `pairs` (`for (const [k, v] of m)`), `places` (`for (const [i, x] of xs.entries())`).
- **P6**, `each` : `forEach` avec la place et un `return` anticipé.
- **P7**, non chronométré : des chaînes dont les étapes laissent une trace, arrêtent le programme au milieu, changent ce qu’elles lisent.

## Les critères

Rapports de temps dans un seul processus, 3 séries de 21 tours, ordre alterné, chaque version rechargée à chaque série, intervalles à 95 %, TypeScript et chaque référence chronométrés deux fois (A/A) ; builds de production. « Au plus » porte sur le haut de l’intervalle ; là où l’A/A d’un module est plus large que la marge de la borne, le critère y est indéterminé et se mesure à nouveau avec plus de tours, il n’est pas réussi.

- **K1, juste.** Chaque programme donne le résultat de TypeScript, la trace et l’erreur de P7 aussi, en debug, en production et gérés ; aucun bloc ne reste vivant. Un test tire des chaînes d’au plus quatre étapes, calmes ou non, et compare ce qu’elles donnent et l’ordre de leurs effets avec ceux de JavaScript, 2 000 graines ; il échoue quand la règle est cassée exprès.
- **K2, facilité.** Sur ses programmes, l’option change moins de jetons du TypeScript que l’écriture d’aujourd’hui.
- **K3, rapide dans un module possédé.** Une chaîne qui finit par un nombre (P1, P3, P4, `first`) : au plus 1,00 du temps de c0 et 1,05 de celui de la boucle. Une qui finit par un texte ou un tableau : au plus 1,05 de celui de c0. Parcours, paires et `forEach` : au plus 1,05 de celui des boucles d’aujourd’hui.
- **K4, rapide dans un module géré.** Les mêmes bornes face à l’écriture gérée d’aujourd’hui, et au plus 1,05 du temps de TypeScript.
- **K5, mémoire et octets.** Une chaîne calme qui finit par un nombre ne fait aucun bloc. Le module possédé de chaque chaîne n’est pas plus gros que celui de c0 ; celui d’un parcours, d’une paire ou d’un `forEach`, au plus 5 % plus gros que la boucle d’aujourd’hui. Un module géré grossit d’au plus 100 octets par chaîne, une fois minifié et compressé.
- **K6, aucune régression.** Un module qui n’en utilise rien ne change pas ; le compilateur prend au plus 1,05 de son temps. Son budget est de 60 Kio pour les quatre parties ensemble, plus bas.

**Le choix.** Entre c1 et c2, c2 s’il réussit K1 à K6 et prend au plus 0,90 du temps de c1 sur P4, sinon c1. Entre w1 et w2, w2 s’il prend au plus 0,90 du temps de w1 sur P1 et P3, sinon w1. k1, p1 et e1 atterrissent chacun s’ils réussissent ; e2 si e1 ne réussit pas. Ce qui n’atterrit pas quitte le compilateur.

## Le budget, d’après un squelette

Un squelette des quatre parties a été construit pour les peser, avant ce protocole et avant qu’aucun temps ne soit pris (M069, M078). Sur les 4 174 968 octets de `026202a`, le fichier grossit de 60 552, 1,5 % :

| Partie                                                                               | Octets |
| ------------------------------------------------------------------------------------ | -----: |
| la règle : quelles étapes sont calmes, ce qui est vu en entier, c2 compris           | 11 040 |
| la boucle : chaînes et parcours réécrits sur l’arbre, pour les deux modes            | 23 044 |
| les paires et `forEach`, lus par l’analyseur syntaxique                              |  9 414 |
| le générateur des modules gérés, ce que l’intégration de fonctions a déplacé compris |  5 967 |
| l’abaissement des modules possédés                                                   |  3 340 |
| les types et la propriété des nouvelles formes                                       |  2 835 |
| tables et alignement                                                                 |  4 912 |

Deux squelettes plus anciens pesaient davantage : une réécriture des boucles déjà abaissées, pour les modules possédés seuls, 50 112 ; et une réécriture sur l’arbre qui renommait chaque usage, 72 088 pour les chaînes seules. La réécriture est une seule passe sur l’arbre vérifié, avant les deux générateurs : les deux modes la reçoivent du même code.

## Ce qui a été construit, et une règle corrigée avant le verdict (2026-12-28)

Un seul passage sur l’arbre vérifié, avant l’un ou l’autre générateur (`crates/perasc-check/src/chains.rs`) : il écrit la boucle étape après étape, et chaque nom du programme désigne la valeur qu’il lit, si bien qu’un nom ne copie rien. `quiet.rs`, à côté, tient la règle : quelles étapes sont calmes, ce qui est vu en entier. `forEach` est lu par l’analyseur syntaxique comme le `for…of` qu’il est. Un ensemble a `keys()` et `values()`, et pas `entries()`, qui donnerait chacune de ses clés deux fois.

**Un dépassement n’est pas un effet.** Le protocole écartait une étape qui calcule des entiers partout où un dépassement arrête le programme, donc dans une version de débogage. Une fonction `@frame` qui contenait une telle chaîne était alors refusée en développement et acceptée en production. Un dépassement est une erreur trouvée dans le programme, pas une chose que le programme fait : l’étape est calme dans les deux versions, et une chaîne y est la même boucle. Dans une version de débogage, ce qui s’exécute entre deux éléments peut l’avoir été sur ceux qui précèdent celui qui dépasse.

**Six défauts** ont été rencontrés en chemin, dans des programmes sans chaîne aussi, et corrigés avec un test chacun : F406, F407, F409 à F412 ([constats](../findings.md)).

## La première série, et ce qui a été reconstruit (2026-12-28)

À `f7aa150`, 3 séries de 21 tours. Dans les modules possédés, toutes les bornes ont tenu. Dans les modules gérés, trois programmes en ont manqué une :

| Programme | Mesuré                                  | Pourquoi                                                                | Reconstruit                                                                                          |
| --------- | --------------------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `values`  | 3,00 du temps de TypeScript             | la boucle parcourait les paires de la table, chacune créée              | les clés et les valeurs d’une table sont parcourues par les itérateurs de JavaScript                 |
| `lines`   | 1,52 du temps de TypeScript, 1,78 avant | `trim()` passait par une expression régulière (F414)                    | `trim()` compte les blancs depuis les deux bouts                                                     |
| `each`    | 1,06 de la boucle d’aujourd’hui         | le tableau lu sous un second nom, un compteur qui ne restait pas entier | le tableau est lu par son propre nom là où rien ne peut le remplacer, et le compteur reste un entier |

Plusieurs bornes étaient indéterminées : l’ordre des versions tournait d’un tour à l’autre, si bien que chacune passait après la même et ramassait ses déchets. L’ordre est désormais tiré au sort à chaque tour, 7 séries sont faites au lieu de 3, et un programme dont une référence s’écarte plus que la marge est chronométré dans plus de séries.

## La dernière série : ce que dit la règle (2026-12-28)

À `c51e469`, le compilateur qui atterrit, les options non retenues construites par perasc à `f89d26a` ([résultats](../../../bench/iterators/RESULTS.md)). Rapports de temps, intervalles à 95 % ; « avant » est l’écriture d’aujourd’hui sans la décision, « TypeScript » le même programme dans Node :

| Programme | possédé / avant       | possédé / boucle à la main | géré / avant          | géré / TypeScript     |
| --------- | --------------------- | -------------------------- | --------------------- | --------------------- |
| `squares` | 0,364 (0,356 à 0,371) | les mêmes instructions     | 0,029 (0,028 à 0,030) | 0,030 (0,028 à 0,031) |
| `evens`   | 0,487 (0,482 à 0,490) | les mêmes instructions     | 0,133 (0,130 à 0,135) | 0,134 (0,131 à 0,137) |
| `maps`    | 0,179 (0,178 à 0,180) | les mêmes instructions     | 0,028 (0,028 à 0,029) | 0,028 (0,028 à 0,029) |
| `filters` | 0,109 (0,109 à 0,110) | 0,813 (0,807 à 0,820)      | 0,028 (0,028 à 0,028) | 0,028 (0,028 à 0,028) |
| `first`   | 0,139 (0,138 à 0,140) | 0,900 (0,894 à 0,907)      | 0,071 (0,065 à 0,074) | 0,067 (0,064 à 0,069) |
| `small`   | 0,060 (0,059 à 0,060) | 1,001 (0,999 à 1,005)      | 0,103 (0,100 à 0,110) | 0,091 (0,089 à 0,095) |
| `called`  | 0,406 (0,404 à 0,410) | 0,907 (0,899 à 0,917)      | 0,111 (0,109 à 0,112) | 0,109 (0,108 à 0,111) |
| `tags`    | 0,683 (0,681 à 0,685) | 0,982 (0,979 à 0,985)      | 0,361 (0,355 à 0,366) | 0,372 (0,366 à 0,380) |
| `named`   | 0,580 (0,578 à 0,584) | 0,999 (0,994 à 1,003)      | 0,363 (0,354 à 0,368) | 0,361 (0,357 à 0,368) |
| `kept`    | 0,684 (0,679 à 0,689) | 0,998 (0,994 à 1,006)      | 0,364 (0,352 à 0,371) | 0,362 (0,353 à 0,369) |
| `lines`   | 0,882 (0,878 à 0,891) | 0,991 (0,986 à 1,003)      | 0,768 (0,760 à 0,771) | 0,802 (0,795 à 0,812) |
| `twice`   | 0,666 (0,663 à 0,669) | les mêmes instructions     | 0,258 (0,255 à 0,262) | 0,256 (0,252 à 0,259) |
| `values`  | 1,002 (1,000 à 1,008) | 0,998 (0,995 à 1,001)      | 0,336 (0,325 à 0,345) | 1,003 (0,996 à 1,008) |
| `keys`    | 0,275 (0,274 à 0,276) | 0,276 (0,275 à 0,277)      | 0,583 (0,564 à 0,603) | 0,610 (0,597 à 0,628) |
| `pairs`   | 0,995 (0,993 à 0,996) | 0,998 (0,997 à 0,999)      | 0,998 (0,983 à 1,013) | 0,898 (0,886 à 0,911) |
| `places`  | 0,963 (0,956 à 0,975) | 0,989 (0,978 à 1,000)      | 0,997 (0,988 à 1,009) | 0,179 (0,176 à 0,181) |
| `each`    | 0,956 (0,947 à 0,966) | 0,983 (0,966 à 0,995)      | 1,004 (0,992 à 1,018) | 0,352 (0,349 à 0,357) |

- **K1, juste** : les 17 programmes donnent les résultats de TypeScript en débogage, en production et en géré, aucun bloc laissé ; 2 000 chaînes tirées au sort donnent ceux de JavaScript, leurs effets dans son ordre. La règle cassée exprès, le plafond c3, 121 d’entre elles diffèrent ou sont refusées dans un module possédé, 378 dans un module géré.
- **K2, facilité** : les parcours et les paires changent 30 jetons du TypeScript au lieu de 100, `forEach` 9 au lieu de 32. Une chaîne s’écrit comme avant, 58 jetons et 58 : c1 et c2 changent ce qu’elle coûte et non la façon de l’écrire, ce que « moins de jetons » ne pouvait pas juger. Les boucles à la main, qui donnaient cette vitesse, en changent 518.
- **K3 et K4, rapide** : toutes les bornes tiennent, dans les deux modes. Dans un module possédé, une chaîne qui finit par un nombre prend 0,06 à 0,49 du temps qu’elle prenait, une qui finit par un texte ou un tableau 0,58 à 0,88 ; un parcours, une paire et `forEach` prennent le temps des boucles qu’ils remplacent, 0,96 à 1,00, et `keys` 0,28, puisqu’aucun tableau des clés n’est créé. Dans un module géré, 0,03 à 0,13, 0,26 à 0,77 et 0,34 à 1,00 ; face à TypeScript, 0,03 à 1,00.
- **K5, mémoire et octets** : une chaîne qui finit par un nombre ne crée aucun bloc, et `@frame` le prouve ; la mémoire de son module ne grandit plus, là où `maps` prenait 53 Mio de plus et `filters` 29. Le module possédé d’une chaîne est plus petit de 127 à 1 035 octets ; celui d’un parcours, d’une paire ou de `forEach` de 81 octets plus petit à 6 plus gros, 0,1 %. Un module géré est plus gros de 35 octets au plus une fois minifié et compressé.
- **K6, pas de régression** : sur les 549 modules des benchmarks et des exemples, contre `6a07999`, 525 sont identiques ; les 24 autres contiennent une chaîne ou rognent un texte, ci-dessous. Le compilateur prend 1,015 de son temps (0,952 à 1,046).

**Le choix.** c2 prend au plus 0,41 du temps de c1 sur `called`, w2 au plus 0,08 à 0,71 de celui de w1 sur P1 et P3, tous deux sous les 0,90 demandés ; k1, p1 et e1 passent. **c2, w2, k1, p1 et e1 atterrissent** ; c1, le plafond c3 et w1 ont quitté le compilateur le même jour.

Face à l’étalon des articles, la boucle qu’une personne écrirait : V8 écrit les mêmes instructions pour les deux, une par une, pour `squares`, `evens`, `maps` et `twice`, et moins pour la chaîne dans neuf autres programmes. Le chronomètre seul n’aurait pas pu le dire : la boucle de `squares`, les mêmes 74 instructions, prend 0,9 à 1,6 ms d’une instance à l’autre, sans doute selon sa place en mémoire, et a donné 0,82, 0,96 puis 1,05 d’elle-même dans les trois séries (M108).

## Ce que cela coûte, et ce qui reste

- Le compilateur grossit de 58 080 octets, sur les 61 440 permis, dont 3 440 pour les pages de ses erreurs (F413, ouvert).
- Un module qui contenait déjà une chaîne change avec elle. Huit compilations sont plus petites de 289 à 567 octets. Trois modules possédés sont plus gros de 60 octets en production, là où `join` sert aussi ailleurs et reste à côté de la boucle ; des modules gérés sont plus gros de 166 à 310 octets avant minification, 172 pour `trim()` seul.
- Un tableau à chaque étape, comme avant : là où une étape lit un indice ou divise un entier par une variable, ce qui peut arrêter le programme, et là où elle appelle une méthode d’une structure, que la règle ne lit pas encore (I117). Là où le corps de la boucle appelle une fonction qui a un effet, les étapes sont une seule boucle qui crée un seul tableau, et le corps le parcourt.
- Laissés ouverts : le `for…of` qu’un programme écrit sur un tableau dans un module géré, trois à six fois une boucle comptée (F405, I116) ; les générateurs, `flatMap`, `zip`, `take`, et une déclaration qui défait une paire (I113 à I115).
