# 0074 : `padStart` sur les chaînes

_Version anglaise : [../../en/decisions/0074-padstart.md](../../en/decisions/0074-padstart.md)._

_Statut : protocole enregistré le 2026-12-14, avant tout plancher, prototype ou mesure, comme le demande la règle du projet ; les planchers mesurés le même jour à `96a0c01` : celui de W1 échoue (0,931 du temps de p0 dans Node 24, son intervalle pas sous 0,90), p3i n’est donc pas construite ; celui de W2 passe (0,272), p3s peut donc l’être ; p1 et p2 sont construites quoi que donnent les planchers ; construites le 2026-12-15 à `12fc179` avec p3s et mesurées à `5261981` : **aucune option n’est gardée**, chacune échouant à K3 sur W1 (p3s de moins que les autres, 1,024, son intervalle 1,021 à 1,029), alors que p3s passe chaque autre critère (0,562 du temps de p0 sur W2) ; la condition qui a empêché de construire p3i, l’option faite pour W1, est une erreur de méthode (M068). Le 2026-12-15, le propriétaire a choisi de construire p3i comme un écart, enregistré plus bas avant toute ligne de code ; p3i et p3 mesurées avec chaque option à `64464ae` : **p3 est la seule option sous 1,02 sur W1, W2 et W3 dans Node et Chromium** (0,945, 0,539 et 0,990 du temps de p0 dans Node), mais le témoin A/A de W2 ne contient pas 1 (0,981, 0,939 à 0,989), la vitesse n’est donc pas montrée par la règle et aucune option n’est retenue ; **le propriétaire a accepté p3 le 2026-12-15 malgré ce témoin, et elle a atterri** : `padStart(width, fill)` sur les chaînes dans chaque module, p1, p2, p3s et p3i retirées. Sa portée et son estimation ont été écrites le 2026-12-09 sous le numéro 0069 sur une branche jamais fusionnée ; ce numéro et les quatre suivants ont été pris sur `main` entre-temps, elle est donc la 0074. Demandé par le propriétaire le 2026-12-14 (« Enregistre le protocole de la décision 0069 »). Elle reprend la neuvième friction que classe la [décision 0046](0046-what-to-build-next-again.md), « `String(month).padStart(2, "0")` → un pad2 écrit à la main ». Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’arrive._

## Contexte

Ce qui a été lu avant d’écrire ceci (constats M019, M064), à `cbc8b92` :

- **La friction** : le registre de la décision 0046, traduit de `bench/next/ledger.ts`, a rencontré `E0200` deux fois sur `String(month).padStart(2, "0")` ; le développeur a écrit `pad2` à la main (`bench/next/ledger.peras`, six lignes, [registre](../../../bench/next/ease/ledger.md)). `String(x)` a une réponse aujourd’hui, `x.toString()` ; `padStart` n’en a aucune, dans aucun des deux modes : elle n’est pas dans `STRING_METHODS` (`crates/perasc-check/src/builtins.rs`).
- **Sa plus proche voisine est `repeat`**, suivie de bout en bout : le `string_method` du vérificateur (une ligne), `RuntimeFn::Repeat` dans `crates/perasc-ir/src/lib.rs` (sa place dans `ALL`, 83 fonctions aujourd’hui, son nom, ses opérandes, son résultat), `text_method` dans `crates/perasc-ir/src/lower/functional.rs` (une ligne), l’oracle de l’interpréteur (`crates/perasc-ir/src/interp.rs`, quatre lignes), `str_repeat` dans `crates/perasc-runtime/runtime/buffers.wat` (17 lignes), le `$repeat` du module managed (`crates/perasc-codegen-js/src/runtime.rs`, une ligne). Le backend direct importe une fonction du runtime par son nom et n’a besoin d’aucun changement (`crates/perasc-codegen-wasm/src/lib.rs`, `BufOp::Runtime`) ; le backend Rust ne compile aucune chaîne.
- **L’IR, imprimé avant d’écrire ce protocole** (M064 ; `perasc_driver::compile_ir`, puis `perasc_ir::optimize`, identiques avant et après ici), des façons dont un utilisateur complète aujourd’hui :
  - à la main sur un entier, `` `0${n}` `` sous un `if` : un tampon, les chiffres écrits dedans (`fmt_int_len`, `fmt_int_append`, décision 0017), sans chaîne à eux ;
  - à la main sur un flottant, comme le `pad2(n: f64)` du registre : `fmt_float` fait une chaîne, le gabarit une seconde dans laquelle la première est copiée, puis la première est libérée, deux tampons là où un suffirait (constat F342, inscrit avec cette décision) ; et le gabarit de l’appelant copie le résultat de `pad2` une troisième fois ;
  - avec `fill.repeat(width - s.length) + s` : `str_repeat` fait un tampon, le `+` un second, le premier est libéré ;
  - dans un gabarit, `` `2026-${"0".repeat(2 - ms.length)}${ms}` ``, pareil : chaque `repeat` un tampon à lui, libéré après que le tampon du gabarit est rempli.
    Un `padStart` a une place évidente dans cet IR : `ExprKind::Buf(BufOp::Runtime(RuntimeFn::PadStart), [s, width, fill])`, opérandes une chaîne prêtée, un `i32`, une chaîne prêtée, résultat une chaîne possédée, la même forme que celle de `Replace` avec un entier au milieu. Aucune nouvelle sorte de place, aucun nouveau type, aucune règle de possession : les chemins d’écriture de l’abaissement ne sont pas touchés (le piège de F016).
