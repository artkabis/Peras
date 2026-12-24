# 0085 : Des constantes et du hasard à graine

[English version](../../en/decisions/0085-constants-and-seeded-random.md)

_Statut : protocole enregistré le 2026-12-23, avant toute mesure. **Atterrie le même jour selon sa règle : n1, les constantes de JavaScript, et r1 avec g2, le paquet `random-peras` sur sfc32** ; les bornes des entiers de n2 manquent K2 et quittent le compilateur ; r2 n’a pas été nécessaire. Demandé par le propriétaire le même jour (« commence par les nombres »), premier point de l’inventaire de la phase 3 (idée I071). Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression ; si rien ne l’est, la décision le dit et rien n’atterrit._

## Contexte

- **Les constantes.** `Math.PI` et `Math.E` compilent (décision 0035). `Infinity`, `NaN`, `Math.SQRT2` et ses semblables, `Number.EPSILON` et ses semblables, un test de NaN et les bornes d’un type entier, non. Une recherche du plus petit part de `1000000.0` dans le guide des collections lui-même, une réponse fausse le jour où un prix est plus haut.
- **Un défaut trouvé en chemin** (constat F374) : `const TAU: f64 = 2.0 * Math.PI;` en tête de module est refusé par E0233, « doit être connue à la compilation », alors qu’elle l’est.
- **Le hasard.** Un module n’en tire aucun. 36 des 542 fichiers Peras du dépôt portent un générateur écrit à la main, chaque version d’un benchmark comptée, presque tous la même congruence, `seed * 1103515245 + 12345`, dont les bits bas se répètent vite. Un programme qui se rejoue, un jeu, un test ou une simulation, a besoin d’une graine, que `Math.random()` ne prend pas.

## Ce qu’un utilisateur a sans elle

`1.0 / 0.0`, `x != x` et `-2147483648` écrits à la main ; un générateur copié ailleurs, de qualité inconnue.

## Les options

**Les constantes**

- **n0, aujourd’hui.**
- **n1, les noms de JavaScript.** `Infinity` et `NaN`, typés comme un littéral, donc un `f32` là où il en faut un ; `Math.LN2`, `LN10`, `LOG2E`, `LOG10E`, `SQRT2`, `SQRT1_2` ; `Number.EPSILON`, `MAX_VALUE`, `MIN_VALUE`, `MAX_SAFE_INTEGER`, `MIN_SAFE_INTEGER`, chacun un `f64` ; les tests `x.isNaN()` et `x.isFinite()`, aussi écrits `Number.isNaN(x)` et `Number.isFinite(x)`. Chacune peut être la valeur d’une `const` de module.
- **n2, n1 et les bornes de chaque type entier**, `i32.MAX`, `u8.MIN`, pour lesquelles JavaScript n’a pas de nom.

**Le hasard à graine**

- **r0, aujourd’hui** : un générateur écrit dans le programme.
- **r1, un paquet de ce dépôt**, `random-peras`, écrit en Peras comme `framebuffer-peras` : `Random.new(seed)`, `next()` un `f64` de 0 à 1, `below(n)` un `i32`. Aucun octet dans le compilateur, ni dans un module qui ne l’importe pas. Son générateur est l’un de trois, chacun sur des entiers de 32 bits, ceux de 64 étant des `BigInt` dans un module géré : **g1** mulberry32 (32 bits d’état), **g2** sfc32 (128), **g3** xoshiro128** (128).
- **r2, un type du compilateur**, `Random`. Son code serait celui de r1, mis en ligne comme lui : il ne peut pas être plus rapide. Il n’est construit que si r1 manque K6 ou K7.
- **Pas une option** : `Math.random()` de la page, qui ne prend pas de graine.

## Le budget en octets

Un squelette de n2, les deux modes et les tests compris, a été construit et pesé avant ce protocole : le compilateur grandit de 4 896 octets (5 379 048 à 5 383 944), par paliers des pages de l’éditeur de liens. Budgets : **n1 4 Kio, n2 6 Kio, r1 aucun**. Le squelette a été essayé à la main sur une douzaine de constantes ; aucune option n’a été chronométrée.

