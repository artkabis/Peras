# 0078 : Des vecteurs écrits à la main

[English version](../../en/decisions/0078-vectors-written-by-hand.md)

_Statut : **v1b atterrie le 2026-12-22**, sa surface complétée d’abord, sur la parole du propriétaire (« Compléter puis atterrir »), K2 et K4 indéterminés, dit dans son verdict, et le coût du compilateur en constat ouvert (F362). Protocole enregistré le 2026-12-16, avant tout prototype ou mesure, comme le veut la règle du projet ; les planchers mesurés le même jour à `3afed88` : les deux passent (W1, le R60 de F 1,621 fois celui de C ; W2, 0,366 du temps de v0) ; v1 construite et mesurée à `bc5118d` : elle remplit K3 et échoue K2 par sa borne et K4 de 40 %, le coût de ses vérifications de bornes non prouvées ; rien n’atterrit, une v1b avec ces vérifications prouvées est enregistrée. Demandé par le propriétaire le 2026-12-16 (« Travaillons sur les types SIMD écrits à la main et les liaisons WebGPU »), la première des deux étapes de la phase 6 ; le pont vers WebGPU la suit, dans une décision à lui. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

- **Peras vectorise des boucles de lui-même, et seulement certaines.** Une boucle dont les tours sont indépendants reçoit une copie qui fait quatre `f32` ou `i32`, ou deux `f64`, par instruction (`crates/perasc-codegen-wasm/src/simd.rs`). Il refuse deux sortes de boucles qu’on peut vouloir en vecteurs : celle qui lit ses voisins en `i + k` (tout flou, tout pochoir), et la réduction de flottants, dont il n’a pas le droit de changer l’ordre des additions, puisque l’addition des flottants n’est pas associative.
- **La décision 0076 a mesuré ce que coûte la première.** Son plancher, `bench/cave/cave-floor.wat`, du WebAssembly écrit à la main avec des lectures de 128 bits en `i + k`, tenait un rayon de flou 1,632 fois celui de Peras à soixante images par seconde (la caverne, R60) ; la marge est devenue l’idée I046, un vectoriseur qui lit ses voisins.
- **La seconde n’a pas encore de mesure.** Un produit scalaire ou une somme de carrés de `f32` avance d’une voie à la fois ; quatre sommes partielles, que celui qui écrit peut choisir et le compilateur non, en feraient quatre.
- **Ce qu’on peut faire aujourd’hui** : rien en Peras ; écrire le module en Rust avec `core::arch::wasm32`, ou en AssemblyScript avec `v128` et ses fonctions `f32x4`, l’un et l’autre hors de Peras. JavaScript n’a pas de vecteurs.

## Ce qu’on a sans elle (constat M053)

Un programme Peras écrit en boucles scalaires, vectorisé là où le compilateur le peut ; le même programme en Rust ou en AssemblyScript pour les boucles où il ne le peut pas.

## Les options

- **v0, aujourd’hui.** Pas de type vecteur ; le vectoriseur seul. La base de chaque mesure.
- **v1, des types vecteurs.** Quatre types, des valeurs tenues dans un registre, jamais sur le tas : `f32x4`, `i32x4`, `f64x2`, `u8x16`. Écrits comme les nombres : `a + b`, `a * b`, `-a`, `a < b` (un masque, `select(mask, x, y)`), `f32x4.splat(x)`, `f32x4(a, b, c, d)`, `v.lane(2)`, `v.min(w)`, `v.max(w)`, `v.abs()`, `v.sqrt()`, `v.sum()` (les voies additionnées dans l’ordre, 0 puis 1, 2, 3), les conversions entre `f32x4` et `i32x4` ; depuis et vers un tableau du type de la voie : `xs.vec4(i)` lit `xs[i]` à `xs[i + 3]`, `xs.setVec4(i, v)` les écrit, les bornes vérifiées une fois pour les quatre. En mode possédé, le `v128` de WebAssembly ; dans le backend Rust, des tableaux de quatre voies calculés voie par voie ; en mode géré, chaque vecteur coupé en ses voies à la compilation (quatre variables locales), rien d’alloué, pour qu’un programme se construise dans les deux modes.
- **v2, des intrinsèques sur un seul type vecteur.** Un type, `v128`, et une fonction par instruction de WebAssembly, `f32x4_add(a, b)`, `f32x4_splat(x)`, `v128_load(xs, i)`, comme les écrivent AssemblyScript et le `wasm_simd128.h` de C. La même génération de code que v1 sous d’autres noms : construite comme une couche sur celle de v1, pour que les deux soient comparées par la même machinerie, sur la facilité surtout.