- **L’élagage** (`crates/perasc-runtime/src/prune.rs`) ne garde que les fonctions du runtime qu’un module appelle : un module qui n’appelle pas `padStart` garde les octets qu’il a aujourd’hui.
- **`length` compte des octets dans un module owned, des unités UTF-16 dans un managed** (décision 0008, constat F309, décision 0056) : la largeur de `padStart` en hérite. Sur l’ASCII les deux s’accordent ; au-delà elles diffèrent, comme `length` le fait déjà.
- **La [décision 0070](0070-short-strings-without-a-block.md)**, les chaînes courtes tenues dans un mot sans bloc, a ses planchers mesurés et aucune option conçue : si elle arrive avant que ce protocole soit exécuté, les compléments de deux octets de W1 et W3 n’allouent rien dans p0 non plus, et les rapports ici changent. Ce protocole est exécuté à un commit nommé et dit lequel.

## Ce qu’un utilisateur a sans elle (constat M053)

`pad2` écrit à la main pour une largeur connue et petite, ou `fill.repeat(width - s.length) + s` pour toute largeur, qui prend le remplissage entier (aucune coupe quand il est plus long qu’un caractère) et coûte deux allocations. p0 ci-dessous est ce qu’un utilisateur écrit, à la façon dont la traduction de la décision 0046 l’a écrit.

## Le sens, le même dans chaque option

- `s.padStart(width: i32, fill: String): String` : quand `s.length >= width` ou que `fill` est vide, une copie de `s` ; sinon `fill` répété et coupé à `width - s.length`, puis `s` ; comme celle de JavaScript.
- Dans un module owned, une coupe à l’intérieur d’un caractère de `fill` recule à son début, comme le fait `slice`, si bien que le résultat est un texte valide et peut être jusqu’à trois octets plus court que `width`.
- Une largeur au-delà de ce qu’un bloc contient arrête le programme comme `repeat` le fait (`TOO_LARGE`).
- **Les deux arguments requis** : une méthode intégrée a une liste fixe de paramètres (`Method { params }`) ; une seconde arité est un changement du vérificateur à part entière. La forme à un argument, `padStart(8)`, donne un diagnostic qui écrit `padStart(8, " ")`.
- **Pas dans cette décision** : `padEnd` (la même fonction avec un opérande de plus ; ajoutée à la même étape si `padStart` arrive, son propre A/B sinon), et `String(x)` (`x.toString()` existe ; faire nommer celle-ci par `E0200` est un changement de diagnostic).

**Vérifié par du code avant d’être enregistré** (constat M003) : la règle ci-dessus, écrite deux fois en JavaScript, en unités UTF-16 et en octets UTF-8 avec la coupe reculée, donne le résultat de `String.prototype.padStart` sur 100 000 cas ASCII aléatoires (largeurs de -5 à 24, remplissages de 0 à 3 caractères), dans les deux façons. Sa première version coupait mal les octets sur un remplissage de deux octets et écrivait un caractère de remplacement ; la règle telle qu’écrite est la seconde. Quatre cas au-delà de l’ASCII font référence, owned et managed :

| `s`    | `width` | `fill` | Owned (octets) | Managed, celui de JavaScript |
| ------ | ------: | ------ | -------------- | ---------------------------- |
| `"ab"` |       5 | `"·"`  | `"·ab"`, 4     | `"···ab"`                    |
| `"ab"` |       6 | `"·"`  | `"··ab"`, 6    | `"····ab"`                   |
| `"é"`  |       4 | `"x"`  | `"xxé"`, 4     | `"xxxé"`                     |
| `"ab"` |       7 | `"é·"` | `"é·ab"`, 6    | `"é·é·éab"`                  |

## Les options

- **p0. Comme aujourd’hui** : `pad2` à la main, ou `repeat` et `+`.
- **p1, une fonction du runtime** : `str_pad_start(s, width, fill) -> owned` dans `buffers.wat`, une allocation de la taille exacte ; `padStart` dans le module managed est celle de JavaScript (`PERAS_PROTO_PAD=p1`).
- **p2, abaissée vers ce qui existe** : le compilateur écrit lui-même le `repeat`, le `slice` (pour la coupe) et le `+` de p0 ; aucun octet de runtime en plus, trois allocations quand le remplissage est coupé, deux sinon (`PERAS_PROTO_PAD=p2`).
- **p3s, une chaîne complétée dans le gabarit** : p1, et quand le résultat de `padStart` va droit dans un gabarit ou un `+`, une pièce à elle dans `template()` (`crates/perasc-ir/src/lower/format.rs`, `enum Piece`) : sa place est `max(width, s.length)`, le remplissage et `s` ajoutés dans le tampon du gabarit par `str_pad_append`, sans chaîne à eux (`PERAS_PROTO_PAD=p3s`).
- **p3i, les chiffres d’un entier complétés dans le gabarit** : p1, et `n.toString().padStart(w, f)` sur un entier dans un gabarit écrit les chiffres complétés (`fmt_int_pad_len`, `fmt_int_pad_append`), comme la décision 0017 les écrit sans complément, sans aucune chaîne (`PERAS_PROTO_PAD=p3i`).
- **p3** : p3s et p3i ensemble (`PERAS_PROTO_PAD=p3`). Chaque partie est mesurée seule et les deux ensemble (constat M043).

Le module managed reçoit le `padStart` de JavaScript sous chaque option sauf p0 ; sa seule autre voie, une aide de la glue, n’est pas une option : elle serait plus lente que celle du moteur et ferait grandir la glue (F320).

