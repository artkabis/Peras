# 0097 : `a ? b : c` et `a ?? b`

_Version anglaise, qui fait foi : [../../en/decisions/0097-conditional-expression.md](../../en/decisions/0097-conditional-expression.md)._

_Statut : **ouverte** : protocole enregistré le 2026-12-30, avant tout prototype et toute mesure, sauf le poids d’un squelette. Un élément de la phase 8 de la [feuille de route](../reference/roadmap.md#phase-8--la-stabilité), demandé par le propriétaire le 2026-12-29 ([idée I128](../ideas.md)) et commencé sur sa parole pour la phase (« Go »). Sous la règle du propriétaire du 2026-11-17, ce qui entre doit être une amélioration, jamais une régression._

## Contexte

- Un choix entre deux valeurs demande un `match` sur un `bool`, ou une variable affectée dans un `if`. Parmi les formes de TypeScript que Peras refuse, l’expression conditionnelle est celle que ses développeurs écrivent le plus : 18 et 20 fois pour 1 000 lignes du TypeScript de ce projet, 9 et 5 dans celui des autres (constat F451) ; la [décision 0046](0046-what-to-build-next-again.md) la classe sixième.
- Écrite comme une fonction, elle calcule les deux valeurs : `examples/infinities/src/matter.peras` a son propre `if_(test, a, b)`.
- Le compilateur lit déjà les deux formes, pour les refuser et écrire quoi mettre à la place (`E0106`) : `match (a) { true => b, false => c }` et `a.unwrapOr(b)`.

## Les options

- **c0. Comme aujourd’hui** : `E0106`.
- **c1. Le `match` qu’elle représente** : `a ? b : c` lue comme `match (a) { true => b, false => c }`, rien d’autre de changé. Un squelette, le 2026-12-29, a fait grossir `perasc` de 32 octets et donné les bons résultats dans les deux modes sur 17 appels.
- **c2. Un `if` qui donne une valeur** : c1, avec le test d’un `if` : typé comme lui, ce qu’il prouve d’une option connu dans chaque valeur ([décision 0045](0045-narrowing.md)), pas copié avant d’être lu en WebAssembly, et le `a ? b : c` de JavaScript lui-même dans un module managed quand les deux valeurs sont des expressions.

En c1 et c2, `a ?? b` est `a.unwrapOr(b)`, dont le `b` n’est calculé que s’il le faut, et ne prend qu’une option : sur un `Result` il est refusé, puisque l’erreur partirait sans un mot (la règle d’`E0253`). La priorité est celle de JavaScript : `??` avant `? :`, les deux après tout opérateur ; `a ? b : c ? d : e` et `a ?? b ?? c` se lisent depuis la droite.

Un `?` qui transmet une erreur reste ce qu’il est : aucun programme qui compile aujourd’hui ne change.

Pas une option : une fonction de la bibliothèque, qui calcule les deux valeurs.

## Ce qui est mesuré, enregistré maintenant

Quatre programmes, chacun écrit avec un `if`, avec un `match` (le code de c1), avec `a ? b : c` (celui de c2) et en TypeScript : **P1**, un nombre choisi dans une boucle sur 1 000 000 ; **P2**, un texte choisi pour chacune de 100 000 lignes ; **P3**, trois choix l’un dans l’autre sur 1 000 000 de nombres ; **P4**, une structure choisie pour chacun de 100 000.

- **K1, les mêmes résultats** que TypeScript dans les deux modes, une seule valeur calculée, quelle que soit l’imbrication.
- **K2, aucun octet de plus** que le module du `if`, sur chaque programme.
- **K3, pas plus lent** que le `if` : un rapport d’au plus 1,02 sur chaque programme dans Node, son intervalle à 95 % lu à côté d’un contrôle A/A, trois passes de 21 tours.
- **K4, le compilateur** : au plus 3 Kio de plus pour c2, estimés d’après le squelette de c1 et ce que c2 ajoute en quatre endroits ; 4 Kio est ce que les contrôles permettent (M078).
- **K5, la facilité** : les lignes de chaque programme à côté de celles de TypeScript.

**La règle** : c2 si elle tient K1 à K4 ; sinon c1 si elle les tient ; sinon c0. Un critère qu’une mesure ne peut trancher est dit indéterminé, et ne compte pas comme tenu.
