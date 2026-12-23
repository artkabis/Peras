# 0086 : Le texte et ses octets

[English version](../../en/decisions/0086-text-and-its-bytes.md)

_Statut : atterrie le 2026-12-23, b1 : `text.toUtf8()` et `bytes.toText()`. Protocole enregistré le même jour, avant toute mesure. Deuxième point de l’inventaire de la phase 3 (idée I071), dans l’ordre pris par le propriétaire. Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression ; si rien ne l’est, la décision le dit et rien n’atterrit._

## Contexte

- **Un programme Peras ne peut ni atteindre le code d’un caractère, ni faire un texte à partir d’octets.** Un hachage de texte, du base64, une adresse encodée en pourcents ou un découpage en lexèmes passe par `split("")` et une table de caractères, 4,6 à 11,4 fois le temps du `charCodeAt` de TypeScript (le plancher de la [décision 0056](0056-characters-of-a-string.md)), ou sort du module.
- **La décision 0056 a essayé de lire une chaîne sur place et n’a rien gardé.** Son `byteAt(i)` donnait deux résultats dans les deux modes, puisque `length` compte des octets dans un module possédé et des unités UTF-16 dans un module géré ; son `charCodeAt(i)`, dans un module possédé, était une marche dont le temps croît comme le carré du texte.
- **Ce qu’elle a montré** : sur un `Array<u8>` qui tient les octets du texte, les mêmes programmes prennent 0,31 à 0,79 du temps du TypeScript écrit pour la vitesse. Cette décision donne ce tableau, au lieu d’un accès à la chaîne : sa `length` et ses éléments sont les mêmes dans les deux modes.
- **Les pièces existent dans le moteur des modules possédés** : une chaîne est rangée comme un `Array<u8>`, ses octets sont donc la copie d’un bloc ; et `str_check_utf8` vérifie déjà un texte que le chargeur copie ([décision 0020](0020-text-as-bytes.md)).

## Ce qu’un utilisateur a sans elle

`split("")` et une table des caractères attendus ; ou les octets faits par JavaScript et donnés au module en `Array<u8>`, ce qu’aucun texte fait dans le module ne peut être.

## Les options

- **b0, aujourd’hui.**
- **b1, deux méthodes.** `text.toUtf8()`, un `Array<u8>` des octets UTF-8 du texte ; `bytes.toText()`, sur un `Array<u8>`, une `Option<String>`, `None` quand les octets ne sont pas de l’UTF-8, comme un `TextDecoder` fatal les refuse ; une marque d’ordre des octets est gardée, pour qu’un texte revienne comme il est parti.
- **b2, b1 sous les noms de JavaScript**, `new TextEncoder().encode(text)` et `new TextDecoder("utf-8", { fatal: true }).decode(bytes)`. Peras n’a ni `new`, ni objet d’options, ni exception à lancer : les deux lignes seraient lues d’un bloc, et ne voudraient rien dire séparées. Elle est comptée sur l’aisance, par les lexèmes qu’elle laisserait inchangés, et n’est construite que si b1 manque K2.
- **b3, b1 sans copie quand les octets sont seulement lus.** Construite seulement si b1 manque K3.
- **Pas réessayées** : `byteAt`, `charCodeAt` et un curseur, ceux de la décision 0056.

## Le budget en octets

Un squelette de b1, les deux modes et l’interpréteur, a été construit et pesé avant ce protocole : le compilateur grandit de 3 000 octets (5 383 040 à 5 386 040). Budget : **4 Kio**. Il a été essayé à la main sur une douzaine de chaînes, dans les trois constructions ; rien n’a été chronométré.

## Les programmes

Chacun d’abord écrit en TypeScript pour la vitesse (`charCodeAt` là où le texte est en ASCII, `TextEncoder` ailleurs), puis sous b0 là où c’est possible, puis sous b1.

- **T1**, le W1 de la décision 0056 : la somme des octets de chaque ligne, un CSV d’environ 1 Mo.
- **T2**, un découpage en lexèmes : identifiants, nombres et opérateurs d’environ 1 Mo de source Peras, leur compte et un hachage.
- **T3**, le base64 d’un texte d’environ 1 Mo, français, code et émojis mêlés.
- **T4**, l’encodage en pourcents de 10⁴ adresses courtes, comme `encodeURIComponent` les écrit.
- **T5**, FNV-1a de 10⁵ clés courtes.

