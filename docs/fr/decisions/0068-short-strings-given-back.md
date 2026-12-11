# 0068 : Les chaînes courtes rendues sans `TextDecoder`

_Version anglaise : [../../en/decisions/0068-short-strings-given-back.md](../../en/decisions/0068-short-strings-given-back.md)._

_Statut : conclue le 2026-12-10, rien n’entre : aucune option ne passe ses critères. d1 et d2 coûtent jusqu’à 1,30 à 1,86 de s3b sur des chaînes de 64 octets, dans les deux moteurs, et sont plus lents que s3b sur W3 ; le plancher de d3 mène W3 à 0,89 de j1w dans Chromium, la borne de 0,90 dans son intervalle élargi par l’A/A, et n’a pas été mesuré sur X3. Protocole enregistré le 2026-12-10, avant tout plancher, comme la règle du projet le demande ; elle répond au constat F329 et à l’idée I028, lancée par le propriétaire le 2026-12-10 (« Go »)._

## Contexte

Ce que fait Peras aujourd’hui, lu avant d’écrire ceci (constats M019, M064) :

- **Une chaîne rendue par un module owned** est lue par la colle qu’écrit `perasc-codegen-wasm` (`crates/perasc-codegen-wasm/src/lib.rs`, `$readStr`, `$takeStr`) : ses octets UTF-8 sont vus dans la mémoire du module et décodés par un `TextDecoder` strict, puis le bloc est libéré. La décision 0065 a changé l’aller (s3b : une boucle pour 24 unités ASCII ou moins, `encodeInto` au-delà) et gardé `TextDecoder` au retour, sur un profil lu dans Node 24 seul : là, `TextDecoder` prenait 100 à 133 ns de 16 à 128 octets, une boucle de `String.fromCharCode` 138 à 584.
- **Chromium n’a jamais été lu pour le retour.** Le plancher de I024 sur W3 de la décision 0067 (à `45f6ad7`) faisait le résultat de 26 caractères dans le module par `fromCharCodeArray` au lieu de `TextDecoder` : W3 passait de 1,39 à 0,745 de j0 dans Chromium, 0,65 du temps de j0, et de 0,70 à 0,55 dans Node 24 (constat F329).
- **Ce qui en dépend** : chaque module owned qui rend une chaîne, dans les deux moteurs ; le j1w de la décision 0067, dont W3 échoue dans Chromium à 1,11 de j0 (son second tour) alors qu’il passe dans Node.

## Ce qu’un utilisateur a sans elle (constat M053)

La colle telle qu’elle est : une chaîne courte rendue coûte un `TextDecoder.decode` par appel. La référence contre laquelle chaque option est mesurée est s3b, la colle du compilateur aujourd’hui.

## Les options

- **d0, s3b** : la référence, `TextDecoder` pour chaque chaîne rendue.
- **d1, une boucle** : une chaîne d’au plus _L_ octets, tous ASCII, est faite par une boucle de `String.fromCharCode` sur ses octets, le résultat concaténé ; au premier octet au-delà de 0x7F, ou au-delà de _L_, `TextDecoder` comme aujourd’hui.
- **d2, un appel** : la même borne, les octets vérifiés ASCII par une boucle, puis `String.fromCharCode.apply(null, bytes)` une fois.
- **d3, la chaîne faite par le module** : le module fait lui-même la chaîne JavaScript par le `fromCharCodeArray` de `wasm:js-string`, comme le plancher de la décision 0067. Elle demande les fonctions natives (Chromium, Node 24 ; pas Node 22) et un module à part pour un moteur qui ne les a pas, et un changement de la génération de code, pas de la seule colle. Son plancher est celui de la décision 0067, mesuré de nouveau ici sur W3 seul, le texte donné par la colle comme aujourd’hui (`h2c-floor out`), de sorte que seul le retour diffère de j1w.
- **_L_ vaut 64 octets**, enregistré maintenant et non choisi sur un profil : la borne _B_ que la décision 0066 a lue pour l’aller, afin qu’une seule borne vaille dans les deux sens ; le `shout` de X6 rend des chaînes de 16, 64, 256, 1 024, 4 096 et 16 384 octets, donc les programmes mesurent les deux côtés de la borne.
- **Non construit, dit maintenant** : un cache des chaînes rendues (un autre contrat : une chaîne faite deux fois serait le même objet, ce que JavaScript ne promet pas et dont Peras n’a pas besoin) ; `TextDecoder` avec `fatal: false` (il accepterait de l’UTF-8 invalide, qu’une chaîne Peras ne contient jamais, et ne gagne rien de mesuré).