Hors de cette décision : le vectoriseur qui lit ses voisins (idée I046), qui apporterait le gain du flou sans type à apprendre, et aucun pour la réduction de flottants ; il reste au propriétaire de le commander, et W1 lui donne ici une mesure (F, son plancher, est le même).

## L’estimation, avant tout prototype

v1 touche les noms de types du lexeur, le vérificateur (un type `Ty::Vector`, ses opérateurs et méthodes, une erreur pour un vecteur rangé dans un tableau ou un champ de structure, que cette étape laisse de côté), l’IR, les deux backends possédés, le découpage du backend géré et la documentation : trois à cinq sessions, dit maintenant et corrigé par l’IR du premier prototype (constat M064). v2 ajoute les noms, une journée.

## Les planchers d’abord (constat M041)

- **Le plancher de W1 est F**, `bench/cave/cave-floor.wat`, celui de la décision 0076, mesuré de nouveau dans les tours de cette décision (constat M048) ; son R60 conditionne v1 et v2 ensemble : si le R60 de F n’est pas ici au moins 1,4 fois celui de C, aucune n’est construite.
- **Le plancher de W2** : le produit scalaire écrit à la main en WebAssembly avec quatre sommes partielles dans un `f32x4`, face au même programme en Peras aujourd’hui ; s’il ne prend pas au plus 0,5 du temps de v0, W2 ne donne aucune raison de construire, et c’est dit.

## Les programmes

- **W1, le flou de la caverne** (décision 0076, `bench/cave/`) : C, le Peras d’aujourd’hui ; V1 et V2, le même flou, sa passe en travers et sa passe vers le bas écrites en vecteurs ; F, le plancher. Mesurés par le R60 de `scripts/bench-cave.mjs` (le plus grand rayon dont l’image au 99ᵉ centile tient en 16,667 ms), dans Chromium, 15 tours.
- **W2, une réduction de flottants** : le produit scalaire et la somme des carrés de deux `Array<f32>` de 2²⁰ éléments, en scalaire (v0) et avec quatre sommes partielles (v1, v2) ; le résultat comparé au même ordre d’additions écrit en TypeScript.
- **W3, une boucle que le vectoriseur prend déjà** : les étincelles du jeu (`examples/game/src/game.peras`, `sparks`), telles qu’écrites et avec leur arithmétique en `f64x2` à la main : des vecteurs à la main ne doivent pas perdre là où le compilateur gagne déjà.
- **W4, la facilité** : le flou de W1 et le produit scalaire de W2 écrits en Peras v0, v1 et v2, en AssemblyScript avec `v128` et en Rust avec `core::arch::wasm32` (des concurrents lus, pas livrés : lignes, notions à apprendre, erreurs rencontrées en écrivant).

## Ce qui est mesuré, enregistré maintenant

