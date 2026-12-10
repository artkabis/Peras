# 0068 : Les chaînes courtes rendues sans `TextDecoder`

_Version anglaise : [../../en/decisions/0068-short-strings-given-back.md](../../en/decisions/0068-short-strings-given-back.md)._

_Statut : protocole enregistré le 2026-12-10, avant tout plancher, prototype ou mesure, comme la règle du projet le demande. Elle répond au constat F329 et à l’idée I028, lancée par le propriétaire le 2026-12-10 (« Go »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’entre._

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
