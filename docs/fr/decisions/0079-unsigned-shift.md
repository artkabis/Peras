# 0079 : `>>>`, le décalage non signé

[English version](../../en/decisions/0079-unsigned-shift.md)

_Statut : protocole enregistré le 2026-12-16, avant tout prototype ou mesure, comme le veut la règle du projet ; u1 et u2 mesurées à `1d03d61`, les deux remplissent K1 à K5 ; **u1 atterrie**, le choix du propriétaire (« le meilleur compromis »), là où le moins de lexèmes de la règle prenait u2, dont le `x >>> 0` diffère de celui de TypeScript en silence (constat M077). Demandé par le propriétaire le 2026-12-16 (« Il nous manque >>> en peras et nous sommes obligé de créer une méthode custom c'est dommage »), idée I054, placée avant la v1b de la décision 0078 à la demande du propriétaire. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

- **TypeScript écrit `a >>> b`** pour décaler les bits d’un nombre comme un entier non signé de 32 bits : les fonctions de hachage et les générateurs aléatoires (`Math.imul` et `>>>` ensemble), et `x >>> 0` pour lire un nombre comme non signé. Le TypeScript du dépôt lui-même le fait : le mulberry32 du jeu (`((t ^ (t >>> 14)) >>> 0) / 4294967296`), le lowbias32 de Mnémosyne (`examples/mnemosyne/src/conversation.ts`), les graines du jeu (`seed[0] >>> 8`).
- **Peras le refuse** : `>>>` est lu comme `>>` puis `>`, et l’erreur est E0100, « attendu une valeur, trouvé `>` », qui ne dit pas que l’opérateur manque.
- **Peras décale déjà sans le signe**, sur les entiers non signés : `>>` sur un `u32` est le `i32.shr_u` de WebAssembly (`crates/perasc-ir/src/lower/ints.rs`) et le `>>>` de JavaScript dans un module géré. Ce que fait aujourd’hui quelqu’un qui vient de TypeScript, c’est convertir, `(h.toU32() >> 16)`, ou masquer, `(a >> b) & ((1 << (32 - b)) - 1)`, comme le hachage de la caverne, ou écrire sa propre fonction, comme le propriétaire a dû le faire.
- **Ce que donne le `>>>` de TypeScript ne tient pas dans un `i32`** : `-1 >>> 0` vaut 4294967295. Le type du résultat est la vraie question de la décision.

## Ce qu’on a sans elle (constat M053)

Les conversions et les masques ci-dessus, écrits à la main dans chaque programme porté depuis TypeScript.

## Les options

- **u0, aujourd’hui.** Pas de `>>>` ; `>>` sur les entiers non signés, conversions et masques. La base.
- **u1, le sens de TypeScript.** `a >>> b` sur un `i32` ou un `u32` donne un `u32` : les bits décalés avec des zéros, la valeur lue comme non signée, comme TypeScript donne un nombre de 0 à 2³² − 1 ; sur un `i64` ou un `u64`, un `u64`. Sur les entiers plus étroits, refusé avec un message qui nomme la conversion à écrire. `x >>> 0` est alors la lecture non signée de `x`, comme en TypeScript.
- **u2, les bits gardés dans le type.** `a >>> b` donne le type de `a`, ses bits décalés avec des zéros, comme l’écrivent Java et C# : `-1 >>> 0` vaut `-1` sur un `i32`, `0xffffffff` lu comme signé ; sur les types non signés, la même chose que `>>`.

Dans toutes les options sauf u0, `>>>` est lu comme un seul opérateur, de la précédence de `>>`, et un opérande qu’il ne peut pas prendre reçoit un message qui nomme l’opérateur ; il n’y a pas de `>>>=`, puisque Peras n’a pas de `>>=`.

## L’estimation, avant tout prototype

La table des opérateurs du parseur (trois `>` adjacents), le typage de l’opérateur par le vérificateur, l’abaissement vers `BinOp::ShrU` (déjà dans l’IR, l’interpréteur et les deux backends), le `>>>` du backend géré, le formateur et la documentation : une session pour les deux prototypes ensemble, dit maintenant et corrigé par l’IR du premier prototype (constat M064).

## Les planchers

Aucun : chaque option se compile vers l’instruction que donnent déjà les conversions de u0 (`i32.shr_u`, le `>>>` de JavaScript) ; le critère de vitesse vérifie qu’elle le fait.

## Les programmes

- **W1, mulberry32**, le générateur aléatoire du jeu, tel que `examples/game/index.html` l’écrit en TypeScript.
- **W2, lowbias32**, le hachage de Mnémosyne, tel que `examples/mnemosyne/src/conversation.ts` l’écrit.
- **W3, les bits hauts d’une graine**, le `((seed >>> 8) / 16777216) * 2 - 1` du jeu.

Chacun porté en Peras sous u0, u1 et u2, possédé et géré, aussi près du TypeScript que chaque option le permet.

## Ce qui est mesuré, enregistré maintenant

- **Juste** : chaque portage donne le résultat de TypeScript pour 10⁵ entrées, dont chaque motif de 32 bits des bits hauts et bas de l’entrée (0, −1, 2³¹ − 1, −2³¹).
- **Facilité** : par portage, les lignes et les lexèmes changés par rapport au TypeScript, les notions qu’une personne venant de TypeScript doit apprendre, et les erreurs rencontrées en l’écrivant.
- **Vitesse** : W1 et W2, 10⁶ appels par tour, u1 et u2 face à u0 dans un seul processus, 21 tours en trois séries, l’ordre alterné, u0 construit deux fois pour l’A/A ; la médiane des rapports et son intervalle à 95 % (`scripts/stats.mjs`).
- **Octets et compilateur** : la taille de chaque module ; `check-regression`.

## Les critères, enregistrés maintenant

1. **K1, juste (bloquant).** Chaque portage donne les résultats de TypeScript, en mode possédé sur les deux allocateurs et en mode géré.
2. **K2, plus près de TypeScript.** Les portages de W1 à W3 changent moins de lexèmes du TypeScript que ceux de u0.
3. **K3, pas plus lent.** W1 et W2 au plus 1,02 du temps de u0, borne haute.
4. **K4, aucune régression.** `check-regression` : chaque module qui n’écrit pas `>>>` identique ; le compilateur pas plus lent (rapport médian au plus 1,05) ; sa croissance rapportée, un constat ouvert si elle est acceptée.
5. **K5, un message qui le nomme.** Un `>>>` sur un opérande qu’il ne peut pas prendre, et un `>>>=`, donnent un message qui nomme l’opérateur, jamais le « attendu une valeur » d’E0100.

L’option choisie remplit K1 à K5 avec le moins de lexèmes changés (K2) ; u1 en cas d’égalité, le sens de TypeScript. Si ni u1 ni u2 ne les remplit, rien n’atterrit, et le message de K5 atterrit seul.

## Ce que cela ne peut pas montrer, dit maintenant

- Trois programmes, tous des hachages et des générateurs : les usages de `>>>` qu’un code a au-delà ne sont pas mesurés.
- Le `.d.ts` d’une fonction qui donne un `u32` dit `number`, comme aujourd’hui.

### Les prototypes, et leurs écarts, dits avant qu’aucune option ne soit chronométrée (2026-12-16)

u1 et u2 sont construites dans un seul compilateur : `>>>` est lu comme un seul opérateur (`crates/perasc-syntax/src/parser/expr.rs`), typé par `Checker::unsigned_shift`, abaissé vers `BinOp::ShrU`, et écrit `>>>` par le backend géré ; `PERAS_PROTO_SHR=u2` construit u2, u1 sinon (`perasc_check::shift_keeps_type`). u0 n’est pas un compilateur : ce sont les portages écrits sans `>>>`. Les portages sont `bench/shift/u0.peras`, `u1.peras` et `u2.peras`, depuis `bench/shift/shift.ts` ; `scripts/bench-shift.mjs` les mesure.

- **K5 est rempli pour toute la famille** : `>>=`, `<<=`, `&=`, `|=` et `^=` avaient la même erreur que `>>>=`, le « attendu une valeur » d’E0100 ; tous reçoivent maintenant E0104, « `>>=` n’est pas un opérateur de Peras », avec l’affectation écrite en entier (constat F360).
- **Les erreurs rencontrées en portant**, la troisième mesure de la facilité : u1, trois essais. Le premier a rencontré E0210 (`a ^ (a >>> 15)`, un `i32` face à un `u32`) et E0215 (`Math.imul` sur un `u32`) ; le deuxième E0215 de nouveau (`Math.imul` sur un `i32` : Peras n’a pas de `Math.imul`, constat F359, le produit est `wrappingMul`, et l’addition `| 0` de TypeScript est `wrappingAdd`, puisque `+` s’arrête sur un débordement en debug). u2, un essai depuis le portage de u1, ses conversions retirées. u0, un essai depuis le même.
- **Les lexèmes changés** sont comptés par une distance d’édition sur les lexèmes du corps de chaque fonction, commentaires exclus (`scripts/bench-shift.mjs`), la même pour chaque option.

### Les options, mesurées (2026-12-16)

À `1d03d61`, sur le Xeon de la session (4 cœurs), Node 24 ; les tours dans `bench/shift/results.json`, les tableaux dans `bench/shift/RESULTS.md`.

| Critère                                           | u0, aujourd’hui | u1, le sens de TypeScript         | u2, le type gardé                 |
| ------------------------------------------------- | --------------- | --------------------------------- | --------------------------------- |
| K1, résultats égaux à ceux de TypeScript, 3 modes | 300 000         | 300 000                           | 300 000                           |
| K2, lexèmes changés par rapport au TypeScript     | 103             | 72                                | 64                                |
| K3, mulberry32, temps sur celui de u0 (A/A 0,998) | 1               | 1,003 (0,988 à 1,017)             | 1,002 (0,962 à 1,014)             |
| K3, lowbias32, temps sur celui de u0 (A/A 0,981)  | 1               | 0,984 (0,962 à 1,003)             | 0,976 (0,901 à 1,008)             |
| K4, `check-regression c43d5eb`                    |                 | 444 modules, aucun changé ; 0,987 | 444 modules, aucun changé ; 1,002 |
| K5, `>>>=` et sa famille nommés                   |                 | E0104                             | E0104                             |

Les deux remplissent K1 à K5. Le compilateur grossit de 6 280 octets dans les deux cas (5 363 664 à 5 369 944), l’opérateur et les messages des affectations bit à bit ; son temps de compilation est inchangé.

### Verdict : u1, le choix du propriétaire (2026-12-16)

La règle enregistrée prend le moins de lexèmes changés : u2, de 8 lexèmes sur 72. La règle ne voit pas ce que la mesure a trouvé en portant : sous u2, `x >>> 0` sur un `i32` reste signé, `-1 >>> 0` vaut `-1` là où TypeScript donne 4294967295, et un portage recopié de TypeScript donne un résultat faux sans aucune erreur ; le portage u2 de mulberry32 a dû ajouter un `.toU32()` à sa fin, écrit seulement parce que le portage u1, fait d’abord, avait montré où. Sous u1, chacun de ces endroits est une erreur, E0210, jusqu’à ce qu’il soit converti. Informé de cela, le propriétaire a choisi le 2026-12-16 « le meilleur compromis » ; **u1 atterrit**, 8 lexèmes de plus pour aucune différence silencieuse avec TypeScript. Le trou de l’enregistrement est le constat M077 : un critère de facilité compte ce qu’on tape, jamais les résultats faux qu’un portage peut porter en silence.

Ce qui atterrit : `>>>` lu comme un seul opérateur (`crates/perasc-syntax/src/parser/expr.rs`), typé par `Checker::unsigned_shift`, un `u32` depuis un `i32` ou un `u32`, un `u64` depuis les entiers de 64 bits, abaissé vers `BinOp::ShrU` et écrit `>>>` par le backend géré ; `>>>=`, `>>=`, `<<=`, `&=`, `|=` et `^=` nommés par E0104 (constat F360). u2 est retirée du compilateur, ses chiffres ici et son code à `1d03d61`. Les tests qui échouaient avant : `the_unsigned_shift_and_bitwise_assignments` (le parseur) et `the_bits_come_in_as_zeros` (l’IR, vérifié en abaissant `>>>` comme `>>`). La croissance de 6 280 octets est le constat ouvert F361.