## L’estimation, avant tout prototype

D’après le code lu et l’IR imprimé ci-dessus ; un chiffre ici est un dimensionnement, une construction sur une machine, « non montré » selon la grille de la décision 0054 tant que ce protocole ne l’a pas mesuré.

| Option | Fichiers touchés                                                                                                                 | Lignes, environ                                           | Travail, environ    | Octets de runtime dans un module qui l’appelle                                                                                                                                                                                                         |
| ------ | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| p1     | vérificateur (2 lignes), IR (`RuntimeFn`, 6), abaissement (1), interpréteur et `text` (20), `buffers.wat` (35 à 40), managed (1) | 70 de code, 80 à 120 de tests, docs dans les deux langues | une session         | 200 à 400 : à `cbc8b92`, l’usage de `str_repeat` mesuré à 380 de plus que `toString()` seul (3 791 et 3 411 octets, TLSF lié), celui de `toUpperCase()` à 191, celui de `slice()` à 247 ; `str_pad_start` lit deux longueurs de plus et coupe une fois |
| p2     | vérificateur, abaissement (30, une condition et jusqu’à trois opérations)                                                        | 40 de code, les mêmes tests                               | une demi-session    | aucun de plus que `repeat` et `slice`                                                                                                                                                                                                                  |
| p3s    | p1, et la `Piece` de `format.rs` (une variante, sa place, son ajout), une fonction du runtime                                    | p1 et 60 à 90                                             | une session de plus | ceux de p1 et 100 à 200                                                                                                                                                                                                                                |
| p3i    | p1, et la `Piece` de `format.rs`, deux fonctions du runtime à côté de `fmt_int_len` et `fmt_int_append`                          | p1 et 60 à 90                                             | une session de plus | ceux de p1 et 100 à 200                                                                                                                                                                                                                                |
| toutes | un module qui n’appelle pas `padStart`                                                                                           |                                                           |                     | 0, par l’élagage ; `check-regression` doit lire chacun de ces modules identique                                                                                                                                                                        |

Le compilateur grandit des fonctions assemblées (le module de l’allocateur contient toutes les fonctions du runtime) et des lignes du vérificateur : quelques centaines d’octets pour p1. Sa vitesse ne devrait pas bouger : un nom de plus dans un `match`, une fonction de plus dans un runtime déjà analysé une fois ; le piège de `used_helpers` (F320) ne s’applique pas, `padStart` n’ajoute aucune aide à la glue managed. Les pièces de p3 changent l’abaissement du gabarit, que le test différentiel ne voit pas (M026) : leurs tests sont de bout en bout.

## Les planchers d’abord (constat M041)

Chaque plancher est écrit à la main en Peras avec la disposition qu’une option ferait produire au compilateur, son résultat celui du programme, octet pour octet, committé dans `bench/pad/` avant tout prototype :

- **Le plancher de W1, la disposition de p3i** : la date écrite par quatre gabarits sous des `if`, un pour chacun de `m < 10` et `d < 10`, les chiffres des entiers écrits dans le tampon de la ligne et le `"0"` une pièce de texte statique ; aucune chaîne du mois ni du jour.
- **Le plancher de W2, la disposition de p3s** : les compléments de chaque largeur et de chaque remplissage faits une fois, avant la boucle, dans un tableau, et chaque cellule écrite `` `${pads[k]}${s}` ``, les deux prêtés dans le tampon de la ligne ; aucune chaîne de la cellule complétée.

p3i n’est construite que si le plancher de W1 prend au plus 0,90 du temps de p0, et p3s que si celui de W2 le fait, tout l’intervalle à 95 % sous 0,90 ; un plancher qui échoue est la mesure de son option, inscrite, et l’option n’est pas construite. p1 et p2 sont construites quoi que donnent les planchers : elles apportent la capacité, et les planchers ne les bornent pas.

## Les programmes

Chacun écrit d’abord en TypeScript, comme un développeur le fait, puis traduit en Peras sous chaque option comme la décision 0046 a traduit, par des passes de `perasc check` jusqu’à ce qu’il se construise ; chaque version donne le résultat du TypeScript.

- **W1, des dates** (`bench/pad/w1.peras`, `w1.ts`) : 1 000 000 de dates `yyyy-mm-dd` faites de trois `i32` tirés par le générateur de la décision 0046, chaque ligne complétée deux fois, `String(m).padStart(2, "0")` en TypeScript ; le résultat le nombre de lignes et une empreinte de leurs octets, pour qu’aucune chaîne ne passe à JavaScript dans la boucle. p0 est un `pad2(n: i32): String` tel qu’un utilisateur l’écrit.
- **W2, un tableau** (`bench/pad/w2.peras`, `w2.ts`) : 100 000 lignes de trois cellules lues dans un tableau de 64 mots, complétées aux largeurs 8, 12 et 20, deux avec le remplissage `" "` et une avec `"·"` (deux octets en UTF-8, coupé aux largeurs impaires dans un module owned) ; le résultat une empreinte. p0 est `fill.repeat(k / fill.length) + s` sous `if (k > 0)`, qui donne le résultat de la règle de coupe pour un remplissage d’un caractère.
- **W3, le registre** (`bench/next/ledger.peras`) : `pad2(month)` écrit `month.toString().padStart(2, "0")`, le reste inchangé, contre la version avec `pad2` (p0) et `ledger.ts`, avec les entrées de la décision 0046 (`scripts/bench-next.mjs` : 20 000 lignes). Son mois est un `f64` : c’est le cas du flottant du contexte, où p1 fait autant de chaînes que p0.
- **Gardés, aucun ne peut changer** : chaque module du dépôt par `check-regression`, dont aucun n’appelle `padStart`.