Vitesse : W1 par le R60 de chaque tour, son rapport à celui de C pris tour par tour ; W2 et W3 par le temps dans un seul processus Node, les versions alternées, 21 tours en trois séries, la médiane des rapports et son intervalle à 95 % par bootstrap (`scripts/stats.mjs`), chaque version lancée deux fois avant d’être chronométrée. Le bruit : un A/A dans chacun (C à côté de C′, v0 à côté de v0′), et le temps du compilateur deux fois (constat M042). Charge du processeur : le temps occupé des images de W1, comme la décision 0076 le lit. Mémoire : rien d’alloué dans une image (bornée par la ligne mémoire de W1, celle de la décision 0076). Octets : la taille de chaque module. Chaque version donne le même résultat que sa référence, vérifié avant d’être chronométrée.

## Les critères, enregistrés maintenant

1. **K1, juste (bloquant).** Chaque programme avec des vecteurs donne le résultat du même programme écrit voie par voie dans le même ordre, dans le backend direct, le backend Rust (le test différentiel, `Backends agree`) et le mode géré ; une lecture ou une écriture hors des bornes échoue comme la scalaire.
2. **K2, un flou plus large.** W1 : le R60 de l’option au moins 1,4 fois celui de C, la borne basse de son intervalle au moins 1,25.
3. **K3, une réduction plus rapide.** W2 : le temps de l’option au plus 0,5 de celui de v0, la borne haute sous 0,55.
4. **K4, aucune perte là où le compilateur gagne.** W3 : au plus 1,02 du temps de v0, borne haute.
5. **K5, aucune régression.** `check-regression` : chaque module identique sauf ceux qui utilisent des vecteurs ; le compilateur pas plus lent (rapport médian au plus 1,05) ; sa croissance rapportée, un constat ouvert si elle est acceptée.
6. **K6, la facilité.** W4 : lignes et notions par version ; v1 et v2 classées par elles, AssemblyScript et Rust rapportés à côté.

L’option choisie remplit K1 à K5 ; entre v1 et v2, K6 décide, v1 en cas d’égalité (aucun type à apprendre au-delà de celui de la voie). Si aucune ne remplit K2 et K3, rien n’atterrit, et I046 est la recommandation pour le flou.

## Ce que cela ne peut pas montrer, dit maintenant

- Un seul moteur pour le R60 de W1 (Chromium) ; G10 (un autre moteur) est nécessaire avant une affirmation publique, WebKit par `--browser webkit`.
- Les vecteurs rangés dans des tableaux ou des structures (`Array<f32x4>`) sont laissés de côté ; leur disposition est une étape à elle.
- Des vecteurs plus larges n’existent pas en WebAssembly (128 bits) ; rien ici ne parle de 256.

### Les planchers, mesurés (2026-12-16)

À `3afed88`, sur le Xeon de la session (4 cœurs), Node 24 et Chromium 158 ; les tours dans `bench/vectors/`.

| Plancher                                               | Rapport, tour par tour, médiane (intervalle à 95 %) | A/A                   |
| ------------------------------------------------------ | --------------------------------------------------- | --------------------- |
| W1, le R60 de F sur celui de C (15 tours)              | 1,621 (1,536 à 1,871)                               | 1,071 (1,036 à 1,143) |
| W2, le temps de F sur celui de v0 (21 tours, 3 séries) | 0,366 (0,354 à 0,375)                               | 1,051 (1,034 à 1,069) |

- **Le plancher de W1 passe son seuil** : F tient un rayon 1,621 fois celui de C, là où le seuil demande 1,4 ; la décision 0076 avait mesuré 1,632. v1 et v2 sont construites.
- **Le plancher de W2 passe** : quatre sommes partielles écrites à la main prennent 0,366 du temps de la boucle scalaire, sous 0,5 et sa borne sous 0,55. Chaque version a donné la somme que donne son propre ordre d’additions avant d’être chronométrée.
- **Les deux contrôles A/A penchent du même côté, dit avant qu’aucune option ne soit chronométrée** : la seconde copie du même module a 5 à 7 % d’avance, un intervalle qui laisse 1 dehors, comme le constat M061 l’a rencontré dans la décision 0065. Les deux écarts que montrent les planchers sont bien plus larges ; les options seront lues face à la copie chargée à la même place, et un critère dont la marge tient dans 1,07 sera dit indéterminé (constat M042).

