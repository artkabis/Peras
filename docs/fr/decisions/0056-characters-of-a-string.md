# 0056 : Les caractères d’une chaîne

_Original anglais : [../../en/decisions/0056-characters-of-a-string.md](../../en/decisions/0056-characters-of-a-string.md)._

_Statut : protocole enregistré le 2026-11-30, avant tout prototype, sous la grille de la décision 0054 ; demandée par le propriétaire le 2026-11-30 pour que le constat F309 ne reste pas une découverte morte. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’est installé._

## Contexte

Ce que fait le compilateur aujourd’hui, lu avant d’écrire ceci (constat M020) :

- **Une chaîne d’un module owned est de l’UTF-8 dans la mémoire du module**, et sa `length` compte des octets (décision 0008, point 3 ; `docs/en/guide/collections.md`) ; la décision 0020 a mesuré ce que coûterait de décoder puis réencoder, 118 Mio de plus à 4 000 000 de lignes. **Une chaîne d’un module managed est celle de JavaScript**, et compte des unités UTF-16. Le même source donne d’autres indices dans les deux modes dès qu’un texte sort de l’ASCII, ce que la décision 0008 a accepté.
- **Aucun caractère ne peut être lu là où il est.** `s.charCodeAt(i)` est E0215 et `s[i]` E0221, et aucun des deux diagnostics ne dit quoi écrire à la place (constat F309, ouvert depuis le 2026-11-11). Il a fait plier le W3 de la décision 0043, qui a sommé la longueur d’une ligne au lieu de ses octets, et la L3 de la décision 0052, dont l’analyseur de Markdown a dû n’indexer aucune chaîne ([la source de Mnémosyne](../mnemosyne.md)).
- **Le seul parcours des caractères est `s.split("")`, et il diffère selon le mode** : dans un module owned il coupe à chaque point de code (`crates/perasc-ir/src/text.rs`, `split`, un point de code gardé entier), dans un module managed c’est celui de JavaScript, qui coupe à chaque unité UTF-16, un emoji en deux. Et il fait une nouvelle chaîne de chaque morceau.
- **Chaque mode a un indice qui ne coûte rien, et ce n’est pas le même** : dans un module owned l’octet, dans un module managed l’unité UTF-16. Lire l’autre coûte un parcours depuis le début. Cette asymétrie est toute la difficulté de la décision : un accès constant dans un mode est linéaire dans l’autre.

## Les options

- **s0, rien.** La référence : les programmes écrits avec `split("")` et `slice`.
- **s1, des accès explicites sans coût caché** : `s.byteAt(i)`, l’octet `i` du texte UTF-8, un `i32` de 0 à 255 ; et deux parcours, `for (const c of s.codePoints())` et `for (const u of s.codeUnits())`, chacun donnant des `i32`, les mêmes valeurs dans les deux modes ; et les diagnostics de `s[i]` et de `charCodeAt` disant lequel écrire. `byteAt` est constant dans un module owned et ne l’est pas dans un module managed, ce que sa documentation dit.
- **s2, s1 et le `charCodeAt(i)` de JavaScript dans les deux modes**, l’unité UTF-16 `i` : constant dans un module managed ; dans un module owned un parcours depuis le début, ou depuis la dernière position lue dans cette chaîne, pour qu’une lecture dans l’ordre coûte un pas chaque fois (**s2c**, le curseur, mesuré à part de **s2w**, le parcours simple, constat M043).
- **s3, des indices opaques**, comme le `String.Index` de Swift : `s.start()`, `s.end()`, `s.next(at)`, `s.codePointAt(at)`, un indice d’un type à lui qu’aucun entier ne convertit, chaque pas constant dans les deux modes, son sens le même dans les deux.

## Les programmes

Chacun écrit pour chaque option, comme l’écrirait un utilisateur, et en TypeScript :

- **W1, le W3 de la décision 0043 tel qu’il était voulu** : la somme des octets de chaque ligne, les lignes d’un CSV de 1 000 000 de lignes.
- **W2, une classe de caractères** : compter les lettres, chiffres et espaces d’un texte de 10 Mo, français et code mêlés, lettres hors de l’ASCII et emoji compris.
- **W3, un découpeur en jetons** : les identifiants, nombres et opérateurs de 10 Mo de source Peras, leur nombre et un hachage de leur texte.
- **W4, le Markdown en ligne de la source de Mnémosyne**, réécrit avec l’accès aux caractères, face à l’analyseur gardé aujourd’hui ; le même HTML.