## Ce qui est mesuré, enregistré maintenant

La mesure est faite par un script committé, `scripts/bench-pad.mjs`, à un commit nommé ; il écrit `bench/pad/results.json`, avec le commit, la machine, les versions de Node et de Rust et le temps brut de chaque tour, et `RESULTS.md` à côté (décision 0054, C1) ; chaque intervalle par `scripts/stats.mjs`. Son `--check` exécute chaque ligne de la mesure avec un petit tour (constat M060). Chaque module owned est construit par le `target/release/perasc` de ce commit, optimisé, avec l’allocateur TLSF, chaque option par son `PERAS_PROTO_PAD` (constat M029) ; le TypeScript par la même construction que `scripts/bench-next.mjs`.

1. **La justesse, avant tout temps pris** : chaque version de chaque programme donne le résultat du TypeScript, deux fois sur une même instance (constat M035), dans les deux modes ; les quatre cas de référence ci-dessus donnent leur ligne dans chaque mode ; 100 000 `(s, width, fill)` ASCII aléatoires, largeurs de -5 à 24 et remplissages de 0 à 3 caractères, donnent le `padStart` de JavaScript dans les deux modes, le module owned à côté de l’oracle de l’interpréteur ; le test différentiel passe avec `PERAS_DIFFERENTIAL_SEEDS=2000` sous chaque option, son générateur étendu avec `padStart` sur des chaînes du programme et sur le `toString()` d’un entier, et échoue avec la fonction du runtime de chaque option cassée exprès (constat M015) ; aucun bloc n’est laissé vivant ni lu après sa libération, sous l’allocateur de débogage (`__perasHeap.checkLeaks()`).
2. **Le bruit, d’abord** : trois passes A/A, p0 contre lui-même à 21 tours, sur W1 et W2, chaque instance chargée à tour de rôle à chaque place (constat M061) ; le plus petit effet détectable est la plus grande demi-largeur de leurs intervalles à 95 % (décision 0054, C2). S’il dépasse 0,01, la moitié de la distance de 1 à la borne de 1,02 ci-dessous, les tours sont augmentés jusqu’à ce qu’il ne la dépasse plus, 101 au plus, et le nombre retenu est écrit ici avant que les options soient chronométrées ; si 101 tours ne le ramènent pas sous 0,01, la borne de 1,02 reste et un intervalle qui la chevauche donne « non montré ».
3. **La vitesse** : dans Node 24, dans un même processus, p0, p0 de nouveau, chaque option construite et chaque plancher, l’ordre alterné tour par tour, deux appels d’échauffement par version à chaque tour, rien d’autre en cours (décision 0054, G7). Le rapport à p0 pris tour par tour, sa médiane et son intervalle à 95 % par un bootstrap de 10 000 tirages. W1 et W2 de nouveau dans Chromium, un second moteur (G10), qui ne décide rien seul. Le module managed de W1 et W2 est chronométré contre le TypeScript comme garde, qui ne décide rien : sous p1, il appelle la même fonction.
4. **La charge CPU** : le temps pendant lequel un cœur est tenu occupé sur la boucle de chaque version, `process.cpuUsage` sur le temps écoulé, comme la décision 0012 le mesure.
5. **La mémoire et les octets** : la taille de chaque module, brute et gzippée, sous chaque option, par `check-regression` ; la mémoire du module à la fin de la boucle, et les blocs laissés vivants sous l’allocateur de débogage, pour chaque programme chronométré.
6. **Le compilateur** : son temps par `check-regression` (rapport médian au plus 1,05) et sa taille, sous chaque option.
7. **La facilité** : W1, W2 et W3 écrits en p0 et avec `padStart` : lignes, notions à apprendre au-delà du TypeScript, erreurs rencontrées à chaque passe de `perasc check`, comptées comme la décision 0046 les compte (`bench/next/ease/`).

## Les critères, enregistrés maintenant

Une option est gardée quand tous ceux-ci tiennent :

- **K1, la justesse** : chaque résultat est le même, cas de référence et cas aléatoires compris ; le test différentiel passe et échoue quand l’option est cassée ; aucun bloc n’est laissé vivant ni lu après sa libération, sur chaque programme et chaque test.
- **K2, la facilité** : W1, W2 et W3 avec `padStart` ne rencontrent aucune erreur de `padStart` ni de `String`, et chacun est plus court que son p0, en lignes ; aucune notion n’est apprise que le TypeScript n’a pas.
- **K3, la vitesse** : W1, W2 et W3 prennent chacun au plus 1,02 du temps de p0, le haut de l’intervalle au plus 1,02, l’intervalle du témoin A/A contenant 1 : un utilisateur qui écrit comme en TypeScript ne paie pas plus qu’un qui complète à la main.
- **K4, les octets** : chaque module qui n’appelle pas `padStart` est identique (`check-regression`, constat M038) ; un module qui l’appelle grandit d’au plus les 400 octets de p1, rien de plus que `repeat` et `slice` pour p2, et 200 de plus pour p3s ou p3i chacune.
- **K5, la mémoire** : au plus 1,10 fois celle de p0, ou une page de 64 Kio de plus (constat M037).
- **K6, le compilateur** : pas plus lent que 1,05 ; sa taille rapportée, et sa croissance inscrite comme constat ouvert le jour où l’option arrive (règle de F231).