### Le prototype, et ses écarts au protocole, dits avant qu’aucune option ne soit chronométrée (2026-12-16)

v1 est construite (`crates/perasc-check/src/vectors.rs`, `crates/perasc-ir/src/lower/vectors.rs`, `crates/perasc-ir/src/interp_vec.rs`, le `vector` et `simd.rs` du backend direct, le `mod pv` du backend Rust). Ce qu’elle fait diffère de l’enregistrement sur ces points, chacun trouvé en construisant ou en lisant :

1. **W3 change de programme.** Les étincelles du jeu tiennent un indice d’écriture `w` qui n’avance que pour les étincelles encore vivantes : une compaction, dont les tours dépendent les uns des autres, que le vectoriseur ne prend pas. W3 est une boucle qu’il prend, `y = a·x + y` sur 2²⁰ `f32` (`bench/vectors/saxpy.peras`, et `saxpy-v1.peras` avec ses voies à la main), chaque élément de `y` vérifié.
2. **La surface du prototype.** Dedans : `f32x4`, `i32x4`, `f64x2` ; `+ - *`, `/` sur les flottants, le `-` unaire ; `& | ^ << >>` sur `i32x4` (ajoutés : la couleur de la caverne en a besoin) ; `splat`, le constructeur, `lane(k)` avec `k` écrit comme un nombre, `min`, `max`, `sum()` ; `vec4`/`setVec4` sur les tableaux de `f32` et d’`i32`, `vec2`/`setVec2` sur les tableaux de `f64`. Laissés de côté jusqu’à l’atterrissage, si v1 atterrit : `u8x16`, les comparaisons et `select`, `abs`, `sqrt`, les conversions, une voie choisie à l’exécution.
3. **`--simd off` est refusé** avec une erreur à lui (`cli-vectors-simd-off`), plutôt qu’un module que les navigateurs sans SIMD ne peuvent pas charger ; et le chargeur vérifie désormais le SIMD dès qu’un module calcule avec des vecteurs (il ne le vérifiait que pour le runtime et les boucles du vectoriseur : un module avec des vecteurs seuls aurait échoué sans dire pourquoi).
4. **Le mode géré refuse les vecteurs** dans le prototype (E0900) ; **le backend Rust** les calcule comme des valeurs (`u128`, voie par voie), et le code qui les lit dans un tableau, qui utilise le tas, ne l’atteint jamais, comme pour tout tableau. K1 se lit ici sur le backend direct et l’interpréteur ; le découpage du mode géré est construit avant que rien n’atterrisse, ou K1 échoue.
5. **v2 n’est pas construite pour la mesure de vitesse** : elle donnerait la même IR, les mêmes instructions, que v1 (une couche de noms) ; sa vitesse est celle de v1 par construction, et K6 compare les deux sur les programmes écrits dans chacune. Si K6 ne peut se lire qu’en la construisant, elle sera construite alors.
6. **Les vérifications de bornes d’un vecteur coûtent** : `xs.vec4(i)` vérifie `i` et `i + 3` face à la longueur, en la relisant chaque fois ; les boucles du vectoriseur prouvent les leurs inutiles (`bounds.rs`), celles-ci ne sont pas prouvées. Mesuré tel que construit : l’écart à F qui en reste est la marge d’une étape suivante, dite avec les chiffres.

### Les options, mesurées (2026-12-16)

À `bc5118d`, sur le Xeon de la session (4 cœurs), Node 24 et Chromium 158 ; les tours dans `bench/vectors/results.json` et `cave.json`, les tableaux dans `RESULTS.md` et `CAVE.md`. Chaque version a donné le résultat de sa référence avant d’être chronométrée (W1 les mêmes pixels que A, W2 la somme de son ordre, W3 chaque élément de `y`).

