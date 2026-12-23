# Décision 0088 : intervalles, tableaux remplis et indice

[English version](../../en/decisions/0088-ranges-filled-arrays-and-the-index.md)

_Statut : atterrie le 2026-12-23, sur la parole du propriétaire (« Oui, garde les deux et note les écarts ») : l’indice d’une flèche (i1) et l’écriture par JavaScript d’un tableau rempli (f2), chacun manquant une borne de K3 dans les modules possédés, un constat ouvert (F386). L’intervalle n’atterrit pas. Protocole enregistré le même jour, avant tout prototype et toute mesure. Troisième point de l’inventaire de la phase 3 (idée I071), dans l’ordre pris par le propriétaire. Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression ; une partie qui n’en est pas une n’atterrit pas, et la décision le dit._

## Contexte

L’inventaire disait : pas d’intervalle, pas d’indice donné à une flèche, pas de tableau rempli d’un coup. Les fichiers Peras du dépôt, à `5ee00c1`, disent lequel des trois manque. Ils contiennent 731 boucles `for (let i = a; i < b; …)`, triées par un script qui lit leur corps :

| Ce que fait la boucle                                                          | Boucles |
| ------------------------------------------------------------------------------ | ------- |
| compte, son indice dans un calcul                                              | 482     |
| remplit un tableau, `xs.push(…)` pour tout corps, une même valeur              | 47      |
| remplit un tableau, `xs.push(…)` pour tout corps, une valeur tirée de l’indice | 37      |
| répète, son indice inutilisé                                                   | 68      |
| parcourt plusieurs tableaux ensemble, ou écrit dans celui qu’elle mesure       | 60      |
| parcourt un tableau, son indice seulement pour le lire ou l’écrire             | 26      |
| parcourt un tableau, son indice utilisé ailleurs aussi                         | 11      |

La plupart sont une boucle que TypeScript écrit de la même façon, à la lettre près : un intervalle n’enlève rien qui manque à un développeur TypeScript, et doit gagner sa place par ses seuls jetons. Les 84 qui remplissent un tableau sont un appel en TypeScript, `new Array(n).fill(0)` ou `Array.from({ length: n }, (_, i) => …)`, et en Peras une boucle dont le tableau grandit en chemin. Une flèche avec un indice, `xs.map((x, i) => …)`, est E0214 aujourd’hui ; les boucles ci-dessus ne peuvent pas compter les programmes qui y ont renoncé.

## Les options

Trois parties, chacune atterrissant ou non sans les autres.

**L’indice d’une flèche.** **i0**, aujourd’hui : une boucle comptée. **i1**, celle de JavaScript : la flèche donnée à `map`, `filter`, `find`, `findIndex`, `some` et `every` peut prendre un second paramètre, l’indice, un `i32`. Une flèche à un paramètre compile comme aujourd’hui, à l’octet près.

**Un tableau rempli d’un coup.** **f0**, aujourd’hui : un tableau vide et une boucle de `push`. Puis, chacune avec sa place prise une fois :

- **f1** : `Array.fill(n, value)`, une copie de la valeur à chaque place, et `Array.from(n, (i) => …)`, une valeur tirée de l’indice ;
- **f2**, l’écriture même de JavaScript : `new Array(n).fill(value)` et `Array.from({ length: n }, (_, i) => …)`, lues d’un bloc, ni `new` ni `{ length: n }` ne voulant rien dire ailleurs.

Une longueur sous zéro arrête le programme, comme le fait un indice hors limites.

**Un intervalle.** **r0**, aujourd’hui : la boucle comptée. Les deux autres seulement après `of`, leur fin exclue, `i` une constante du tour, leurs bornes calculées une fois :

- **r1** : `for (const i of range(a, b))`, ou `range(b)` depuis 0, `range` laissé à un programme qui a le sien ;
- **r2** : `for (const i of a..b)`.

N’en font pas partie : un pas (20 boucles sur 731) et le compte à rebours (2), laissés à la boucle comptée ; un intervalle gardé dans une variable ou donné à `map` ; `xs.entries()`, qui demande une paire défaite dans une déclaration, une décision à elle seule.

## Les programmes

Du TypeScript écrit comme un développeur l’écrit, puis Peras sous chaque option, un million d’éléments là où il faut une taille :

- **P1**, l’indice : un prix pondéré par son rang, `map` ; le premier élément égal à son indice, `findIndex` ; une ligne sur trois gardée, `filter`.
- **P2**, une même valeur : une grille de zéros, `f64`, puis autant de `true`, le début d’un crible.
- **P3**, tirée de l’indice : une table de carrés modulo 97, et 100 000 chaînes, `` `k${i}` ``.
- **P4**, petits tableaux : 100 000 lignes de 16 zéros, chacune créée et sommée. Ici, créer le tableau coûte plus que le remplir.
- **P5**, les intervalles : un produit de deux matrices de 200 par 200, trois boucles, et une somme sur un triangle, `j` de `i` à `n`.

## Les critères