Un intervalle qui chevauche un seuil donne « non montré », jamais une réussite (constat M001). Parmi les options gardées, celle qui ajoute le moins d’octets à un module qui l’appelle : p2, puis p1, puis p3s ou p3i, puis p3 ; une plus grande n’est choisie que si elle prend au plus 0,90 du temps de la plus petite sur W1 ou W2, tout son intervalle sous 0,90. Si aucune option n’est gardée, rien n’arrive et la décision dit pourquoi.

**Attendu, sans rien décider** : p1 sur W1 fait une chaîne des chiffres et une du complément, là où le `pad2` de p0 en fait une : p1 peut échouer à K3 là, et c’est p3i qui le passerait. Sur W3, un mois flottant, p1 fait autant de chaînes que p0.

## Ce que ceci ne peut pas montrer, dit maintenant

- **Une seule famille de moteurs** : Node et Chromium sont tous deux V8 ; Firefox et WebKit ne sont pas exécutés (G10 pour V8 seulement).
- **L’unité de la largeur diffère entre les modes au-delà de l’ASCII** ; cette décision ne la change pas (c’est celle de la décision 0056), et les cas de référence disent comment.
- **La forme à un argument** est laissée à un changement du vérificateur qui donnerait une valeur par défaut aux méthodes intégrées ; son absence est une friction qui reste.
- **W1 et W2 sont écrits pour cette décision** ; W3 est le seul programme écrit avant elle, et ses compléments sont une petite part de son temps : K3 le garde, on n’en attend pas de gain.

## Registre

### Un écart avant tout temps pris : le texte de W2 contre le TypeScript (2026-12-14)

Le protocole demandait que chaque version de chaque programme donne le résultat du TypeScript. W2 ne le peut pas, par le sens qu’il enregistre : sa colonne « · » est complétée en octets dans un module owned et en unités UTF-16 en TypeScript, la différence que montrent les cas de référence. Écrit avant tout temps pris, `scripts/bench-pad.mjs` compare les versions owned de W2 au texte de p0, en entier, et le texte de p0 à celui du TypeScript sur les colonnes ASCII, la première et la troisième, ligne par ligne ; W1, tout en ASCII, est comparé en entier, sa somme de contrôle aussi. C’est le « ne peut pas montrer » de la décision elle-même, appliqué à W2 ; rien d’autre ne change.

### Les planchers, mesurés (2026-12-14)

À `96a0c01`, par `node scripts/bench-pad.mjs` ([RESULTS.md](../../../bench/pad/RESULTS.md), [A/A](../../../bench/pad/AA.md), [Chromium](../../../bench/pad/RESULTS-chromium.md)) ; Intel Xeon à 2,10 GHz, 4 cœurs ; Node 24.22.3 ; rustc 1.99.1 ; 21 tours, l’ordre alterné, deux appels d’échauffement par version à chaque tour ; l’IR de chaque plancher lu avant tout temps (aucun ne fait de chaîne d’un complément), et le texte de chaque version vérifié d’abord.

**Le bruit d’abord** : trois passes A/A, p0 contre lui-même. Le plus petit effet détectable est 0,048 sur W1 et 0,021 sur W2, tous deux sous les 0,05 que demande la borne de 0,90 des planchers ; chaque intervalle A/A contient 1. Aucun n’est sous les 0,01 que demande la borne de 1,02 de K3 : les tours des options sont augmentés comme le dit l’étape 2, avant qu’elles soient chronométrées.

| Programme      | Plancher / p0, Node 24 (intervalle à 95 %) | Témoin A/A            | Chromium 158, un second moteur | Verdict                                       |
| -------------- | ------------------------------------------ | --------------------- | ------------------------------ | --------------------------------------------- |
| W1, des dates  | 0,931 (0,927 à 0,963)                      | 0,995 (0,969 à 1,027) | 0,918 (0,894 à 0,939)          | **échoue** : l’intervalle n’est pas sous 0,90 |
| W2, un tableau | 0,272 (0,266 à 0,273)                      | 1,024 (0,983 à 1,066) | 0,256 (0,241 à 0,262)          | **passe**                                     |

- **p3i n’est pas construite**, par la règle enregistrée : sans aucune chaîne du mois ni du jour, W1 gagne au plus 7 %. Le plancher est la mesure de p3i. Où va plutôt le temps de W1 : l’arithmétique du générateur en `f64` et, à chaque ligne, `` out += `…` `` qui fait de la ligne un tampon à elle avant de l’ajouter, de même dans chaque version (constat F343, inscrit aujourd’hui).
- **p3s peut être construite** : avec les compléments prêtés dans la ligne, W2 prend le quart du temps de p0 ; le `pad` de p0 fait une chaîne par `repeat`, une autre par `+`, et la ligne la copie.
- **p1 et p2 sont construites quoi que donnent les planchers**, comme enregistré ; puis les options sont chronométrées contre p0 dans les mêmes tours que les planchers (constat M048).
- Le CPU sur le temps écoulé est de 0,99 à 1,00 pour chaque version : un cœur, aucun thread. La mémoire à la fin est la même pour chaque version d’un programme dans chaque moteur.

### Le bruit pour les options, avant qu’elles soient chronométrées (2026-12-15)