| Programme                                          | V1, rapport à la référence, médiane (intervalle à 95 %) | F, le plancher        | A/A                   | Critère                                |
| -------------------------------------------------- | ------------------------------------------------------- | --------------------- | --------------------- | -------------------------------------- |
| W1, le R60 de la caverne sur celui de C (15 tours) | 1,429 (1,222 à 1,655)                                   | 1,643 (1,394 à 1,871) | 1,000 (0,931 à 1,071) | K2 : au moins 1,4, sa borne basse 1,25 |
| W2, le temps sur celui de v0 (21 tours, 3 séries)  | 0,435 (0,417 à 0,446)                                   | 0,329 (0,312 à 0,341) | 1,021 (1,007 à 1,033) | K3 : au plus 0,5, sa borne haute 0,55  |
| W3, le temps sur celui de v0 (21 tours, 3 séries)  | 1,421 (1,371 à 1,626)                                   |                       | 1,002 (0,990 à 1,014) | K4 : au plus 1,02, sa borne haute      |

- **K1** tient sur ce que couvre le prototype : le backend direct et l’interpréteur donnent les résultats voie par voie (`vector_tests.rs`, `vectors_need_simd`), et chaque version ici ceux de sa référence ; le mode géré n’est pas construit (écart 4), donc K1 ne peut pas encore être rempli pour atterrir.
- **K2 échoue par sa borne** : V1 tient un rayon 1,429 fois celui de C, au-dessus de 1,4, mais son intervalle descend à 1,222, sous 1,25.
- **K3 tient** : le produit scalaire en vecteurs prend 0,435 du temps de la boucle scalaire.
- **K4 échoue, et de beaucoup** : là où le vectoriseur fait déjà `y = a·x + y` quatre voies à la fois, la même boucle écrite en vecteurs prend 1,421 de son temps.
- **La cause, lue dans l’IR avant la mesure (écart 6)** : chaque `vec4` et `setVec4` vérifie sa première et sa dernière voie face à une longueur qu’il relit, quatre vérifications par tour dans W2, six dans W3, là où les boucles du vectoriseur n’en ont aucune, prouvées inutiles par `bounds.rs`. F, qui n’en a aucune, est à 0,329 sur W2 là où V1 est à 0,435, et la V1 de W3 fait trois fois les vérifications de celle de W2.

**Verdict, tel que construit : v1 n’atterrit pas.** Elle remplit K3 et échoue K2 par sa borne et K4 de 40 %. La règle du protocole dit que rien n’atterrit quand K2 n’est pas rempli. La marge est nommée : les vérifications des voies d’un vecteur, que le compilateur pourrait prouver comme il prouve celles d’un scalaire (`i + 3 < xs.length` tiré de la condition de la boucle). C’est un prototype v1b, enregistré ici avant d’être construit ou mesuré, avec les mêmes programmes et critères : v1 avec les bornes de `vec4`, `setVec4`, `vec2` et `setVec2` prouvées là où la condition de la boucle couvre leur dernière voie, écrite `i + 3 < xs.length`, et vérifiées seulement ailleurs. Le propriétaire a demandé le 2026-12-16 `>>>` d’abord ; v1b le suit.

### v1b, construite, et ce qu’elle couvre, dit avant d’être chronométrée (2026-12-16)

`crates/perasc-ir/src/bounds.rs` compte désormais une boucle dont la condition est `i + k < borne`, `k` de 0 à 15, et dont le pas est `i = i + s`, `s` de 1 à `k + 1` : dedans, une vérification de `i + j`, `j` de 0 à `k`, est prouvée, sous la garde `borne <= 2147483647 - k` que l’addition de la condition ne peut pas déborder, calculée une fois avec les autres avant la boucle ; la boucle telle qu’écrite tourne quand une garde échoue, ses résultats et ses arrêts inchangés. Tests : `a_loop_of_four_lanes_proves_its_bounds` (`opt_tests.rs`, qui échoue avec un pas de `k + 2`), et le générateur du test différentiel (`crates/perasc-driver/tests/differential.rs`) étendu avec des boucles de quatre voies et de trois lectures, qui passe à 2 000 graines et échoue quand la boucle rapide oublie le `+ k`.