Chaque version donne le même résultat dans les deux modes, sur les textes ci-dessus et sur 10 000 textes tirés d’une graine avec chaque plan d’Unicode, avant que tout temps soit pris (G8).

## Ce qui est mesuré, enregistré maintenant

1. **Le même résultat dans les deux modes** : les W1 à W4 de chaque option, owned et managed, sur chaque texte ; une option dont les deux modes diffèrent sur un texte échoue.
2. **Vitesse et charge du processeur** : chaque option face à s0 et face à TypeScript, sous Node et dans Chromium, le C2 de la décision 0054 : au moins trois séries A/A, assez de tours pour que la demi-largeur vaille au plus la moitié de la distance à chaque seuil, des intervalles à 95 %.
3. **Comment le temps grandit** : chaque programme à 10⁴, 10⁵ et 10⁶ caractères, l’exposant `k` de `t ≈ c · nᵏ` avec son intervalle, pour qu’un parcours caché dans un accès se voie comme un `k` proche de 2.
4. **Mémoire et octets** : la taille des modules et leur mémoire au pic, par `check-regression` et par chaque série ; la taille et le temps du compilateur.
5. **Facilité** : les lignes de chaque programme, les notions qu’il demande au-delà de TypeScript, les erreurs rencontrées en l’écrivant, avec leurs codes.

## Les critères, enregistrés maintenant

Une option est gardée quand : ses deux modes donnent le même résultat sur chaque texte ; sur W1 à W3 son module owned prend au plus 1,10 du temps de TypeScript et au plus 0,80 de celui de s0, les intervalles du bon côté ; aucun programme n’a un exposant dont l’intervalle dépasse 1,2 ; aucun module ne grandit sauf ceux qui utilisent l’option ; le compilateur n’est pas plus lent que 1,05. Des options gardées, celle qui a le moins de notions à apprendre, sauf si une autre prend au plus 0,90 de son temps sur W3.

## Ce que ceci ne peut pas montrer, dit maintenant

Quatre programmes, choisis par le projet ; des textes tirés par le projet, quoique de chaque plan d’Unicode. Le curseur de s2c aide une lecture dans l’ordre et non une qui saute ; W3 lit dans l’ordre. Une option claire à écrire est jugée par des lignes et des notions, comptées par les auteurs du projet.

## Enregistrement

- **2026-12-01, le plancher, enregistré avant sa mesure** (constat M041). `bench/chars/floor.peras` écrit W1 à W3 sur un `Array<u8>` qui tient les octets UTF-8 du texte : la disposition et le travail que `s.byteAt(i)` donnerait dans un module owned, mesuré en retirant de Peras (constat M046). À côté, `bench/chars/s0.peras`, le Peras d’aujourd’hui (`split("")` et une table des caractères ASCII imprimables, la valeur d’un caractère étant sa place dans la table), et `bench/chars/chars.ts`, le TypeScript écrit pour la vitesse (`charCodeAt`) et tel qu’on l’écrit d’habitude (`for…of`, une expression régulière). `node scripts/bench-chars.mjs` : chaque version donne la même valeur sur chaque texte avant qu’aucun temps soit pris ; puis 21 tours dont l’ordre alterne, le plancher et le TypeScript chacun chronométré contre lui-même (A/A), trois séries, dans Node.
  - **Ce qu’il décide** : s1 et s2 ne peuvent pas faire mieux que le plancher. Si le plancher prend plus de 1,10 du temps du TypeScript écrit pour la vitesse, ou plus de 0,80 de celui de s0, sur l’un de W1 à W3, son intervalle du mauvais côté, aucune des deux n’est construite, et la décision consigne le plancher comme leur mesure. s3, les indices opaques, a une autre disposition, et n’est pas jugée par lui.
  - **Écarts aux programmes enregistrés, dits maintenant** : des textes d’environ 1 Mo, pas 10 Mo ni 1 000 000 de lignes, puisque s0 fait une chaîne par caractère et que le plancher ne fait que comparer ; le CSV de W1 est en ASCII imprimable, pour qu’une unité de code soit un octet dans le TypeScript ; les lettres hors ASCII de W2 sont celles d’une liste fixe, toutes entre U+00C0 et U+024F, que la table de s0 contient ; W4 ne fait pas partie du plancher. Les octets du plancher sont dans la mémoire du module avant que le temps soit pris ; s0 reçoit le texte en `Uint8Array`, copié dans le module à chaque appel.