À `12fc179`, les prototypes committés, par `node scripts/bench-pad.mjs --aa --rounds 101 --tag r101` ([AA-r101.md](../../../bench/pad/AA-r101.md)), Node 24 : à 21 tours, le plus petit effet détectable était 0,048 sur W1, au-dessus des 0,01 que demande la borne de 1,02 de K3 ; à 101 tours, le maximum que permet l’étape 2, il est de **0,0043 sur W1, 0,0071 sur W2 et 0,0055 sur W3**, chacun sous 0,01. **Les options sont chronométrées à 101 tours.** Le témoin A/A de W3 ne contient pas 1 dans deux de ses trois passes (0,995, 0,989 à 1,000 ; 0,995, 0,991 à 0,997 ; 0,991, 0,985 à 0,996) : l’instance chargée en second est jusqu’à 1 % plus rapide, le biais du constat M061. K3 demande que l’intervalle du témoin contienne 1 dans la passe des options elle-même ; là où il ne le contient pas, le verdict du programme sur la vitesse est « non montré », comme enregistré, et les rapports des options sont lus à côté de celui du témoin.

### Les options, mesurées (2026-12-15)

À `5261981`, par `node scripts/bench-pad.mjs --rounds 101 --tag options` ([RESULTS-options.md](../../../bench/pad/RESULTS-options.md) ; [Chromium](../../../bench/pad/RESULTS-options-chromium.md) ; le bruit, [AA-r101.md](../../../bench/pad/AA-r101.md)) ; Intel Xeon à 2,30 GHz, 4 cœurs ; Node 24.22.3 ; Chromium 158 ; rustc 1.99.1 ; 101 tours, l’ordre alterné, deux appels d’échauffement par version à chaque tour. p3i n’a pas été construite (son plancher a échoué, plus haut).

**La justesse d’abord (K1), passée par chaque option** : avant tout temps, la fixture du prototype sous p1, p2 et p3s, construite pour la production, a donné à ses cas de référence et à 100 000 cas ASCII aléatoires leur texte, seuls et dans un gabarit, sous l’allocateur de débogage sans bloc laissé vivant, et à ses cas ASCII dans un module managed ; `crates/perasc-driver/tests/heap.rs` donne la même chose dans l’interpréteur et en WebAssembly, et échoue avec chaque option cassée exprès (la coupe du runtime, le `slice` de p2, la largeur de p3s) ; le test différentiel passe 2 000 graines sous chaque option, deux instructions de `padStart` dans son générateur, et échoue à la graine 2 avec la coupe du runtime cassée ; chaque version de W1, W2 et W3 donne le texte de p0 deux fois sur une même instance, et ceux de W1 et W3 sont ceux du TypeScript.

| Programme                   | p1                        | p2                    | p3s                       | Plancher     | Témoin A/A            |
| --------------------------- | ------------------------- | --------------------- | ------------------------- | ------------ | --------------------- |
| W1, des dates (entiers)     | 1,115 (1,112 à 1,119)     | 1,158 (1,152 à 1,162) | 1,024 (1,021 à 1,029)     | 0,934        | 1,000 (0,996 à 1,003) |
| W2, un tableau              | **0,820** (0,818 à 0,822) | 1,041 (1,034 à 1,045) | **0,562** (0,560 à 0,563) | 0,273        | 1,000 (0,997 à 1,002) |
| W3, le registre (flottants) | **0,999** (0,995 à 1,002) | 1,027 (1,024 à 1,031) | **0,996** (0,989 à 1,000) | –            | 1,000 (0,996 à 1,002) |
| Chromium 158 : W1, W2, W3   | 1,121, 0,829, 0,989       | 1,151, 1,083, 1,013   | 1,026, 0,486, 0,988       | 0,926, 0,261 | 1,000, 0,997, 0,997   |

Rapports au temps de p0 dans Node 24, médiane et intervalle à 95 % ; en gras, ceux dont tout l’intervalle est au plus 1,02. L’intervalle de chaque témoin contient 1 dans cette passe.

- **K2, la facilité, passée par chaque option** : avec `padStart`, W1 prend 34 lignes de code contre 40 pour p0, W2 29 contre 36, W3 92 contre 98 ; aucune erreur rencontrée au premier `perasc check` de chacun, sous chaque option ; les notions sont celles du TypeScript lui-même (`padStart`, et `toString()` là où TypeScript écrit `String(x)`, comme p0 le faisait déjà). Le registre, tel que la décision 0046 l’a traduit, a rencontré `E0200` deux fois là où `padStart` manquait.
- **K3, la vitesse, échouée par chaque option** : chacune prend plus de 1,02 du temps de p0 sur W1, p3s de moins que les autres, 1,024. Sur W1, `m.toString().padStart(2, "0")` fait des chiffres une chaîne avant de les compléter, là où le `pad2` de p0 les écrit dans sa chaîne unique ; p3s retire la chaîne du complément, pas celle des chiffres. p3i, qui écrirait les chiffres complétés sans aucune chaîne, est l’option dont le protocole attendait qu’elle passe W1 (plus haut), et elle n’a pas été construite : la condition du plancher demandait un gain de 10 % sur p0 là où K3 demande de ne pas perdre 2 % (constat M068). p2 échoue aussi sur W2 et W3.
- **K4, les octets** : chaque module du dépôt est identique sous chaque option (`check-regression` contre `673a506` : 416 comparés, aucun plus grand ni plus petit). Un module qui appelle `padStart` grandit de : p1 361 octets sur W1 (dans les 400), 100 de moins sur W2, 10 de moins sur W3 ; p3s 153 octets sur W1, 312 de moins sur W2, 146 de moins sur W3 ; **p2 1 952 de plus sur W1** et 2 888 sur W2, échouant à K4.
- **K5, la mémoire, passée par chaque option** : la même à la fin de la boucle pour chaque version d’un programme, dans chaque moteur.
- **K6, le compilateur** : pas plus lent sous aucune option (rapports médians 1,005, 1,009, 1,004, chaque intervalle contenant 1) ; **18 992 octets de plus** (5 242 424 à 5 261 416), le même binaire pour les trois options, cinquante fois l’estimation (constat M069).
- Le CPU sur le temps écoulé est de 1,00 pour chaque version : un cœur, aucun thread.