Les programmes : les V1b de W2 et W3 (`bench/vectors/dot-v1b.peras`, `saxpy-v1b.peras`), celles de V1 avec leurs boucles écrites `i + 3 < xs.length`. **W1 n’est pas changé par v1b** : la passe en travers de la caverne lit le mur en `o + x + k`, le décalage d’une ligne, le tour du rayon et le pixel, qu’aucune boucle comptée de `x` ne prouve ; sa V1b est sa V1, mesurée de nouveau dans les tours de cette décision avec `node scripts/bench-cave.mjs --vectors`. K2 peut alors échouer de nouveau par sa borne, comme à `bc5118d`, ce que cet enregistrement dit avant la mesure.

### v1b, mesurée (2026-12-16)

À `83b7373`, la même machine, Node 24 et Chromium 158 ; les tours dans `bench/vectors/results.json` et `cave.json` (qui remplacent ceux de `bc5118d`, gardés dans git).

| Programme                 | V1b, rapport à la référence (intervalle à 95 %) | V1 dans les mêmes tours | F                     | A/A                   | Critère                    |
| ------------------------- | ----------------------------------------------- | ----------------------- | --------------------- | --------------------- | -------------------------- |
| W1, R60 sur celui de C    | 1,417 (1,370 à 1,652), V1b est V1               |                         | 1,720 (1,625 à 1,870) | 1,000 (0,958 à 1,087) | K2 : 1,4, borne basse 1,25 |
| W2, temps sur celui de v0 | 0,345 (0,336 à 0,355)                           | 0,407 (0,399 à 0,423)   | 0,309 (0,299 à 0,315) | 1,002 (0,986 à 1,009) | K3 : 0,5, borne haute 0,55 |
| W3, temps sur celui de v0 | 1,031 (1,014 à 1,053)                           | 1,589 (1,517 à 1,672)   |                       | 1,011 (1,000 à 1,028) | K4 : 1,02, borne haute     |

- **K3 tient**, et v1b amène W2 à 12 % du plancher (0,345 contre 0,309 pour F), là où V1 était 32 % au-dessus.
- **K4 : v1b ramène la perte de W3 de 59 % à 3 %, et K4 est indéterminé.** La borne haute de V1b est 1,053, au-dessus de 1,02 ; mais la borne haute de l’A/A lui-même est 1,028, au-dessus de 1,02 aussi : le seuil de K4 est dans le bruit de cette machine, et selon la règle du constat M042 il ne décide rien ici. Ce qu’on peut dire : des vecteurs à la main ne perdent plus face au vectoriseur que de quelques pour cent sur la boucle qu’il prend le mieux.
- **K2 : le même programme, mesuré deux fois, a franchi sa borne.** La V1 de W1 a donné une borne basse de 1,222 à `bc5118d` et 1,370 ici, avec des médianes de 1,429 et 1,417 : la borne basse de 1,25 de K2 est dans ce qu’une série de 15 tours peut déplacer, le piège du constat M054. Les deux médianes sont au-dessus de 1,4.
- **K1, K5 et K6 restent à remplir avant que rien n’atterrisse** : le mode géré refuse les vecteurs (écart 4) ; `check-regression` et la facilité de W4, écrit avec le `v128` d’AssemblyScript et le `core::arch::wasm32` de Rust, ne sont pas encore lancés.

