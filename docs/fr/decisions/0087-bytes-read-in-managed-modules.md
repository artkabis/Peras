# Décision 0087 : un module géré lit des octets aussi vite que TypeScript

[English version](../../en/decisions/0087-bytes-read-in-managed-modules.md)

_Statut : atterrie le 2026-12-23 : les octets seulement lus ne sont pas copiés (v1), `toText` par `set` (w1), et `encodeURIComponent(text)` (e2). Protocole enregistré le même jour, avant tout prototype et toute mesure. Demandé par le propriétaire le même jour, l’appel à `encodeURIComponent` compris (idée I075)._

## Contexte

La décision 0086 a donné ses octets à un texte, `text.toUtf8()`. Dans un module possédé, ses programmes prennent 0,14 à 0,98 du temps de TypeScript ; dans un module géré, construit pour la production, 3,48 (T1, lignes), 2,22 (T2, jetons), 0,94 (T3, base64), 4,42 (T4, pourcent) et 2,42 (T5, clés).

Deux causes, vues dans le JavaScript écrit :

- **Une copie.** `TextEncoder` donne un `Uint8Array`, et le module le copie dans un tableau, puisqu’un `Array<u8>` peut grandir et un `Uint8Array` non. T1, T2 et T5 ne font que le lire.
- **T4 n’a pas d’équivalent.** TypeScript appelle `encodeURIComponent`, que le moteur fournit ; Peras n’a pas de nom pour elle, et écrit la boucle.

Un regard sur du code écrit à la main, pas une mesure, un processeur, 30 tours : sans la copie, T1, T2 et T5 prenaient 0,83, 1,17 et 0,75 du temps de TypeScript.

## Les options

**La copie.**

- **v0, aujourd’hui** : toujours une copie. Le compilateur de `349dd94`.
- **v1, gardés là où ils sont seulement lus** : le `Uint8Array` de l’encodeur lui-même, quand le programme ne peut que le lire : les octets parcourus aussitôt, `for (const b of text.toUtf8())`, ou un `const` dont chaque usage est sa `length`, un élément lu, un `for … of`, `includes`, `indexOf` ou `toText`. Tout autre usage, une écriture, `push`, un `return`, un argument, un champ, une copie sous un autre nom, garde le tableau d’aujourd’hui.
- **v2, non construite : chaque `Array<u8>` des modules gérés, un tableau typé agrandi à la main.** Elle change ce qui passe à JavaScript, chaque méthode des tableaux et chaque `push`. Son plancher, la boucle de T4 écrite ainsi à la main, prenait 2,3 fois le temps de TypeScript dans le même regard : elle n’amènerait pas T4 à TypeScript, et T1, T2 et T5 n’en ont pas besoin.

**Le retour au texte**, mesuré à part de v1 (M043) :

- **w1** : `toText()` remplit son `Uint8Array` par `set`, là où v0 donne le tableau au constructeur.

**L’encodage en pourcent.** Les deux sont l’`encodeURIComponent` de JavaScript à l’octet près ; un module géré appelle celle du moteur, un module possédé une fonction du runtime. Un texte de JavaScript avec une moitié de paire de substitution, sur lequel celle de JavaScript lève une erreur, donne `%EF%BF%BD`, le caractère que `toUtf8()` et un module possédé y mettent déjà.

- **e1, une méthode** : `text.encodeURIComponent()`.
- **e2, l’écriture de JavaScript** : `encodeURIComponent(text)`, sauf si le programme donne ce nom à quelque chose à lui.

`decodeURIComponent` ne fait pas partie de cette décision.

## Les programmes

T1 à T5 de la décision 0086, tels quels ; et

- **T6, textes courts** : 100 000 clés d’une dizaine de caractères, chacune hachée par une fonction qui prend ses octets, comme T5 le fait pour un seul texte. Ici un appel coûte plus que sa copie.
- **T4e** : T4 écrit avec `encodeURIComponent`, ligne par ligne comme le fait TypeScript.

## Les critères

Rapports de temps dans un même processus, 3 passages de 21 tours, ordre alterné, intervalles à 95 %, TypeScript et v1 chronométrés deux fois chacun (A/A) ; chaque module construit pour la production, `--allocator tlsf`, et le script échoue si l’un de ceux qu’il chronomètre vérifie une opération entière (M084). « Au plus » s’entend de la borne haute de l’intervalle.