### Verdict par la règle enregistrée (2026-12-15)

**Aucune option n’est gardée** : chacune échoue à K3 sur W1. Par la règle enregistrée, rien n’arrive, et `padStart` reste absente de Peras ; les prototypes, derrière `PERAS_PROTO_PAD`, sont retirés quand le propriétaire confirme ce verdict, leur code dans git à `12fc179` et leurs chiffres ici.

Ce que la mesure dit au-delà du verdict, pour le propriétaire, et qui n’est pas un verdict : p3s passe chaque critère sauf K3 sur W1, qu’elle manque de 0,004 (1,024, 1,021 à 1,029) ; elle prend 0,562 du temps de p0 sur W2 et laisse W3 tel quel. L’option qui passerait W1 est p3i, que la condition du constat M068 a empêché de construire. Deux voies reviennent au propriétaire, chacune un écart au protocole : construire p3i et mesurer p3s avec elle, dans les mêmes tours ; ou garder le verdict.

### Un écart choisi par le propriétaire : p3i construite (2026-12-15)

Le propriétaire a choisi le 2026-12-15, après le verdict ci-dessus (« Inscrit p3i »), de construire p3i, que la condition du plancher avait empêché de construire (constat M068). Enregistré ici avant toute ligne de code :

- **Ce que couvre p3i** : dans un gabarit, `n.toString().padStart(width, fill)` où `n` est un entier que le gabarit écrit déjà sans chaîne (le `Piece::Int` de `crates/perasc-ir/src/lower/format.rs` : chaque type entier sauf `u64`), écrit par une seule fonction du runtime, `fmt_int_pad_append(out, n, width, fill)`, les chiffres complétés dans le tampon du gabarit comme `str_pad_append` complète une chaîne ; sa place est la plus grande de `width` et de `fmt_int_len(n)`. Le signe fait partie du texte, comme `String(-5).padStart(3, "0")` donne `"0-5"` en JavaScript. Partout ailleurs, `padStart` est celle de p1.
- **Chaque partie seule et les deux ensemble** (constat M043) : p3i (p1 et les chiffres complétés), et p3 (p3s et p3i), par `PERAS_PROTO_PAD=p3i` et `PERAS_PROTO_PAD=p3`.
- **Les mêmes tours pour chaque version** (constat M048) : p0, p0 de nouveau, p1, p2, p3s, p3i, p3 et les planchers, à 101 tours, dans Node 24 puis dans Chromium, par `scripts/bench-pad.mjs` ; les chiffres ci-dessus sont gardés, ceux de cette passe sont ceux que lit le verdict.
- **Les critères ne changent pas** : K1 à K6, l’ordre du choix et son 0,90 ; les tests de K1 étendus aux entiers complétés dans un gabarit (des négatifs, des largeurs sous et au-dessus des chiffres, un remplissage vide et un au-delà de l’ASCII), dans la fixture et dans le générateur du test différentiel, chacun échouant avec la fonction du runtime de p3i cassée exprès.
- **Attendu, sans rien décider** : sur W1, p3i écrit ce qu’écrit le plancher de W1, 0,934 du temps de p0 ; sur W2 et W3, qui ne complètent aucun entier, p3i est p1 et p3 est p3s.
- **La croissance du compilateur se mesure en le construisant** (constat M069), jamais par estimation : `check-regression` sous p3i et p3.

### p3i et p3, mesurées avec toutes les options (2026-12-15)

Construites à `64464ae`, chronométrées dans les mêmes tours que p1, p2 et p3s, 101 tours, l’ordre alterné ([RESULTS-options-p3i.md](../../../bench/pad/RESULTS-options-p3i.md), chaque tour dans [results-options-p3i.json](../../../bench/pad/results-options-p3i.json) ; Chromium 158 pour G10, [RESULTS-options-p3i-chromium.md](../../../bench/pad/RESULTS-options-p3i-chromium.md)). Avant tout chronomètre, les cas de la fixture et 100 000 cas aléatoires ont donné leur texte sous chaque option, sur l’allocateur de débogage sans bloc laissé vivant, et ses cas ASCII dans un module géré. Le temps sur celui de p0, médiane (intervalle à 95 %) :

| Programme, Node 24 | p1    | p2    | p3s   | p3i   | p3                        | Plancher | p0 encore (A/A)       |
| ------------------ | ----- | ----- | ----- | ----- | ------------------------- | -------- | --------------------- |
| W1, des dates      | 1,111 | 1,144 | 1,023 | 0,946 | **0,945** (0,944 à 0,947) | 0,931    | 1,000 (0,998 à 1,002) |
| W2, un tableau     | 0,783 | 1,029 | 0,540 | 0,791 | **0,539** (0,522 à 0,550) | 0,264    | 0,981 (0,939 à 0,989) |
| W3, le registre    | 1,015 | 1,023 | 0,983 | 1,019 | **0,990** (0,980 à 0,999) | aucun    | 0,996 (0,983 à 1,005) |