- **2026-12-01, le plancher mesuré.** À `7874b0b`, [bench/chars/floor/RESULTS.md](../../../bench/chars/floor/RESULTS.md), 21 tours, trois séries, des textes d’environ 1 Mo. Les six versions donnent la même valeur sur chaque texte. Le plancher sur le TypeScript écrit pour la vitesse : **W1 0,312 (0,304 à 0,315), W2 0,789 (0,776 à 0,800), W3 0,503 (0,495 à 0,510)** ; sur s0 : 0,027, 0,096 et 0,109. s0 prend 11,4, 8,2 et 4,6 fois le temps du TypeScript, le TypeScript tel qu’on l’écrit d’habitude 3,4, 4,6 et 3,0. Le bruit : le plancher et le TypeScript chacun contre lui-même entre 0,970 et 1,043, des demi-largeurs d’au plus 0,028.
- **Ce que décide le plancher : s1 et s2 sont construites.** Il est sous 1,10 du temps du TypeScript et sous 0,80 de celui de s0 sur W1 à W3, chaque intervalle du bon côté, avec de la marge : l’accès à un octet, compilé comme celui d’un `Array<u8>`, prend du tiers aux quatre cinquièmes du temps de `charCodeAt`, du dixième au quarantième de celui du Peras d’aujourd’hui. Ce que s1 et s2 ajoutent au-dessus, la vérification de l’indice et le parcours par point de code, c’est leur propre mesure qui le montrera.

- **2026-12-02, s1 construite, et ce que l’essai sur un premier texte a trouvé** (constat M003). s1 derrière `PERAS_PROTO_CHARS=s1` (commit `6b2478f`) : `s.byteAt(i)` abaissé comme l’élément d’un `Array<u8>`, son indice vérifié ; `codePoints()` et `codeUnits()` des tableaux d’`i32` venant de `str_code_points` et `str_code_units` du moteur. Sur six chaînes, les modules owned donnent les bons octets, points et unités avec les deux allocateurs. Les modules managed donnent les mêmes points et unités, mais une boucle écrite `for (let i = 0; i < s.length; i++) s.byteAt(i)` s’arrête trop tôt hors de l’ASCII, là où `length` compte des unités UTF-16 : sur « Éloïse 🌊 ✨ », elle lit 11 octets sur 17. **s1 telle qu’enregistrée ne peut pas tenir le critère 1** sur un texte hors de l’ASCII ; elle est mesurée telle qu’elle est.
- **Enregistrée maintenant, avant toute mesure des options : s1b**, s1 et `s.byteLength`, les octets de l’UTF-8 dans les deux modes (dans un module owned, `length` lui-même ; dans un module managed, le texte encodé une fois, gardé pour la dernière chaîne demandée), pour qu’une boucle sur les octets s’écrive `i < s.byteLength` et lise les mêmes octets dans les deux modes ; une notion de plus, que le critère 5 compte. **s2w** construite : s1 et `s.charCodeAt(i)`, l’unité UTF-16 `i` dans les deux modes, celle de JavaScript dans un module managed, et dans un module owned atteinte depuis le début par `str_char_code_at` du moteur, un indice au-delà de la dernière unité échouant à la vérification habituelle avec le nombre d’unités. Sur cinq chaînes, s1b et s2w donnent les mêmes octets et unités dans les deux modes, et les mêmes erreurs pour −1, 5 et 99 sur « 🦉x ».
- **s2c, le curseur, pas encore construite** : une position gardée d’une lecture à la suivante donnerait une mauvaise unité, sans erreur, si sa chaîne changeait sur place (`k += "b"`, constat M047) ou si une autre chaîne prenait son bloc une fois libéré ; sa conception est montrée au propriétaire avant d’être écrite.

_À venir : s2c et s3, les séries, la proposition._