## Ce qui est mesuré

- **La justesse** : chaque programme contre celui de TypeScript ; `toUtf8` contre `TextEncoder` et `toText` contre un `TextDecoder` fatal sur 10⁵ suites d’octets tirées d’une graine, valides ou non : tronquées, trop longues, demi-codets, au-delà de U+10FFFF ; en debug, en production, en géré, et par l’interpréteur à travers le test différentiel.
- **L’aisance** : les programmes qu’on peut écrire, les lexèmes changés depuis le TypeScript, les lignes, les erreurs rencontrées.
- **La vitesse** : possédé et géré, 21 tours en trois passages dans un seul processus, l’ordre alterné, l’A/A à côté.
- **La mémoire** : les pages du module après chaque programme.
- **Les octets** : les modules, le compilateur, `check-regression`.

## Les critères

1. **K1, juste (bloquant).** Chaque résultat égal, dans chaque mode.
2. **K2, l’aisance.** T1 à T5 s’écrivent tous sous b1, avec moins de lexèmes changés que sous b0 là où b0 le peut.
3. **K3, la vitesse, en possédé.** Sur T1 et T2, au plus 1,10 du temps de TypeScript et au plus 0,80 de celui de b0, par la borne de l’intervalle ; sur T3 à T5, au plus 1,50 de celui de TypeScript, qui a `TextEncoder` et `btoa` dans le code du moteur.
4. **K4, en géré.** Pas plus lent que le programme géré de b0 là où il y en a un ; son rapport à TypeScript est donné.
5. **K5, la mémoire.** Le module de T1 au plus trois fois le texte, une page de plus permise.
6. **K6, pas de régression.** Tout module qui n’utilise ni l’une ni l’autre identique ; le compilateur pas plus lent (au plus 1,05), dans son budget.

**Le choix.** b1 si elle tient K1 à K6 ; b3 est construite si seuls K3 ou K5 manquent ; sinon rien n’atterrit, et le diagnostic de `s[i]` et de `charCodeAt` dit quoi écrire à la place.

## Ce que cela ne peut pas montrer, dit maintenant

- `toUtf8()` dans un module géré fait un tableau JavaScript de nombres, huit octets chacun au pire : c’est pour des textes, pas pour des fichiers.
- Un octet n’est pas un caractère : `b[i] == 65` trouve un `A` où qu’il soit, puisqu’aucun octet d’un caractère plus long n’est sous 128, mais la lettre `é` fait deux octets.
- Les autres encodages, Latin-1 ou UTF-16, ne sont pas lus.

### La mesure construite, et le premier passage (2026-12-23)

`bench/utf8/` contient le TypeScript, les portages sous b0 et b1 et les deux conversions seules ; `scripts/bench-utf8.mjs` les mesure. T3 et T4 ne s’écrivent pas sous b0 : aucun texte n’y a ses octets. La source de T2 est faite de trois fichiers du dépôt, répétés.

À `8fce1d8`, [le premier passage](../../../bench/utf8/first/RESULTS.md) : b1 tient K1, K2, K3, K5 et **manque K4**. En possédé, elle prend 0,043, 0,105 et 0,057 du temps de b0 sur T1, T2 et T5, et 0,153 à 0,974 de celui de TypeScript. En géré, elle prend 1,385, 1,274 et 1,372 de celui de b0 : plus lente que ce qu’elle remplace.

**Enregistré maintenant, avant d’être mesuré : b1 de nouveau, sa copie gérée écrite autrement.** La cause a été cherchée à part, sur un texte d’un mégaoctet : `Array.from` sur les octets de l’encodeur prend 38 ms, une boucle qui remplit un tableau de la bonne longueur 6 ms, et lire le tableau 5 à 6 ms dans les deux cas. La méthode, son sens et chaque critère sont inchangés ; le module possédé est le même à l’octet près. Si K4 est encore manqué, rien n’atterrit.

### Le verdict (2026-12-23)

À `1dcafa4`, trois passages de 21 tours ([tableaux](../../../bench/utf8/RESULTS.md)) ; rapports de temps avec leurs intervalles à 95 % :