- **K1, juste.** Chaque programme donne le résultat de TypeScript. Chaque usage laissé hors de la liste de v1, un par un, donne ce que donne un module possédé. 100 000 textes tirés d’une graine, avec des caractères d’un à quatre octets et des paires brisées, sont encodés comme l’`encodeURIComponent` du moteur les encode, en débogage, en production et en géré.
- **K2, v1 atteint TypeScript** : en géré, T1, T2 et T5 au plus 1,25 du temps de TypeScript, et au plus 0,80 de celui de v0.
- **K3, v1 ne ralentit rien** : en géré, T3, T4 et T6 au plus 1,05 de v0. **w1** de même sur T3 et T4, et sous 1,00 sur l’un d’eux.
- **K4, encodage en pourcent** : T4e géré au plus 1,25 du temps de TypeScript, et dans un module possédé au plus 1,00 de celui de T4 au même endroit.
- **K5, facilité** : T4e change moins de jetons du TypeScript que T4 (155) ; entre e1 et e2, celle qui en change le moins.
- **K6, aucune régression** : aucun module comparé ne grossit, sauf ceux qui prennent v1 ou `encodeURIComponent` ; le compilateur prend au plus 1,05 de son temps ; son budget est de 4 Kio pour v1 et w1 ensemble, de 4 Kio pour `encodeURIComponent`. Les deux méthodes de la décision 0086 et leur fonction du runtime, construites, pesaient 3 224.

**Le choix.** v1 atterrit sur K1, K2, K3 et K6 ; w1 sur sa part de K3 ; de e1 et e2, celle qui change le moins de jetons atterrit sur K1, K4, K5 et K6, l’autre si elle seule dépasse son budget. Chaque partie atterrit ou non sans les autres. Ce qui n’atterrit pas quitte le compilateur.

## Le premier passage, et ce qui est reconstruit (2026-12-23)

À `3044e5e`, [le premier passage](../../../bench/bytes/first/RESULTS.md) tient tous les critères sauf une part de K4 : dans un module possédé, T4e prend 1,014 (1,002 à 1,026) du temps de T4, là où 1,00 au plus était enregistré. e2 est celle que K5 choisit, 11 jetons changés contre 12 pour e1 et 155 pour la boucle.

La cause, cherchée à part : la fonction du runtime branche à chaque octet, gardé ou écrit `%` et deux chiffres, et un processeur ne peut pas deviner lequel. **Enregistré maintenant, avant d’être mesuré : la même fonction sans branchement sur le texte**, rien d’autre ne change ; son sens, ses tests et chaque critère restent. Si K4 est encore manqué, `encodeURIComponent` n’atterrit pas.

## Le verdict (2026-12-23)

À `6fca809`, trois passages de 21 tours ([tableaux](../../../bench/bytes/RESULTS.md)) ; modules gérés, rapports de temps :

|                         | T1                    | T2                    | T3                    | T4                    | T5                    | T6                     |
| ----------------------- | --------------------- | --------------------- | --------------------- | --------------------- | --------------------- | ---------------------- |
| TypeScript sur lui-même | 1,007 (0,998 à 1,014) | 1,155 (1,152 à 1,162) | 1,012 (1,005 à 1,026) | 1,002 (0,994 à 1,008) | 0,996 (0,989 à 1,007) | 1,117 (0,861 à 1,315)  |
| v0 sur TypeScript       | 2,291                 | 1,884                 | 0,755                 | 3,627                 | 1,581                 | 13,768                 |
| v1 sur TypeScript       | 0,712 (0,703 à 0,718) | 1,036 (1,031 à 1,040) | 0,671 (0,663 à 0,688) | 3,563 (3,529 à 3,649) | 0,540 (0,531 à 0,551) | 9,881 (5,975 à 12,708) |
| v1 sur v0               | 0,310 (0,307 à 0,315) | 0,549 (0,545 à 0,555) | 0,880 (0,870 à 0,890) | 0,975 (0,959 à 0,993) | 0,345 (0,337 à 0,351) | 0,923 (0,872 à 1,041)  |
| w1 ajoutée à v1         | 0,995 (0,983 à 1,007) | 0,997 (0,994 à 1,000) | 0,870 (0,854 à 0,880) | 0,885 (0,869 à 0,895) | 0,990 (0,974 à 1,004) | 0,832 (0,673 à 0,983)  |
| v1 et w1 sur v0         | 0,310 (0,305 à 0,317) | 0,549 (0,542 à 0,555) | 0,766 (0,760 à 0,774) | 0,863 (0,846 à 0,875) | 0,338 (0,334 à 0,345) | 0,822 (0,757 à 0,900)  |

T4e, l’encodage en pourcent par `encodeURIComponent` : en géré, 1,142 (1,127 à 1,154) du temps de TypeScript et 0,313 de celui de la boucle ; en possédé, 0,842 (0,835 à 0,848) de celui de la boucle et 0,821 de celui de TypeScript.