**Où en est la décision** : les vecteurs écrits à la main donnent au produit scalaire 2,9 fois la vitesse de la boucle scalaire (0,345), et un rayon de flou 1,4 fois plus large à soixante images par seconde, sans rien coûter de mesurable sur une boucle que le compilateur vectorise déjà. Pour atterrir, v1b a besoin du découpage du mode géré (K1), de `check-regression` (K5) et de la facilité de W4 (K6), puis du verdict.

### K1, K5 et K6 (2026-12-16)

- **K1, le mode géré, construit** (`crates/perasc-codegen-js/src/vectors.rs`) : chaque vecteur coupé en ses voies à la compilation, une variable JavaScript ou un temporaire chacune, rien d’alloué ; une voie `f32` arrondie à chaque étape (`Math.fround`), une voie `i32` qui boucle, `min` et `max` des flottants avec le NaN et le -0 de WebAssembly (`$vmin`, `$vmax`), un tableau lu ou écrit quatre à la fois après vérification de sa première et de sa dernière voie. Un vecteur donné à une fonction ou rendu par elle, ou tenu dans un champ ou un élément, y est refusé (E0900), comme dans la surface du prototype. Vérifié : une sonde de chaque opération (entiers qui bouclent, NaN, -0, `Infinity`, lectures hors des bornes) donne les mêmes 26 résultats dans les deux modes ; la V1 de la caverne donne les mêmes pixels que C sur cinq images et rayons, le produit scalaire et `saxpy` les mêmes valeurs ; `vectors_are_split_into_lanes` échouait sans l’arrondi des `f32`. **K1 tient** sur ce que couvre le prototype.
- **K5** : `node scripts/check-regression.mjs 43ec3b7` (le commit d’avant le code de la décision, le `>>>` de la décision 0079 entre les deux) : 438 modules comparés, aucun changé ; le temps du compilateur 0,992 (0,936 à 1,049) ; sa taille 5 271 424 → 5 413 240 octets, +141 816, dont 6 280 pour `>>>` (constat F361) : **les vecteurs coûtent au compilateur environ 135 500 octets** (+2,6 %), son vérificateur, l’IR, l’interpréteur, les deux backends possédés, le prélude Rust et le découpage géré. Constat ouvert F362, soumis au propriétaire.
- **K6, la facilité**, le produit scalaire écrit dans chaque surface (`bench/vectors/dot.peras`, `dot-v1b.peras`, `bench/vectors/ease/`) : v0 7 lignes, aucune notion ; **v1 7 lignes, 4 noms à apprendre** (`f32x4` avec les opérateurs des nombres, `splat`, `vec4`, `sum`) ; v2 7 lignes, 6 (`v128` et cinq fonctions) ; AssemblyScript 8 lignes, 6 et une adresse calculée à la main ; Rust 15 lignes, 9 avec `unsafe` et des pointeurs. **v1 passe avant v2**, moins de notions à lignes égales. Les versions AssemblyScript et Rust sont lues et comptées : leur compilation a été refusée dans cette session, donc les erreurs rencontrées en les écrivant ne sont pas mesurées, un écart dit ici.

### La surface complétée, enregistrée avant d’être construite (2026-12-22)

Le propriétaire, interrogé sur la façon de finir les types SIMD de la phase 6 : « Compléter puis atterrir », compléter la surface laissée de côté, puis atterrir avec le coût du compilateur en constat ouvert (idée I062).