|                                                     | T1, lignes            | T2, jetons            | T3, base64            | T4, pourcent          | T5, clés              |
| --------------------------------------------------- | --------------------- | --------------------- | --------------------- | --------------------- | --------------------- |
| Jetons changés, b0                                  | 50                    | 58                    | ne s’écrit pas        | ne s’écrit pas        | 63                    |
| Jetons changés, b1                                  | 30                    | 50                    | 193                   | 155                   | 43                    |
| b1 sur elle-même (A/A)                              | 0,998 (0,978 à 1,025) | 0,993 (0,956 à 1,059) | 1,005 (0,999 à 1,015) | 1,012 (1,002 à 1,020) | 0,998 (0,987 à 1,009) |
| b1 sur TypeScript                                   | 0,444 (0,432 à 0,454) | 0,598 (0,589 à 0,609) | 0,146 (0,144 à 0,148) | 0,947 (0,943 à 0,953) | 0,394 (0,392 à 0,398) |
| b1 sur b0                                           | 0,042 (0,041 à 0,044) | 0,100 (0,098 à 0,101) | –                     | –                     | 0,056 (0,055 à 0,056) |
| b1 sur b0, géré (débogage, corrigé plus bas)        | 0,333 (0,325 à 0,340) | 0,363 (0,356 à 0,375) | –                     | –                     | 0,323 (0,320 à 0,342) |
| b1 géré sur TypeScript (débogage, corrigé plus bas) | 3,720                 | 2,020                 | 1,044                 | 4,722                 | 2,304                 |

- **K1, juste : tenu.** 100 000 suites d’octets, aller et retour, égalent le décodeur du moteur en debug, en production et en géré, les 47 235 qui ne sont pas de l’UTF-8 refusées des deux côtés ; les cinq programmes égalent ceux de TypeScript.
- **K2, facilité : tenu.** Les cinq programmes s’écrivent, deux pour la première fois, avec moins de jetons changés que b0 partout où b0 en écrit un.
- **K3, rapide dans un module possédé : tenu.**
- **K4, pas plus lent dans un module géré : tenu par la copie réécrite**, un tiers du temps de b0 ; manqué au premier passage, 1,27 à 1,39.
- **K5, mémoire : tenu.** T1 occupe 33 pages pour un texte de 15,3.
- **K6, aucune régression : tenu.** Aucun des 483 modules comparés n’a changé, le compilateur prend 0,947 de son temps (0,773 à 1,032) et pèse 3 224 octets de plus, sous le budget de 4 Kio (F378).

**Selon la règle enregistrée, b1 atterrit** : `text.toUtf8()` et `bytes.toText()`. b3 n’est pas construite, b1 ne manquant ni K3 ni K5.

**Ce que cela ne montre pas.** Un module géré reste 2,2 à 4,4 fois plus lent que le `charCodeAt` de TypeScript sur quatre programmes sur cinq : il copie le texte dans un tableau là où TypeScript le lit sur place. Un seul processeur et un seul moteur ont été mesurés, donc aucune affirmation publique n’en est tirée (G10).

### Correction : les chiffres gérés étaient ceux du débogage (2026-12-23)

Les modules gérés des deux passages ci-dessus étaient construits sans option, en débogage, chaque opération entière vérifiée (M084). Les chiffres possédés tiennent. **Enregistré avant la mesure** : le même script, ses modules gérés construits pour la production, et un défaut du générateur de code qui calculait `toText()` deux fois réparé (F379) ; K4 est jugé de nouveau par le même critère, et s’il est manqué, b1 quitte les modules gérés. Les chiffres gérés du nouveau passage remplacent ceux du tableau.

**Mesuré à `b2e9b87`** ([tableaux](../../../bench/utf8/RESULTS.md)) : b1 géré sur b0 géré, 0,289 (0,281 à 0,300) sur T1, 0,382 (0,369 à 0,396) sur T2, 0,278 (0,267 à 0,281) sur T5. **K4 est tenu en production, et b1 reste.** Sur TypeScript, en géré : 3,481, 2,222, 0,937, 4,417 et 2,417 de T1 à T5. TypeScript sur lui-même donne 1,173 sur T5 dans ce passage : cette colonne en dit donc moins que les autres, mais ses verdicts en sont loin. Ce qui amènerait les modules gérés à la vitesse de TypeScript est l’idée I075.