## Les planchers d’abord (constat M041)

d1 et d2 sont un changement de la seule colle : leur plancher est la colle du compilateur avec `$readStr` réécrit à la main, par un remplacement exact vérifié unique, dans `scripts/decode-floors.mjs`, utilisé par les deux bancs ci-dessous. Le plancher de d3 est `bench/json/owned/h2c-floor.wat` avec un export à lui qui prend la poignée du texte donnée par la colle et fait le résultat. Une option dont le plancher échoue aux critères ci-dessous n’est pas construite ; le prototype d’une option gardée est la colle qu’écrit le compilateur, mesurée sous les mêmes critères avant d’entrer.

## Les programmes

- **Ceux de la décision 0065**, `bench/strings/workloads.peras`, en texte ASCII et accentué : X3 (des étiquettes de 8 à 32 caractères rendues, un million d’appels), X4 (un paragraphe de 4 Kio rendu), X5 joint, et le `shout` de X6 (16 octets à 16 Kio rendus) et son `joined` ; X1, X2 et X5 un par un et en tableau ne rendent aucune chaîne, et sont laissés de côté.
- **Le W3 de la décision 0067**, les réglages de P1 lus 100 000 fois, le résultat 26 caractères ASCII, avec j1w.
- **Les programmes gardés** : chaque module du dépôt par `check-regression`, une fois un prototype construit.

## Ce qui est mesuré, enregistré maintenant

1. **Construction** : s3b par le compilateur de release, `--allocator tlsf`, et s3b refait, construit une seconde fois (l’A/A) ; d1 et d2 sa colle réécrite ; d3 sur W3 seul.
2. **Justesse** : chaque version donne le résultat de s3b sur chaque programme, les deux instances, ou la passe s’arrête ; les bords de la décision 0065 (`bench/strings/edges-s0.json`) sous d1 et d2 : une chaîne vide, une demi-paire de substitution isolée, un U+FEFF en tête, 63, 64 et 65 octets en texte ASCII et accentué.
3. **Vitesse** : `scripts/bench-strings.mjs --decision 0068 --out decode --only x3,x4,x5-joined,x6 --blocks 10 --mirror --rounds 24 --versions "s3b again,d1 floor,d2 floor"`, trois passes, dans Chromium puis dans Node 24 ; W3 par `scripts/bench-json-grid.mjs --decode --only W3`, trois passes de 24 tours en miroir, Chromium puis Node 24. Le ratio à s3b tour par tour, sa médiane et son intervalle à 95 % (`scripts/stats.mjs`).
4. **Charge CPU** : comme la mesure la décision 0065, dans Node ; une page n’en a pas.
5. **Mémoire** : celle du module à la fin, comme la lit la décision 0065 ; d1 et d2 ne gardent aucun tableau, d3 un tableau d’unités d’un appel à l’autre.
6. **Octets** : la colle et le `.wasm`, bruts et compressés.
7. **Facilité** : ce qu’écrit un utilisateur ne change sous aucune option ; dit, non compté.

## Les critères, enregistrés maintenant

- **Le gain** : X3 en ASCII et W3 sous 0,90 de s3b dans Chromium, leurs intervalles à 95 % élargis par la marge de leur A/A.
- **Aucune régression** : aucun programme au-delà de 1,02 de s3b dans l’un ou l’autre moteur, élargi de même ; X3 en texte accentué et chaque programme au-delà de _L_ sont là où la vérification coûte et où rien ne gagne.
- **Mémoire** : au plus 1,10 fois celle de s3b ou une page de 64 Kio de plus (constat M037).
- **Octets** : rapportés ; la colle grossit de ce que l’option apporte, dit en octets.
- **Deux moteurs** : une option qui gagne dans un moteur et coûte dans l’autre échoue ; la colle est la même dans les deux.

