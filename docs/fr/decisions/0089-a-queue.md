# Décision 0089 : une file

[English version](../../en/decisions/0089-a-queue.md)

_Statut : protocole enregistré le 2026-12-23, avant tout prototype et toute mesure. Quatrième point de l’inventaire de la phase 3 (idée I071), dans l’ordre pris par le propriétaire. Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression ; si rien ne l’est, la décision le dit et rien n’atterrit._

## Contexte

La feuille de route nomme un type, `Deque<T>` ; un développeur TypeScript n’en a pas, et écrit un tableau : `queue.push(x)`, puis `queue.shift()`. En Peras, `shift` et `unshift` sont E0215, et une file s’écrit à la main : un indice qui avance sur un tableau jamais raccourci, ou un anneau.

Celle de JavaScript cache un piège. Un regard, pas une mesure, sur V8, une file gardée à longueur constante, en nanosecondes pour un `push` et un `shift` :

| Longueur | `shift` | un anneau à la main | un indice qui avance, le tableau coupé de temps en temps |
| -------- | ------- | ------------------- | -------------------------------------------------------- |
| 100      | 14      | 4                   | 5                                                        |
| 10 000   | 43      | 5                   | 8                                                        |
| 40 000   | 5 788   | 10                  | 25                                                       |
| 100 000  | 14 537  | 21                  | 57                                                       |

Un tableau de Peras est un en-tête de 16 octets, sa longueur, sa capacité, l’adresse de ses éléments et leur taille avec quelques drapeaux, et ses éléments dans un bloc à eux, ou après l’en-tête quand il est petit. L’adresse des éléments est ce qui les libère : elle ne peut pas simplement avancer.

## Les options

- **d0, aujourd’hui** : un anneau à la main, une puissance de deux de places, une tête et un compte ; écrit aussi bien qu’il peut l’être.
- **d1, les noms de JavaScript, les éléments déplacés** : `xs.shift(): Option<T>` et `xs.unshift(x)` sur tout tableau ; chacun déplace d’une place les éléments qui restent, `memory.copy` dans un module possédé, celui du moteur dans un module géré.
- **d2, les noms de d1, les éléments rarement déplacés** : `shift` compte les places laissées vides devant et ne déplace les éléments que quand elles sont aussi nombreuses que les éléments qui restent, si bien que chacun est déplacé une fois en moyenne. Dans un module possédé, le compte est gardé dans les bits libres de la taille de l’en-tête, lus par les fonctions qui agrandissent et libèrent un tableau ; dans un module géré, une file que seule la fonction voit, un `let` local dont chaque usage est `push`, `shift`, `length` ou `[i]`, est écrite avec un indice à côté, toute autre garde le `shift` du moteur.
- **d3, un type `Deque<T>`** : un anneau, avec `pushBack`, `popFront`, `pushFront`, `popBack`, `length` et `[i]`. Un type de plus dans le vérificateur, l’abaissement, les deux générateurs et ce qui passe à JavaScript. Construit seulement si d1 et d2 manquent toutes deux K3.

`splice` n’en fait pas partie.

## Les programmes

- **D1, un parcours en largeur** sur une grille de 1 000 par 1 000 avec des murs, sa file de cases.
- **D2, une fenêtre glissante** : un million d’échantillons, les 120 derniers gardés, leur moyenne.
- **D3, une longue file** : 100 000 en attente, un million servis et un million de plus.
- **D4, une file de chaînes** : 10 000 mots en attente, 300 000 servis.
- **D5, un historique** : `unshift` de 300 000 entrées, 100 gardées par `pop`.

## Les critères

Ceux de la décision 0088, corrigés par ce qu’elle a appris : rapports de temps dans un même processus, 8 passages de 21 tours, chaque version rechargée à chaque passage en partant d’une autre (M061), intervalles à 95 %, constructions de production, TypeScript et d0 chronométrés deux fois. « Au plus » s’entend de la borne haute de l’intervalle ; là où le module contre lui-même s’étale au-delà de la marge de la borne, elle est indéterminée et c’est dit.

- **K1, juste.** Chaque programme donne le résultat de TypeScript en débogage, en production et en géré ; `shift` et `unshift` contre ceux de JavaScript sur 100 000 tirages d’opérations depuis une graine, `push`, `pop`, `[i] =`, `copy`, `slice`, `sort`, `concat` et l’agrandissement parmi elles, sur des nombres de chaque taille, des chaînes et des structures ; aucun bloc laissé ; le test différentiel les tire et échoue quand l’une est cassée exprès.
- **K2, facilité.** Sur les cinq programmes, moins de jetons du TypeScript changés que par d0.
- **K3, rapide dans un module possédé.** Sur chaque programme, au plus 1,50 du temps de d0, un anneau fait pour lui, et au plus 1,00 de celui de TypeScript.
- **K4, rapide dans un module géré.** Sur chaque programme, au plus 1,10 du temps de TypeScript ; pour d2, sur D3, au plus 0,10.
- **K5, mémoire.** Une file à longueur constante garde au plus trois fois la place de ses éléments, après un million d’opérations comme après mille.
- **K6, aucune régression.** Un module qui n’appelle ni `shift` ni `unshift` est identique à l’octet près, sauf pour les fonctions du runtime que d2 change, qui l’agrandissent d’au plus 64 octets et ne ralentissent aucun programme de `scripts/ab-data.mjs`, au plus 1,02 ; le compilateur prend au plus 1,05 de son temps ; son budget est de 4 Kio pour d1, de 6 Kio pour d2, celle-ci comprise. Les deux parties de la décision 0088 pesaient 8 128.

**Le choix.** d2 si elle tient K1 à K6 ; sinon d1 si elle les tient ; sinon d3 est construite et jugée par les mêmes critères ; sinon rien n’atterrit, et le diagnostic de `shift` montre l’indice qui avance.

## Ce qui est construit, et ce qui change avant la mesure (2026-12-23)

**d1** est le compilateur de `3208bf2`, 3 928 octets. **d2** lui en ajoute 2 208, 6 136 en tout, et 31 octets au module d’un programme qui utilise le tas. Quatre écarts, enregistrés avant toute mesure mais après des regards :

- Dans un module possédé, `shift` laisse sa place vide et les éléments ne descendent que quand il ne reste plus de place à la fin et qu’un quart de leur nombre est vide : autant qu’eux, la règle d’abord écrite, laissait une longue file agrandir son tableau à la place. `unshift` laisse toute la place qu’il y a avant les éléments, et en prend une à chaque fois.
- Dans un module géré, la file est un objet du module, `$Queue`, avec `push`, `shift` et `length`, si bien que le reste du code s’écrit comme avant ; un local lu par `[i]` garde le tableau du moteur.
- **D3 fait 10 000 tours, pas un million** : à quelque 15 µs chacun, un tour de mesure de TypeScript durerait 15 secondes (M055).
- **Le plancher de d3 est mesuré avant que d3 soit construite** (M041) : un anneau comme type à lui, écrit en Peras avec ses méthodes, `bench/queue/floor.peras`, sur D2 et D5, les deux programmes où un regard met d2 au-delà de K3. Si le plancher y manque K3 aussi, d3 n’est pas construite.