| Programme, Chromium 158 | p1    | p2    | p3s   | p3i   | p3                        | p0 encore (A/A)       |
| ----------------------- | ----- | ----- | ----- | ----- | ------------------------- | --------------------- |
| W1, des dates           | 1,072 | 1,171 | 1,005 | 0,942 | **0,942** (0,939 à 0,945) | 1,001 (0,999 à 1,004) |
| W2, un tableau          | 0,746 | 1,075 | 0,497 | 0,746 | **0,506** (0,502 à 0,508) | 0,982 (0,974 à 0,988) |
| W3, le registre         | 1,010 | 1,006 | 0,986 | 1,003 | **0,971** (0,965 à 0,979) | 1,005 (0,997 à 1,009) |

- **p3 est la seule option sous 1,02 sur les trois programmes dans les deux moteurs**, et la seule dont l’intervalle reste sous 1 sur chacun : W1 0,945, W2 0,539, W3 0,990 dans Node ; 0,942, 0,506 et 0,971 dans Chromium. p3i seule échoue à K3 sur W3 dans Node (1,019, son intervalle jusqu’à 1,026) ; p3s seule y échoue sur W1 (1,023).
- **Par la règle enregistrée, la vitesse n’est toujours pas montrée** : K3 demande que l’intervalle du témoin A/A contienne 1, et celui de W2 ne le contient pas, ni dans Node (0,981, 0,939 à 0,989) ni dans Chromium (0,982, 0,974 à 0,988). Le second p0 est environ 2 % plus rapide que le premier sur W2, un programme de 14 à 23 ms par tour, là où la borne demande 1 % : l’ordre alterne, la cause n’est donc pas l’ordre seul, et elle n’est pas mesurée. Le verdict par la règle est qu’aucune option n’est retenue.
- **Octets** : sous p3, le module de W1 fait 5 713 octets (5 729 pour p0), celui de W2 5 861 (6 156), celui de W3 17 192 (17 321) : chaque programme écrit avec `padStart` livre moins d’octets que le même programme complété à la main.

### La décision du propriétaire : p3 atterrit (2026-12-15)

Le 2026-12-15, le propriétaire a accepté p3 malgré le témoin de W2 (« Accepte p3 malgré le témoin de W2 »). C’est la décision du propriétaire, non celle de la règle : la règle donne « non montré » pour la vitesse, et c’est dit ici. Ce qui est montré dans tous les cas : K1 (la justesse, plus bas), K2 (chaque programme plus court avec `padStart`), K4 (plus bas), K5 (la mémoire la même sur chaque programme), et sur W1 et W3, où les témoins contiennent 1, p3 à 0,945 et 0,990 du temps de p0.

**Atterri** : `padStart(width, fill)` sur une chaîne, dans les modules possédés et gérés, sans variable d’environnement. Un appel est le `str_pad_start` du runtime ; dans un gabarit, le complément d’une chaîne est écrit dans le tampon du gabarit (`str_pad_append`) et le `toString()` d’un entier complété comme ses chiffres, sans chaîne (`fmt_int_pad_append`). `fill` est obligatoire : `s.padStart(4)` donne E0214, dont la correction écrit `, " "`. p1, p2, p3s et p3i sont retirées du compilateur avec `PERAS_PROTO_PAD`, leurs chiffres gardés plus haut et leur code dans git (`64464ae`) ; `scripts/bench-pad.mjs` construit depuis le p3 du compilateur.

**Une croissance de chaque module, trouvée et fermée avant l’atterrissage** (constat F355) : `fmt_int_pad_append(out, n, width, fill)` prenait `(i32, i64, i32, i32) -> ()`, une signature qu’aucune autre fonction du runtime n’a, et `link.rs` garde entiers les types du runtime ; 340 modules sur 418 grandissaient donc de 7 octets, les octets de ce seul type, `padStart` ou non (`check-regression 673a506` sous p1). L’entier vient désormais en dernier, `(out, width, fill, n)`, une signature que le runtime a ; `crates/perasc-runtime/tests/types.rs` vérifie les fonctions de `padStart` comme il vérifiait celles du JSON, et échoue sur l’ancien ordre. La fonction est aussi écrite après `$sort64`, la première de cette signature : écrite avant, elle renumérotait les types du runtime, et 340 modules changeaient à taille égale.

**Justesse (K1)** : `pad_start_gives_the_registered_text` (les vingt cas de référence et les bords, une largeur de `-2147483648` parmi eux, F344 ; 2 000 cas aléatoires en WebAssembly, 100 dans l’interpréteur, rien laissé sur le tas) et le test différentiel avec ses trois instructions `padStart`, tirées par chaque graine depuis, à `PERAS_DIFFERENTIAL_SEEDS=2000`.

**`check-regression 673a506`** (le commit d’avant le premier code de la décision ; `main` à `40bc15d` tenait déjà les prototypes, fusionnés avec la pull request #65, et les 7 octets de F355) : 418 modules comparés, **chacun identique** ; les trois programmes `-pad` ne se construisent que maintenant ; le temps de compilation à 0,983 d’avant (0,861 à 1,135), médiane de 11 tours ; le compilateur 5 242 424 → 5 258 760 octets (+16 336). Contre `40bc15d`, 340 modules sont plus petits de 7 octets et aucun plus grand.

**La croissance du compilateur** est un constat ouvert, F356, comme le demande la règle de F231 : 16 336 octets pour la méthode du vérificateur, trois fonctions du runtime et leur abaissement, environ 300 lignes.