## Ce que ceci ne peut montrer, dit maintenant

- Un seul processeur (G10 pour Node 24 et Chromium seulement ; WebKit n’est pas installé ici), donc aucune affirmation publique.
- Le plancher de d3 n’est mesuré que sur W3 ; il demande les fonctions natives et un second module, dont aucun plancher ne montre le coût.
- V8 décide de l’essentiel : `TextDecoder`, `String.fromCharCode` et les fonctions natives sont ceux du moteur ; un chiffre vaut pour les versions écrites dans les résultats.

## Registre

### Écart au protocole

`bench-strings.mjs` fait un tour par lancement et n’a pas de `--runs` : les trois tours de chaque moteur ont été trois lancements, dans `--out decode-1`, `decode-2` et `decode-3` (`bench/strings/decode-*`), pas un seul dossier. Toute autre ligne est comme enregistrée : planchers à `9c2d066`, Chromium 158.0.8127.36 et Node 24, un Intel Xeon de 4 cœurs à 2,30 GHz, 24 manches en miroir, deux appels de mise en route, rien d’autre en cours.

### Exactitude

Chaque version a donné le résultat de s3b sur chaque programme, les deux instances, dans les deux moteurs ; d1 et d2 ont gardé chaque bord de la décision 0065, 63, 64 et 65 octets compris, en ASCII et en texte accentué. Sur W3, chaque version donne P1 à P4 comme j1w.

### X3 à X6, les planchers d1 et d2 contre s3b

Le rapport médian à s3b de chaque tour, manche par manche ([decode-1](../../../bench/strings/decode-1/RESULTS-b10-m-chromium.md) et ses jumeaux). Seuls les programmes où une option bouge sont montrés. Le `shout` de X6 sur 16 octets accentués suit la ligne ASCII (d1 0,78 à 0,80 et d2 0,75 à 0,78 dans Chromium, 1,02 à 1,05 et 0,99 à 1,03 dans Node 24) ; chaque autre programme, X4, X5, le `joined` de X6 et le `shout` de X6 à partir de 256 octets, reste entre 0,97 et 1,04 pour chaque version, la plage de l’A/A lui-même.

| Programme                          | Moteur   | A/A         | d1              | d2              |
| ---------------------------------- | -------- | ----------- | --------------- | --------------- |
| X3 ASCII                           | Chromium | 0,99 à 1,02 | 0,98 à 1,01     | **0,81 à 0,83** |
| X3 ASCII                           | Node 24  | 0,99 à 1,01 | 1,31 à 1,35     | 1,16 à 1,20     |
| X3 accentué                        | Chromium | 0,99 à 1,01 | 1,04 à 1,06     | 1,12 à 1,15     |
| X3 accentué                        | Node 24  | 0,98 à 1,00 | 1,03 à 1,06     | 1,12 à 1,14     |
| `shout` de X6, 16 octets ASCII     | Chromium | 0,99 à 1,00 | 0,79 à 0,81     | 0,75 à 0,77     |
| `shout` de X6, 16 octets ASCII     | Node 24  | 1,00        | 1,03 à 1,10     | 1,02 à 1,04     |
| `shout` de X6, 64 octets ASCII     | Chromium | 0,99 à 1,01 | **1,31 à 1,40** | **1,31 à 1,33** |
| `shout` de X6, 64 octets ASCII     | Node 24  | 0,99 à 1,01 | **1,82 à 1,87** | **1,70 à 1,71** |
| `shout` de X6, 64 octets accentués | Chromium | 1,00 à 1,01 | 1,23            | 1,06 à 1,07     |
| `shout` de X6, 64 octets accentués | Node 24  | 0,99 à 1,00 | 1,31 à 1,34     | 1,13 à 1,14     |

La mémoire est celle de s3b pour chaque version (64 ou 128 Kio, le même nombre de pages) ; le `.wasm` est le même, 9 553 octets ; la colle grandit de 222 octets pour d1 (52 compressés) et de 189 pour d2 (61 compressés).

### W3, les trois planchers contre j1w