## Les programmes

- **C1**, le plus petit d’un tableau ; **C2**, le plus grand `i32` d’un tableau qui peut être tout négatif ; **C3**, la moyenne de mesures, les NaN écartés ; **C4**, une onde, son `TAU` une constante de module.
- **R1**, 10⁶ tirages sommés ; **R2**, un mélange de 10⁵ nombres ; **R3**, π par 10⁶ points.

Chacun est d’abord écrit en TypeScript, puis porté sous chaque option.

## Ce qui est mesuré

- **La justesse** : les bits de chaque constante contre ceux de JavaScript, en possédé (debug et production), en géré et par le générateur Rust ; chaque générateur contre le même en TypeScript, 10⁶ tirages pour cinq graines (0, 1, 42, 2³¹, 2³² − 1).
- **L’aisance** : les lexèmes changés depuis le TypeScript, les lignes, les erreurs rencontrées.
- **La qualité**, par un programme de ce dépôt, sur 2²⁴ tirages et cinq graines : le khi-deux de chacun des quatre octets ; des paires du bit le plus bas ; du premier tirage de 65 536 graines successives. Aucune batterie extérieure n’est lancée (PractRand et TestU01 sont en C et C++) : leurs résultats publiés sont cités, pas revendiqués.
- **La vitesse** : R1 à R3, le paquet contre le même générateur écrit dans le programme, dans un seul processus, l’ordre alterné, 21 tours en trois passages, l’A/A à côté ; puis g1, g2 et g3 entre eux.
- **Les octets** : les modules, le compilateur, `check-regression`.

## Les critères

1. **K1, juste (bloquant).** Chaque constante et chaque tirage égaux, dans chaque mode.
2. **K2, plus près de TypeScript.** C1 à C4 changent moins de lexèmes que sous n0 ; pour n2 sur n1, C2 seul.
3. **K3, pas de régression.** Tout module qui n’en utilise rien est identique ; le compilateur pas plus lent (au plus 1,05), dans son budget.
4. **K4, un message.** Une constante qui n’existe pas, `Number.MAX_INT` ou `i32.MAXIMUM`, est refusée, et jamais lue comme autre chose.
5. **K5, la qualité.** Aucun test d’un générateur sous p = 10⁻⁶.
6. **K6, un paquet ne coûte pas de temps.** Au plus 1,05 du générateur dans le programme, borne haute.
7. **K7, ni de poids.** Au plus 500 octets de plus que le module qui porte son générateur.

**Le choix.** Les constantes : n2 si elle tient K1 à K4, sinon n1. Le générateur : parmi ceux qui tiennent K1 et K5, le plus rapide ; quand deux sont dans l’A/A l’un de l’autre, le plus grand état.

## Ce que cela ne peut pas montrer, dit maintenant

- `next()` porte 32 bits de hasard, là où `Math.random()` en a 52 ou 53. `below(n)` est `next()` fois `n`, arrondi vers le bas : certaines valeurs sortent plus souvent que d’autres, d’au plus `n` sur 2³².
- Aucun de ces générateurs ne sert aux secrets : un mot de passe ou un jeton prend `crypto.getRandomValues`.
- Les tests de qualité sont peu nombreux ; les passer ne montre aucun des défauts qu’ils cherchent, pas qu’il n’y en a pas.

### La mesure construite, et ses écarts au protocole, dits avant de chronométrer une option (2026-12-23)

`bench/seeded/` contient le TypeScript, les portages sous n0, n1 et n2, les trois générateurs comme un paquet les tiendrait et les programmes R1 à R3 ; `scripts/bench-seeded.mjs` les mesure.

