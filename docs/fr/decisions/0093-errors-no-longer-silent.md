# 0093 : Trois erreurs qui ne se taisent plus

_Version anglaise : [../../en/decisions/0093-errors-no-longer-silent.md](../../en/decisions/0093-errors-no-longer-silent.md)._

_Statut : atterrie le 28 décembre 2026, par sa règle : a1, b1 et c2, tous les critères tenus à la troisième passe ([compte rendu](#compte-rendu)). Protocole enregistré le même jour, avant toute mesure ; demandé par le propriétaire (« Oui, commence par les trois bugs »). Trois constats, F319, F326 et F331, dont chacun demandait une mesure avant d’être fermé ; le second change une ligne de la [décision 0024](0024-integer-types.md), qui demandait pour cela une décision à part. Selon la règle du propriétaire du 17 novembre 2026, ce qui atterrit doit être une amélioration, jamais une régression._

## Contexte

Trois choses vont mal dans un module sans qu’un mot soit dit :

- **Un appel arrêté par une erreur garde ce qu’il avait fait (F319).** `fail(5)` fait un tableau, lit au-delà de sa fin et lève une `RangeError`. La page l’attrape et continue ; le tableau reste, un de plus à chaque appel.
- **Un nombre que son type ne peut pas contenir est pris quand même (F326).** `id(3e9)`, où `id` prend un `i32`, lit -1294967296 ; `id(1.5)` lit 1 ; un champ absent lit 0. La décision 0024 l’avait choisi, comme fait un tableau typé, et avait écarté le contrôle de ce que donne JavaScript : « si on le veut, cela devrait venir pour tous les types entiers à la fois, dans sa propre décision ».
- **Une lecture dans un bloc libéré donne ce que la libération a écrit dessus (F331).** L’allocateur de débogage attrape une seconde libération, une écriture après la libération, une écriture au-delà de la fin, une fuite ; pas une lecture. Seule une faute du compilateur en produit une : le vérificateur des libérations est là pour la refuser.

Une quatrième a été trouvée en chemin et se corrige avec elles, sans option à choisir : une fonction ou un paramètre nommé par un mot que JavaScript garde, `delete` ou `new`, donnait un fichier qu’aucun moteur ne lit (F400).

## Options

**A, un appel qu’une erreur arrête.**

- **a0** : aujourd’hui, ses blocs restent.
- **a1** : le chargeur les rend. Une fonction qui peut laisser un bloc est appelée dans un `try` ; quand une erreur l’arrête, le chargeur attend la fin de l’appel, puis libère tous les blocs vivants sauf ceux que la page tient par un `PerasArray` et ceux des variables du module.
- **a2** : un module qu’une erreur a arrêté refuse tout appel suivant, comme après une erreur de mémoire. Non construite : une page qui attrape une erreur et continue marche aujourd’hui, et ne marcherait plus.

**B, une valeur que son type ne peut pas contenir**, dans les deux modes.

- **b0** : aujourd’hui, prise comme la prend un tableau typé dans un module owned, et telle quelle dans un module managé.
- **b1** : refusée dans un build de débogage, son chemin nommé : « `rows[1].count` vaut 0.1, que `i32` ne peut pas contenir ». Un build de production fait comme aujourd’hui. C’est la règle qu’un dépassement suit déjà ([décision 0011](0011-what-to-build-next.md)) : arrêté en débogage, bouclé en production.
- **b2** : refusée dans les deux builds.

Un tableau typé est pris tel quel dans toutes les options : ses éléments ont déjà une largeur, et une page qui donne des pixels dans un `Uint32Array` parle de leurs bits.

**C, une lecture dans un bloc libéré**, dans un build de débogage.

- **c0** : aujourd’hui.
- **c1** : chaque lecture du module et de son runtime regarde d’abord si le bloc a été libéré.
- **c2** : seules les lectures d’un en-tête le font : la longueur d’un tampon, l’adresse de ses données, une case d’une fermeture. Tout usage d’un bloc en lit d’abord un. Ce qu’elle manque : un élément lu par une adresse prise avant la libération et gardée, ce que le code écrit par perasc ne fait jamais, et les fonctions de son runtime rarement.

## Écrit avant ce protocole

a1, b1 et c2 ont été écrites d’abord, pour les peser (M069) ; des coups d’œil ont été jetés avec elles, qui ne décident rien. c1, un appel à l’allocateur avant chaque lecture, prenait 4,84 fois le temps d’aujourd’hui sur `nbody`. La première c2, le même appel avant les seules lectures d’un en-tête, 1,49 au même endroit, mais 2,38 sur la main des deux infinis, dont la page a un test de vitesse, en build de débogage : il échouait. c2 telle qu’elle est regarde le mot là où il vient d’être lu, et n’appelle que sur la marque : 1,00 et 1,14. Le compilateur a grossi de 4 784 octets pour a1, 8 384 pour b1, 4 200 pour c2 et 2 032 pour les noms de F400, moins 400 pour deux messages que le chargeur de production ne porte plus.

## Budgets

Pour le compilateur : 5 Kio pour a1, 9 Kio pour b1, 4,5 Kio pour c2, 2,5 Kio pour les noms ; 19 Kio pour les quatre.

## Ce qui est mesuré

`scripts/bench-errors.mjs`, sur cette machine, chaque compilateur nommé par son commit, en trois passes, chacune dans son processus ; 21 tours par passe, l’ordre des versions tourné à chaque tour, huit tours de mise en chauffe non comptés ; la version d’aujourd’hui chargée deux fois, comme contrôle A/A ; les résultats de chaque version comparés avant de prendre un temps. Intervalles à 95 % par [`scripts/stats.mjs`](../../../scripts/stats.mjs).

1. **Production, a1 face à a0** : `tiny`, le plus petit appel qui fait un bloc ; `piece`, un texte coupé et recollé ; `words`, des noyaux du navigateur ; `render`, le Markdown de Mnemosyne.
2. **Débogage, le tout face à aujourd’hui** : sept des noyaux du navigateur, le huitième, `add`, ne chronométrant qu’un appel ; `render` ; la main des deux infinis ; une image de la caverne et de l’étang aux lanternes. c1 à côté de c2.
3. **Ce que b coûte à un appel** : `id` (un nombre), `count` (une structure de quatre champs), `counts` (un millier d’entre elles), `sum` (une liste de 100 000 nombres), b1 en débogage, b2 en production.

## Critères

- **K1, juste.** Le cas de chaque constat a un test qui échoue avant et passe après, sur les deux allocateurs, et dans les deux modes pour b. c est testée par un module dont la libération est écrite une instruction trop tôt.
- **K2, une production pas plus lente.** Le temps d’a1 sur `piece`, `words` et `render` au plus 1,05 fois celui d’a0, borne haute de l’intervalle comprise ; sur `tiny`, au plus 10 ns de plus par appel.
- **K3, une production pas plus lourde là où rien n’est demandé.** Un module dont les appels ne laissent aucun bloc garde son `.wasm` à l’octet près, et son chargeur ne grossit pas. Ailleurs, au plus 1 Kio de chargeur en plus, 400 octets une fois compressé, et 128 octets de `.wasm`.
- **K4, un build de débogage avec lequel on peut travailler.** Le tout face au build de débogage d’aujourd’hui : au plus 1,10 sur le programme médian, au plus 1,5 sur le pire, borne haute de son intervalle comprise. Aucun chiffre de la littérature ne dit combien un build de débogage peut être lent : ceux-ci sont au propriétaire de changer, choisis pour qu’une page qui tient son rythme en débogage le tienne encore. Un appel auquel on donne des nombres, en débogage : au plus 1 µs de plus pour `id` et `count`, 5 ms pour les 100 000 nombres de `sum`, un tiers d’image.
- **K5, le compilateur.** Dans les budgets ; son temps au plus 1,05 (`check-regression`).

## Règle du verdict

- a1 atterrit si K1, K2 et K3 tiennent ; sinon F319 reste ouvert, avec ses chiffres.
- b1 atterrit si K1 et K4 tiennent. b2 alourdit tout chargeur qui prend un nombre : selon la règle de non-régression, elle n’atterrit pas d’elle-même, quel que soit son coût en temps. Ses chiffres sont donnés au propriétaire, qui peut la demander.
- c2 atterrit si K1 et K4 tiennent ; c1 à sa place si elle passe K4 elle aussi, puisqu’elle manque moins de choses.
- Ce qu’elles ajoutent au compilateur est un constat ouvert, quel que soit le verdict (la règle de F231).

## Écart : des tours de production trop courts (28 décembre 2026, avant la seconde passe)

La première passe ([gardée telle quelle](../../../bench/errors/first/RESULTS.md)) a tout tranché sauf une ligne. En production, un tour de `words` durait 0,35 ms : la version d’aujourd’hui différait d’elle-même jusqu’à 10 %, et le 1,085 (1,048 à 1,103) d’a1 n’était d’aucun côté du seuil. Regardés seuls, par tours de 3,7 ms et dans quatre ordres de chargement, les deux mêmes modules donnent de 0,988 à 1,009. Un tour de chacun des quatre programmes de production dure donc désormais quelque 5 ms ; rien d’autre ne change, et le tout est refait, au même commit du compilateur.

## Écart : a1 réécrite (28 décembre 2026, après la deuxième passe)

La deuxième passe ([gardée](../../../bench/errors/second/RESULTS.md)) tenait K2 : a1 au plus à 1,040 du temps d’a0, borne haute de l’intervalle, et moins de 1 ns de plus par appel sur `tiny`. **K3 ne tenait pas.** Chaque module du dépôt a été pesé en production, et 6 des 215 dont les appels peuvent laisser un bloc grossissaient de plus que le Kio enregistré, 1 607 octets au plus : ils exportent de 9 à 34 fonctions, et a1 écrivait un `try` et un `catch` autour de l’appel de chacune.

Le seuil reste ; a1 change. Le `try` est écrit une fois, dans `$call`, à qui chaque export donne sa fonction et ses arguments : `export const past = (i) => $call($wasm.past, i);`. Quatre façons ont été essayées sur vingt fonctions, et celle-ci ne coûte pas de temps (24,8 ns par appel, la première a1 24,7, la fonction appelée sans rien autour 26,3), là où un garde fait une fois par nom coûte 6 ns de plus et une fonction donnée à `$call`, 8. Le plus lourd des 215 grossit désormais de 875 octets, 259 une fois compressé. Les options non choisies quittent le compilateur avec elle ; le tout est refait une troisième fois, le compilateur qui atterrit à côté de celui qui les portait.

## Compte rendu

_Mesuré le 28 décembre 2026 à `0cedca3` ([résultats](../../../bench/errors/RESULTS.md)), sur une machine et un moteur : la ligne G10 de la grille de la [décision 0054](0054-method-of-the-benchmarks.md) n’est pas tenue, et rien n’est affirmé en public de ces chiffres._

- **K1, juste : tenu.** Quatre tests qui échouaient avant : `stops.test.ts`, huit cas d’un appel arrêté, sur les deux allocateurs ; `given.test.ts`, 17 appels pris et 26 refusés, dans les deux modes ; `names.test.ts`, 46 noms ; `linked.rs`, une libération écrite une instruction trop tôt arrêtée à une longueur, un élément et un texte, et des nombres qui portent les octets de la marque lus comme les autres. Les pages des exemples, testées en build de débogage, n’ont eu aucun refus.
- **K2, une production pas plus lente : tenu.** `piece` 1,005 (1,003 à 1,009) fois son temps, `words` 1,034 (1,028 à 1,037), `render` 1,011 (1,005 à 1,019) ; `tiny` 24 ns par appel pour 23.
- **K3, une production pas plus lourde là où rien n’est demandé : tenu.** Des 297 modules owned du dépôt, 40 sont identiques ; 42 qui utilisent le tas et ne laissent rien gardent leur `.wasm`, leur chargeur plus léger de 168 octets ; 215 grossissent, de 483 à 875 octets de chargeur, 195 à 259 une fois compressé, et de 97 à 101 de `.wasm`. C’est ce que le premier bug coûte à tout programme qui fait un bloc, qu’il rencontre une erreur ou non. Un module managé est identique en production.
- **K4, un build de débogage avec lequel on peut travailler : tenu.** 1,056 sur la médiane de onze programmes, 1,244 (1,231 à 1,258) sur le pire, `sorted`. Avec des valeurs, `id` prend 17 ns pour 8, `count` 204 pour 11, `sum` 4,1 ms pour 1,8. c1 ne passe aucun des deux seuils : 1,197 et 2,075 (2,053 à 2,151).
- **K5, le compilateur : tenu.** 18 264 octets de plus, dans les 19 Kio, un constat ouvert (F402) ; son temps 1,005 (0,962 à 1,095).

**a1, b1 et c2 atterrissent, par la règle**, avec les noms de F400. F319, F326, F331 et F400 sont fermés.

**b2, que le propriétaire peut demander.** Refusée en production aussi, `id` prend 20 ns pour 10, `count` 207 pour 14, `sum` 3,7 ms pour 1,6, et le chargeur de `calls.peras` pèse 892 octets de plus, compressé.

**Ce qui change pour un programme.** Dans un build de débogage seulement, une page qui donnait 1.5 à un `i32` et vivait avec 1 est arrêtée, et sait où : elle écrit `Math.trunc(x)`, ou le paramètre devient un `f64`. Un build de production prend ce qu’il prenait.

**Ce qui reste.** Un module construit avec des threads, dont le runtime n’est pas lié, ne regarde aucune lecture (c). Un appel dont le second argument ne pouvait pas être copié gardait la copie du premier, en production (F403, corrigé le 29 décembre 2026). Une valeur partagée ne passait pas vers JavaScript (F401, corrigé par la [décision 0095](0095-shared-values-seen-as-they-are.md)).

**Un contrôle oublié.** `scripts/bench-strings.mjs --check` avait la fuite de F319 dans le compte qu’il attendait, et a fait échouer la CI une fois la fuite partie. Il ne veut plus aucun bloc laissé, appels arrêtés compris ([constat M105](../findings.md)).