`scripts/bench-json-grid.mjs --decode --only W3`, trois tours de 24 manches ([RESULTS-decode-chromium.md](../../../bench/json/grid/RESULTS-decode-chromium.md), [RESULTS-decode-node24.md](../../../bench/json/grid/RESULTS-decode-node24.md)). Le rapport à j0 tel que la grille le donne, et celui de d3 à j1w pris manche par manche dans les mêmes manches brutes (`scripts/stats.mjs`). La marge de l’A/A, j0 again, est de 0,013 dans Chromium.

| Version                     | Chromium, / j0                                   | Node 24, / j0                                    | Octets (gzip)   |
| --------------------------- | ------------------------------------------------ | ------------------------------------------------ | --------------- |
| j1w (la colle de s3b)       | 1,195 à 1,211                                    | 0,701 à 0,707                                    | 26 736 (10 477) |
| j1w d1                      | 1,229 à 1,250                                    | 0,734 à 0,742                                    | 26 958 (10 528) |
| j1w d2                      | 1,216 à 1,252                                    | 0,741 à 0,746                                    | 26 925 (10 537) |
| d3, `h2c-floor out`         | 1,064 à 1,077                                    | 0,605 à 0,609                                    | 28 440 (11 461) |
| d3 / j1w, manche par manche | 0,889 à 0,892, intervalles jusqu’à 0,885 à 0,897 | 0,862 à 0,863, intervalles jusqu’à 0,860 à 0,865 |                 |

### Verdict, selon les critères enregistrés

- **d1** échoue : aucun gain sur X3 ASCII dans Chromium (0,98 à 1,01), et jusqu’à 1,87 de s3b sur 64 octets, 1,35 sur X3 ASCII dans Node 24, plus lent que j1w sur W3 dans les deux moteurs.
- **d2** gagne sur X3 ASCII dans Chromium (0,81 à 0,83), et échoue sur le reste : 1,31 à 1,71 de s3b sur 64 octets dans les deux moteurs, 1,12 à 1,20 sur X3 dans Node 24 et en texte accentué, et plus lent que j1w sur W3 dans les deux moteurs. Une option qui gagne dans un moteur et coûte dans l’autre échoue.
- **d3** n’est pas montrée : sur W3 dans Chromium, sa médiane est à 0,89 de j1w, et ses intervalles, élargis du 0,013 de l’A/A, atteignent 0,907 à 0,910, au-dessus de la borne de 0,90 ; X3 n’a pas été mesuré pour elle, comme enregistré, si bien que l’autre moitié du gain n’est pas montrée non plus (constat M001). Elle gagne aussi dans Node 24, 0,86. Son coût, les fonctions natives, un second module pour un moteur qui ne les a pas et un changement de la génération de code, n’est mesuré par aucun plancher.
- **Rien n’entre** : la colle reste celle de s3b, `TextDecoder` pour chaque chaîne rendue.

### Ce que les chiffres montrent au-delà du verdict

- Une boucle de `String.fromCharCode` coûte moins que `TextDecoder` pour quelques octets dans Chromium et plus à partir de quelques dizaines, dans les deux moteurs : 0,75 à 0,81 à 16 octets, 1,31 à 1,87 à 64. La borne _L_ enregistrée, 64, est du mauvais côté de ce croisement ; une borne plus basse est une option nouvelle, à enregistrer avant d’être mesurée.
- Le résultat de W3, 26 caractères, n’est pas plus rapide par d1 ou d2 dans Chromium, alors que les étiquettes de 8 à 32 de X3 le sont, par d2 : les chaînes et les appels diffèrent, et ces planchers ne disent pas pourquoi.
- Les moitiés du plancher de la décision 0067 ne s’additionnent pas : sur W3 dans Chromium, j1w est à 1,20 de j0, le texte copié par le module seul (`h2c-floor in`) était à 1,39, le résultat fait par le module seul (d3) est à 1,07, et les deux ensemble (`h2c-floor`) à 0,745. Le chiffre du constat F329, 1,39 à 0,745, compare les deux ensemble à la copie seule ; le résultat fait par le module seul vaut 0,89 de j1w.