Rapports de temps dans un même processus, 3 passages de 21 tours, ordre alterné, intervalles à 95 %, TypeScript et chaque référence chronométrés deux fois (A/A) ; chaque module, gérés compris, construit pour la production, le script échouant si l’un de ceux qu’il chronomètre vérifie une opération entière (M084). « Au plus » s’entend de la borne haute de l’intervalle ; là où l’A/A d’un module s’étale plus que la marge de la borne, le critère y est indéterminé et se mesure de nouveau avec plus de tours, il n’est pas tenu.

- **K1, juste.** Chaque programme donne le résultat de TypeScript en débogage, en production, en géré et par le générateur Rust ; le test différentiel tire les nouvelles formes, 2 000 graines, et échoue quand l’une est cassée exprès ; aucun bloc ne reste vivant.
- **K2, facilité.** Sur ses programmes, l’option change moins de jetons du TypeScript que l’écriture d’aujourd’hui. Entre f1 et f2, et entre r1 et r2, celle qui en change le moins.
- **K3, rapide dans un module possédé.** i1 sur P1 et r1 ou r2 sur P5 : au plus 1,05 du temps de la boucle comptée. f1 ou f2 sur P2, P3 et P4 : au plus 1,00 de celui de f0.
- **K4, rapide dans un module géré.** Les mêmes bornes contre l’écriture gérée d’aujourd’hui, et au plus 1,25 du temps de TypeScript.
- **K5, octets.** Le module de P5 par un intervalle n’est pas plus gros que par la boucle comptée ; ceux de P1 à P4 au plus 5 % plus gros que ceux d’aujourd’hui.
- **K6, aucune régression.** Aucun module comparé ne change ; le compilateur prend au plus 1,05 de son temps ; son budget est de 4 Kio pour chaque partie. Les dernières parties construites pesaient 3 224 (0086), 3 720 et 3 512 (0087).

**Le choix.** Une partie atterrit avec l’option que K2 désigne, sur K1 à K6 ; avec l’autre si celle-là seule manque l’un d’eux ; sinon pas du tout. Ce qui n’atterrit pas quitte le compilateur, et son diagnostic dit quoi écrire à la place.

## Les prototypes, et une borne corrigée avant la mesure (2026-12-23)

Les deux écritures d’un tableau rempli donnent le même module, à l’octet près, et les deux intervalles aussi : une seule est chronométrée pour les deux. Un regard, sept tours, pas une mesure, a changé deux choses dans les prototypes, toutes deux dans les modules gérés : une flèche qui prend l’indice est écrite comme la boucle elle-même, puisque le `findIndex` du moteur l’appelait à chaque élément en trois fois le temps ; et un tableau d’au plus 64 places est rempli par une boucle, plus rapide là que le `fill` du moteur.

Il a aussi montré une borne impossible à juger. Sur les chaînes de P3, le travail est de créer les chaînes, le même dans f0 et f2 : « au plus 1,00 » ne laisse aucune marge à un module contre lui-même (M054). **Enregistré maintenant, le regard connu : sur les seules chaînes de P3, au plus 1,05**, comme pour les boucles de P1 et P5. Toutes les autres bornes restent.

## Le premier passage, et ce qui est reconstruit (2026-12-23)

À `f560359`, [le premier passage](../../../bench/ranges/first/RESULTS.md), 21 tours en 3 passages :

- **L’intervalle n’atterrit pas.** K2 : sur P5, r1 change 72 jetons du TypeScript et r2 67, là où la boucle comptée en change 22, étant celle de TypeScript à ses conversions près. Il n’est pas plus rapide non plus, 0,998 et 1,000 du temps de la boucle. Il s’écrivait avec moins de jetons, 153 et 151 contre 176, ce que K2 ne compte pas : un lecteur de TypeScript l’apprend, celui qui l’écrit gagne trois jetons par boucle. Il pesait environ 3 800 octets. Hors du compilateur ; `range(…)` est E0200, son correctif la boucle comptée.
- **f2 est l’écriture d’un tableau rempli** : 83 jetons changés, f1 110, aujourd’hui 186. f1 s’en va ; `Array.fill` est E0200, son correctif f2.
- **i1 manque K4 sur `findIndex`** seul, 1,228 (1,138 à 1,301) du temps de la boucle comptée dans un module géré, là où 1,05 au plus était enregistré. La boucle écrite pour elle lisait la longueur une fois, avant ; un moteur qui voit `i < xs.length` retire la vérification de `xs[i]`.
- **Deux indéterminés**, leur A/A plus large que la marge : les chaînes de P3 dans un module possédé, 1,003 (0,986 à 1,052), et P4 dans un module géré, 0,999 (0,943 à 1,012).

**Enregistré maintenant, avant le second passage**, 63 tours en 3 passages pour les deux indéterminés : la boucle de i1 lit la longueur à chaque tour quand sa flèche n’appelle rien, et compte par `(i + 1) | 0`, ce qu’un regard a montré être tout l’écart ; et un tableau rempli d’au plus 16 places, leur nombre et leur valeur écrits dans le programme, est écrit en toutes lettres, `[0, 0, 0, 0]`. Un gain n’est pas une option enregistrée, seulement du code partagé : la boucle de `map` et celle qui remplit un tableau n’en font qu’une. Chaque critère reste.

