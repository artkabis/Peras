# Décision 0094 : chaînes, parcours et paires

[English version](../../en/decisions/0094-chains-walks-and-pairs.md)

_Statut : protocole enregistré le 2026-12-28, avant toute mesure. Le dernier point de la phase 3, « itérateurs » ([feuille de route](../reference/roadmap.md)). Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression ; une partie qui n’en est pas une n’atterrit pas, et la décision le dit._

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