- **Ajouté**, sur chaque type de vecteur où WebAssembly a l’instruction, dans le vérificateur, l’IR et son interpréteur, les deux backends possédés et le découpage géré : `abs()` et `sqrt()` (flottants) ; les comparaisons de `f32x4` et `i32x4`, `a.eq(b)`, `ne`, `lt`, `le`, `gt`, `ge`, chaque voie tous bits à un ou à zéro dans un masque `i32x4`, comme WebAssembly les donne (des méthodes, pour que `<` continue de donner un `bool`) ; `f32x4.select(mask, a, b)` et `i32x4.select(mask, a, b)`, chaque voie de `a` là où celle du masque est posée, de `b` ailleurs (`v128.bitselect`), le type écrit dans l’appel ; `f.toI32x4()` (tronqué, saturé, NaN à 0) et `i.toF32x4()`.
- **Laissé de côté, dit maintenant** : `u8x16`, un quatrième type de voie à travers chaque couche, dont aucun programme de la décision 0078 n’a besoin ; une voie choisie à l’exécution, pour laquelle WebAssembly n’a pas d’instruction (un stockage et un chargement, ou un swizzle) ; les conversions et comparaisons de `f64x2`, que WebAssembly ne donne que sur une moitié d’`i32x4` ou en masque de deux voies de 64 bits, un type que Peras n’a pas.
- **L’estimation, en construisant** (constat M069) : `abs()` et `sqrt()` construits d’abord, à travers chaque couche : +5 104 octets (5 337 200 → 5 342 304), les mêmes résultats en WebAssembly et dans un module géré, `-0`, `NaN` et le plus petit `i32` compris. **Le budget de la complétion : 20 Kio** au-dessus de `ee376c6`, pesé à chaque commit ; au-delà, le travail s’arrête et se mesure pièce par pièce.
- **Ses critères** : K1 tel qu’enregistré, chaque nouvelle opération dans le générateur du test différentiel, l’interpréteur et le découpage géré contre WebAssembly voie par voie ; K5, chaque module qui n’utilise aucun vecteur identique. K2 à K4 ne sont pas mesurés de nouveau : aucune charge de la décision n’utilise les opérations ajoutées.

### La complétion, mesurée (2026-12-22)

Construite à `ef15ff5`, le compilateur plus gros de 18 200 octets (5 337 200 → 5 355 400), dans son budget de 20 Kio. **K1** : les trois backends concordent voie par voie sur une sonde de chaque opération ajoutée (NaN, `-0`, le plus petit `i32`, un masque dont les voies ne sont pas toutes à un, une conversion saturée), le géré tenu par `the_vectors_surface_gives_what_webassembly_gives`, le prélude Rust compilé et exécuté à part ; le générateur du test différentiel utilise chaque opération ajoutée, 2 000 graines passent, un masque inversé dans `select` les fait échouer. **K5** : `node scripts/check-regression.mjs 9d6384c`, 467 modules comparés, tous identiques ; le temps de compilation 0,982 (0,881 à 1,045).

### Verdict et atterrissage (2026-12-22)

**v1b atterrit**, sur la parole du propriétaire, donnée avant la complétion : « Compléter puis atterrir ». Tel que mesuré : K1 tient dans chaque backend ; K3 tient (W2 à 0,345 de v0, la borne 0,5) ; K5 tient (chaque module sans vecteurs identique) et K6 classe v1 avant v2. **K2 et K4 ne sont pas montrés** : le R60 de W1 à 1,429 et 1,417 de celui de C, les deux médianes au-dessus de 1,4, les bornes basses de leurs intervalles à 1,222 et 1,370, de part et d’autre du 1,25 de K2 dans deux séries du même programme (constat M054), W3 à 1,031 contre un A/A de 1,011 dont l’intervalle contient la borne de 1,02. Ils ne sont pas échoués non plus ; la décision atterrit sur la parole du propriétaire avec les deux indéterminés, comme dit ici, à la façon dont la décision 0067 a atterri avec W3 ouvert.

- **Rien à retirer** : v2 a été compté sur le texte, jamais construit ; le code des options était celui de v1b.
- **Le coût** : celui des vecteurs, environ 110 840 octets du compilateur, accepté comme prix de la fonctionnalité, le constat F362 ouvert avec ce qu’il faut mesurer pour y revenir.
- **Pages** : une page du guide, [Vecteurs](../guide/vectors.md), ses deux blocs compilés par le test de la doc ; l’état, la feuille de route (le SIMD de la phase 6 barré), `agents/today.md`, les README, le journal des changements.