**Le second passage**, à `fcd1566` ([ses tableaux](../../../bench/ranges/second/RESULTS.md)), tient toutes les bornes dans les modules gérés et en laisse deux indéterminées dans les possédés : le module d’aujourd’hui contre lui-même donne 1,204 sur `findIndex` et 1,043 sur les chaînes, celui chargé le premier étant le plus rapide (M061). **Enregistré maintenant** : 8 passages de 21 tours, chaque version rechargée à chaque passage, en partant d’une autre ; les critères tels quels.

**Le troisième passage**, à `93443a6` ([ses tableaux](../../../bench/ranges/third/RESULTS.md)), laisse une borne manquée : `findIndex` dans un module possédé, 1,112 (1,079 à 1,162) du temps de la boucle comptée, 1,05 au plus étant enregistré ; un module contre lui-même, 1,033 (1,014 à 1,050). Les chaînes donnent 1,043 (1,031 à 1,068) là où le module contre lui-même donne 1,044 (1,026 à 1,065) : aucune différence montrée, la borne indéterminée. Un regard, 20 instances de chaque boucle seule, a trouvé que la longueur lue une fois, avant la boucle, coûte 8 à 11 % de plus que la longueur lue à chaque tour. **Enregistré maintenant** : dans un module possédé aussi, la boucle d’une flèche qui prend l’indice lit la longueur à chaque tour ; 12 passages de 21 tours ; rien d’autre ne change.

## Le quatrième passage : ce que dit la règle (2026-12-23)

À `3a3f950`, 12 passages de 21 tours, chaque version rechargée à chacun ([tableaux](../../../bench/ranges/RESULTS.md)) ; i1 et f2 sur l’écriture d’aujourd’hui, et sur TypeScript :

|          | possédé / aujourd’hui | possédé / TypeScript | géré / aujourd’hui    | géré / TypeScript |
| -------- | --------------------- | -------------------- | --------------------- | ----------------- |
| weighted | 0,712 (0,706 à 0,717) | 0,145                | 0,854 (0,835 à 0,866) | 0,539             |
| fixed    | 1,090 (1,057 à 1,108) | 0,287                | 0,957 (0,926 à 0,984) | 0,264             |
| third    | 1,026 (1,016 à 1,034) | 0,205                | 0,909 (0,889 à 0,924) | 0,654             |
| zeros    | 0,684 (0,682 à 0,689) | 0,864                | 0,261 (0,252 à 0,267) | 0,987             |
| flags    | 0,796 (0,792 à 0,798) | 0,723                | 0,286 (0,273 à 0,303) | 0,993             |
| squares  | 0,798 (0,795 à 0,802) | 0,070                | 0,514 (0,505 à 0,520) | 0,194             |
| names    | 1,039 (1,031 à 1,059) | 1,215                | 0,841 (0,829 à 0,849) | 0,603             |
| small    | 0,554 (0,551 à 0,556) | 0,740                | 0,736 (0,728 à 0,741) | 0,522             |

- **K1, juste : tenu** en débogage, en production et en géré, par les programmes, `filled.test.ts`, `arrow-index.test.ts` et 2 000 graines du test différentiel. Par le générateur Rust, la question ne se pose pas : il ne compile aucun tableau.
- **K2, facilité : tenu.** L’indice change 29 jetons là où aujourd’hui en change 138 ; f2 83 là où aujourd’hui en change 186.
- **K3, rapide dans un module possédé : manqué sur un programme de chaque partie.** `findIndex`, 1,090 (1,057 à 1,108), 1,05 au plus étant enregistré ; les chaînes, 1,039 (1,031 à 1,059), 1,05 au plus. Un module contre lui-même y donne 0,993 et 1,021. Les six autres sont tenus, de 0,554 à 1,026.
- **K4, rapide dans un module géré : tenu sur les huit**, 0,261 à 0,957 du temps d’aujourd’hui et 0,194 à 0,993 de celui de TypeScript.
- **K5, octets : tenu**, au plus 1,002 du module d’aujourd’hui.
- **K6, aucune régression : tenu.** Aucun des 497 modules comparés n’a changé ; le compilateur prend 1,009 (0,969 à 1,133) de son temps, 0,994 (0,964 à 1,036) avant le dernier changement, et pèse 8 128 octets de plus, les deux parties ensemble sous leurs 8 Kio (F383).

**Selon la règle enregistrée, aucune des deux parties n’atterrit** : chacune manque K3 sur un programme, l’indice de 5,8 points à la borne haute de son intervalle, les tableaux remplis de 0,9. La mesure n’est pas refaite jusqu’à ce qu’elle passe. Les prototypes restent sur leur branche, et le propriétaire doit dire si les deux atterrissent avec ces deux manques en constat ouvert, comme j1w (décision 0067), ou s’en vont.

**La parole du propriétaire, le même jour** : « Oui, garde les deux et note les écarts ». i1 et f2 atterrissent, un écart à la règle enregistrée ; les deux manques sont le constat F386.