- **Les générateurs ne portent pas `@frame`.** L’attribut est refusé dans un module géré (E0243) : un paquet qui le porte ne sert qu’aux modules possédés. Sans lui, le même texte compile dans les deux modes, et une fonction `@frame` peut toujours l’appeler : le compilateur prouve la règle à travers les appels.
- **Un module géré n’importe pas encore de paquet de Peras** ([modules](../guide/modules.md)) : le générateur y est un fichier du programme. Les passages gérés de K1 sont faits ainsi. Fait depuis, pour les deux moitiés d’un paquet ([décision 0091](0091-packages-in-managed-modules.md)).
- **K2 parle déjà contre n2**, vu en vérifiant le script : `i32.MIN` change plus de lexèmes que `-2147483648`. Le critère reste comme enregistré.
- **Un premier passage a été fait à `d065c6d`** sous un nom qui appartenait à un autre benchmark (constat M083) ; il n’est pas gardé, et la mesure est refaite au commit qui la nomme.

### Les options, mesurées (2026-12-23)

À `afb878b`, sur le Xeon de la session (4 cœurs), Node 24 ; trois passages de 21 tours dans `bench/seeded/results.json`, les tableaux dans [RESULTS.md](../../../bench/seeded/RESULTS.md).

| Lexèmes changés | C1  | C2  | C3  | C4  | Total |
| --------------- | --- | --- | --- | --- | ----- |
| n0              | 9   | 7   | 14  | 9   | 39    |
| n1              | 6   | 7   | 9   | 4   | 26    |
| n2              | 6   | 9   | 9   | 4   | 28    |

| Temps sur celui de g1, importé | R1, somme             | R2, mélange           | R3, pi                |
| ------------------------------ | --------------------- | --------------------- | --------------------- |
| g1 sur lui-même (A/A)          | 1,002 (0,995 à 1,007) | 1,000 (0,977 à 1,018) | 1,001 (0,999 à 1,003) |
| g2, sfc32                      | 0,749 (0,747 à 0,753) | 1,010 (0,986 à 1,028) | 0,752 (0,750 à 0,754) |
| g3, xoshiro128**               | 0,861 (0,855 à 0,865) | 1,138 (1,123 à 1,152) | 0,813 (0,812 à 0,817) |

- **K1, juste : tenu.** C1 à C4 égalent TypeScript dans chaque mode ; 5 000 000 de tirages de chaque générateur égalent son TypeScript, en debug, en production et en géré ; les constantes une à une dans `constants.test.ts`, et par le générateur Rust, qui écrivait `inf` et `NaN` tels quels et ne compilait pas : corrigé.
- **K2, plus près de TypeScript : tenu par n1** (26 lexèmes changés pour 39), **manqué par n2** : `i32.MIN` en change deux de plus que `-2147483648`.
- **K3, pas de régression : tenu.** 479 modules comparés à `bd8f3dc`, aucun plus gros, plus petit ou changé ; le temps du compilateur 0,995 (0,883 à 1,145) ; sa taille 3 992 octets de plus, dans les 4 Kio de n1 (constat F375).
- **K4, un message : tenu.** `Number.MAX_INT`, `i32.MAX`, `Math.TAU` et `f64.MAX` sont refusés, par E0200 sur le nom du propriétaire.
- **K5, la qualité : tenu par les trois.** Le plus petit p de tous est 0,0017 (g2, son troisième octet, une graine sur cinq), parmi 78 tests.
- **K6, pas de temps : tenu par les trois.** Importé sur écrit dans le programme, la plus haute borne haute est 1,012.
- **K7, pas de poids : tenu.** Les deux modules ont le même nombre d’octets.

**Le choix, selon la règle enregistrée.** Les constantes : n1. Le générateur : g2, le plus rapide sur R1 et R3, dans l’A/A de g1 sur R2, et avec le plus grand état. r2, un type du compilateur, n’est pas construit : r1 ne manque ni K6 ni K7.

### Ce qu’elle laisse ouvert

- **Les bornes des entiers n’ont pas de nom.** n2 a perdu sur les lexèmes seuls ; si `i32.MIN` se lit mieux que `-2147483648`, aucun critère ne l’a demandé. Son code est à `afb878b` ; il coûterait au compilateur environ 1 150 octets.
- Un module géré ne peut pas importer le paquet, comme aucun paquet de Peras.
- Un nombre non signé rendu par le générateur Rust est lu comme signé (constat F376), trouvé par les constantes de n2.