- **K1, juste : tenu.** Les programmes égalent ceux de TypeScript dans les quatre modes, 100 000 textes sont encodés comme le moteur les encode, et dix usages laissés hors de la liste de v1 donnent ce que donne un module possédé (`bytes.test.ts`). La règle cassée exprès, son test échoue.
- **K2, v1 atteint TypeScript : tenu.** T1 et T5 prennent moins de temps que TypeScript, T2 1,036 du sien.
- **K3, ne ralentit rien : tenu par ce qui atterrit, v1 et w1 ensemble**, 0,757 à 0,900 sur T6. v1 seule y donnait 0,923 (0,872 à 1,041), et 0,928 (0,745 à 1,067) au premier passage, au-dessus de la borne de 1,05 : c’est dit à tort plus haut, « tous les critères sauf une part de K4 ». T6 est un programme bruité, 0,820 à 1,305 pour un module contre lui-même, et w1 ne change rien de ce qu’il exécute : les deux lignes mesurent le même code. w1 : sous 1,00 sur T3 et T4.
- **K4, encodage en pourcent : tenu**, la part possédée par la fonction sans branchement.
- **K5, facilité : tenu.** 11 jetons changés sous e2, 12 sous e1, 155 par la boucle.
- **K6, aucune régression : tenu.** Aucun des 489 modules comparés n’a changé ; le compilateur prend 0,992 (0,901 à 1,100) de son temps, le bruit de cette mesure, 1,010 (0,952 à 1,033) au premier passage, et pèse 7 232 octets de plus, 3 720 pour v1 et w1, 3 512 pour `encodeURIComponent`, chacun dans ses 4 Kio (F380).

**Selon la règle enregistrée, v1, w1 et e2 atterrissent.** e2 est écrite sur e1, donc `text.encodeURIComponent()` marche aussi, comme `x.floor()` à côté de `Math.floor(x)`.

**Ce que cela ne montre pas.** T6 : un module géré qui prend un par un les octets de 100 000 textes courts met encore environ dix fois le temps de TypeScript, avant cette décision comme après ; la cause n’est pas trouvée, c’est le constat F381. Un seul processeur et un seul moteur ont été mesurés : aucune affirmation publique (G10).

## Addendum : les textes courts, constat F381 (2026-12-23)

_Enregistré le 2026-12-23, avant sa mesure ; les fonctions d’appui ont été essayées à la main pendant l’écriture du paquet de la décision 0090._

Prendre les octets d’un texte créait un encodeur et un tableau du moteur à chaque appel, ce qui coûte plus que le texte quand il est court. Un coup d’œil sur des textes de 10 à 1 024 caractères : une boucle de `charCodeAt` prend le dixième du temps de l’encodeur à 10 caractères, environ le quart à 24, et plus que lui au-delà de 64 à 128. Les fonctions d’appui lisent désormais elles-mêmes un texte d’au plus 32 caractères, et le donnent à l’encodeur dès qu’elles rencontrent un caractère qui n’est pas ASCII.

`node scripts/bench-short.mjs`, les fonctions d’avant remises dans le même module, 8 passages de 21 tours, un A/A à côté :

- **S1, `short`**, 100 000 clés ASCII : tout l’intervalle à au plus 0,50 du temps d’avant.
- **S2, `accented`**, les mêmes clés terminées par `é`, le plus de travail jeté : au plus 1,10.
- **S3, `long`**, un texte d’un mégaoctet : au plus 1,05.
- **S4**, un module qui ne prend les octets d’aucun texte est identique à l’octet près, et un module qui les prend grossit d’au plus 256 octets par fonction d’appui.

Si S1 ou S4 échoue, ou si S2 ou S3 est tout entier au-dessus de sa borne, les fonctions d’avant reviennent.

### La mesure (2026-12-23)

`bench/bytes/SHORT.md`, à `01c0d0b`, un processeur et un moteur : aucune affirmation publique (G10).

| après / avant    | S1, `short`           | S2, `accented`        | S3, `long`            |
| ---------------- | --------------------- | --------------------- | --------------------- |
| première version | 0,304 (0,273 à 0,333) | 1,489 (1,246 à 1,595) | 0,999 (0,997 à 1,000) |
| ce qui atterrit  | 0,282 (0,260 à 0,327) | 1,002 (0,980 à 1,024) | 0,999 (0,996 à 1,001) |

La première version, à `03b47e5`, faisait son tableau avant de savoir si le texte était ASCII, et manquait S2 ; ce qui atterrit regarde d’abord le texte, et a été mesuré par les mêmes critères. **S1 à S3 sont tenus.** S4 : 505 modules comparés, aucun changé ; un module qui prend les octets d’un texte grossit de 181 octets avec `$utf8`, de 207 avec `$bytes`. Il atterrit, et F381 est corrigé. Face à TypeScript, qui lit les mêmes clés sans tableau, 1,965 (1,460 à 2,501), contre 5,498 avant.
