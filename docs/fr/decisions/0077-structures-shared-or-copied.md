# 0077 : Des structures partagées ou copiées dans un module géré

_Version anglaise : [../../en/decisions/0077-structures-shared-or-copied.md](../../en/decisions/0077-structures-shared-or-copied.md)._

_Statut : protocole enregistré le 2026-12-16, avant tout plancher, prototype ou mesure, comme le veut la règle du projet ; les planchers mesurés le même jour à `ecfbee7` : ceux de s2 et de s3 passent (0,184 et 0,180 du temps de s0 sur l’A1), celui de s1 échoue comme prévu ; les trois options construites et mesurées à `27e623b` ; **s2 choisie et atterrie** : A1 de 5,93 à 1,08 fois le temps de TypeScript (0,184 de celui de s0), F357 corrigé, chaque critère rempli. Demandé par le propriétaire le 2026-12-16 (« A1 il semble qu'il coûte cher »), après que les applications de la décision 0046 ont été mesurées à nouveau à `9bb5040` : A1, les notes, 5,91 fois le temps de TypeScript, le plus gros coût des quatre. Elle répond à ce que le constat F125 laisse ouvert, les copies de l’A1, et au constat F357, trouvé en les lisant : un module géré partage une structure là où une valeur ne le devrait pas. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

- **Le coût de l’A1 est une copie.** `add` (`bench/next/notes.apeiron`) écrit `let out = notes.copy(); out.push(Note(…)); return out;`, comme `notes.ts` écrit `[...notes, note]`. Le `copy()` du module géré est écrit pour son type (`Module::copy_of`, `crates/perasc-codegen-js/src/methods.rs`, constat F124) : `notes.map(($c0) => ({ id: $c0.id, title: $c0.title, body: $c0.body, tags: $c0.tags.slice(), updated: $c0.updated }))`, un nouvel objet et un nouveau tableau d’étiquettes pour chaque note, à chaque note ajoutée : 2 000 notes, environ deux millions de notes refaites. TypeScript copie les références.
- **Un regard, pas une mesure** (11 tours, sans A/A, constat M066) : le même module, cette ligne écrite `notes.slice()`, a pris 1,05 fois le temps de TypeScript, là où le module tel que construit prenait 5,80. La copie fait presque tout l’écart.
- **La copie est ce qui garde une valeur une valeur, et c’est la seule.** Lire l’A1 pour cette décision a trouvé F357 : partout ailleurs, un module géré partage une structure avec l’endroit d’où elle a été lue. `let b = a.filter((x) => x.v > 0); b[0].v = 5;` change `a[0]` ; de même `a.map((x) => x)`, `a.slice(0, 1)` et `let s = a[0]; s.v = 5;`. Le mode possédé donne ce que donne une valeur. Le `search` de l’A1 rend `notes.filter(…)` : il partage, et n’est juste que parce que rien ne change une note sur place.

La question n’est donc pas seulement de rendre la copie de l’A1 moins chère ; c’est de savoir où un module géré peut partager une structure.

## Ce qu’un utilisateur a sans elle (constat M053)

Aujourd’hui, un développeur obtient une copie profonde là où il écrit `copy()`, payée à chaque appel, et un partage silencieux partout ailleurs, où un changement fait par un nom se voit par un autre (F357). Le TypeScript qu’il traduit partage partout, par référence, et son développeur le sait.

## Le sens, le même dans chaque option

Une structure dans un module géré se comporte comme une valeur, comme dans un module possédé : changer une structure (un champ, un tableau ou une table qu’elle tient) par une variable ou un élément ne se voit jamais par un autre. `copy()` donne une valeur égale à sa source et indépendante d’elle. Ce qui passe à JavaScript ne change pas : une valeur qu’un appelant JavaScript reçoit ou donne est partagée avec lui comme aujourd’hui, et un appelant qui la change sur place est hors de ce que Peras promet (dit plus bas). Chaque option donne les résultats que donne le mode possédé sur les programmes ci-dessous.

## Les options

- **s0, aujourd’hui.** `copy()` refait chaque structure ; toute autre lecture partage. Faux sur les cas de F357 : c’est la base des mesures, pas une option qui peut atterrir.
- **s1, copier là où une structure est prise.** Chaque endroit qui donne à une structure un autre nom qu’un changement ultérieur pourrait atteindre, une variable liée à un élément, les résultats de `filter`, `map`, `slice`, `sort` et semblables, la copie comme `copy()` le fait. Aucune analyse ; juste par construction ; elle paie une copie partout où une structure est prise, utile ou non.
- **s2, un type jamais changé sur place est partagé ; les autres sont copiés là où ils sont pris.** Une analyse du module marque chaque type de structure qu’une instruction change sur place : un champ affecté ou composé, une valeur ou l’un de ses champs donné en `inout`, une méthode qui change (`push`, `set`, `sort`…) appelée sur un champ atteint depuis elle. Un type qu’aucune instruction ne marque ne peut pas être distingué de sa copie : `copy()` d’un tableau de ce type est `slice()`, et le lire le partage. Un type marqué est copié comme dans s1. La `Note` de l’A1 n’est jamais changée sur place.
- **s3, copie à l’écriture.** Les structures partagées portent une marque de partage ; une écriture dans l’une la copie d’abord, comme `Rc` le fait déjà dans les deux modes (décision 0032, r1, `shared_unique`). Rien n’est copié tant que rien n’est changé, et chaque écriture paie une vérification.

## L’estimation, avant tout prototype

Dite une fois lu le code généré des programmes ci-dessous, comme le demande le constat M064, dans le registre : s1 touche le back-end géré là où une structure est lue dans un nom ou rendue par une méthode des tableaux ; s2 ajoute l’analyse au module vérifié et s’en sert aux mêmes endroits et dans `copy_of` ; s3 ajoute une marque aux objets des types de structure et une vérification avant chaque écriture. Aucune ne change le mode possédé, ce que vérifie chaque test du mode possédé.

## Les planchers d’abord (constat M041)

Mesurés en retirant de Peras (constat M046), chacun sur le module que le compilateur construit aujourd’hui, modifié à la main pour faire ce que ferait l’option et rien d’autre :

- **Le plancher de s2 sur W1** : l’A1 avec le `copy()` des notes écrit `notes.slice()` (le regard ci-dessus, mesuré à nouveau dans ces tours, constat M048).
- **Le plancher de s1 sur W1** : l’A1 avec `copy()` comme aujourd’hui et le résultat de `search` copié, comme le ferait s1.
- **Le plancher de s3 sur W1** : le plancher de s2 avec une vérification de marque avant chaque écriture dans une note (l’A1 n’en écrit aucune : égal au plancher de s2, dit, mesuré pour le confirmer).

Les planchers de s2 et de s3 les conditionnent : celle dont le plancher échoue à K2 sur W1 n’est pas construite, son plancher consigné (constat M068). s1 est construite dans tous les cas : c’est la base juste de K3 et le repli pour F357, et l’on s’attend à ce qu’elle échoue à K2.

## Les programmes

- **W1, l’A1, les notes** (`bench/next/notes.apeiron` et `notes.ts`, 2 000 notes, l’entrée de la décision 0046), inchangé.
- **W2, des notes modifiées sur place** : l’A1 avec un changement une fois les notes faites, écrit dans les deux langages, `notes2.apeiron` et `notes2.ts` dans `bench/share/` : la copie de la note la plus récente est renommée sur place (`edited[0].title = …`), puis les deux tableaux sont lus. `Note` est désormais changée sur place : s2 la copie là où elle est prise, comme s1, et le résultat montre que l’original est intact.
- **W3, les cas de F357** : `probe` avec `filter`, `map`, `slice` et `let s = a[0]`, les résultats du mode possédé comme résultats attendus, en test du compilateur qui échoue aujourd’hui.

## Ce qui est mesuré, enregistré maintenant

Par un script versionné, `scripts/bench-share.mjs`, à un commit nommé, qui écrit `bench/share/results.json` (le commit, la machine, les versions de Node et de Rust, le temps brut de chaque tour) et `RESULTS.md` à côté (décision 0054, C1). Pour W1 et W2 : le TypeScript, le module de chaque option et le TypeScript à nouveau comme second module (le contrôle A/A, constat M042), dans un seul processus, l’ordre alterné d’un tour à l’autre et le premier tour de chacun dit comme échauffement ; 21 tours, trois passes ; la médiane des rapports au TypeScript et son intervalle à 95 % par rééchantillonnage des tours. Mémoire : le tas JavaScript retenu après `run`, mesuré après un ramassage forcé (`--expose-gc`), en octets. Octets livrés : la taille de chaque module. Facilité : les lignes de chaque programme, les mêmes dans chaque option, et toute erreur rencontrée. Le compilateur : `node scripts/check-regression.mjs` avec chaque option.

## Les critères, enregistrés maintenant

1. **K1, juste (bloquant).** W3 donne dans le mode géré les résultats du mode possédé ; les notes originales de W2 sont intactes ; tous les tests des deux modes passent, et une copie puis un changement sur place de la copie ne se voit jamais dans l’original.
2. **K2, plus rapide sur W1.** Le temps de l’option sur W1 au plus 0,50 de celui de s0, la borne haute de son intervalle sous 0,55.
3. **K3, pas plus lente là où un type est changé.** Sur W2, le temps de l’option au plus 1,02 de celui de s1, borne haute ; s1 est la base juste. W2 face à s0 est rapporté : un coût de la correction de F357 à cet endroit n’est pas une régression d’un programme juste.
4. **K4, mémoire.** Sur W1 et W2, le tas retenu au plus 1,10 fois celui de s1 ou une page de 64 Kio de plus (constat M037).
5. **K5, octets et compilateur.** Chaque module de `check-regression` identique, sauf ceux qui prennent une structure ; le compilateur pas plus lent (rapport médian au plus 1,05) ; sa croissance rapportée, un constat ouvert si elle est acceptée (règle de F231).
6. **K6, facilité.** Aucun programme qui se construit aujourd’hui n’a besoin d’un changement ; aucune nouvelle erreur.

L’option choisie remplit K1 à K6 avec le moindre temps sur W1 ; s2 avant s3 à égalité, puisqu’elle n’ajoute rien à l’exécution. Si aucune ne les remplit, s1 atterrit seule pour F357, son coût consigné comme constat ouvert, et la copie de l’A1 reste ouverte.

## Ce que cela ne peut pas montrer, dit maintenant

- Une valeur donnée à JavaScript est partagée avec lui, comme aujourd’hui : un appelant qui change sur place une note rendue change le tableau du module. Le `.d.ts` ne dit pas `readonly` ; s’il le devrait reste ouvert, non mesuré ici.
- Une application, un moteur (V8, Node 24) pour le temps ; G10 (un autre moteur) est nécessaire avant toute affirmation publique.
- L’analyse de s2 porte sur tout le module : un type changé dans une fonction est copié dans toutes les autres. Une analyse plus fine, par endroit, n’est pas mesurée ici.

## Registre

### Les planchers, mesurés (2026-12-16)

À `ecfbee7`, `node scripts/bench-share.mjs --floors`, 21 tours en trois passes, dans Node 24 sur le Xeon de la session ; les tours dans `bench/share/floors.json`, le tableau dans [FLOORS.md](../../../bench/share/FLOORS.md). Chaque version donne le résultat du TypeScript, deux fois.

| W1, l’A1, 2 000 notes | Médiane des rapports au TypeScript, intervalle à 95 % | Face à s0 |
| --------------------- | ----------------------------------------------------- | --------: |
| TypeScript de nouveau | 0,987 (0,965 à 1,019)                                 |           |
| s0                    | 5,582 (5,435 à 5,862)                                 |      1,00 |
| plancher de s1        | 5,738 (5,515 à 5,970)                                 |      1,03 |
| plancher de s2        | 1,025 (0,998 à 1,065)                                 |     0,184 |
| plancher de s3        | 1,002 (0,972 à 1,074)                                 |     0,180 |

- **Les planchers de s2 et de s3 passent K2** avec de la marge : au plus 0,196 du temps de s0 aux bornes (1,065 sur 5,435), là où K2 demande 0,50 et une borne haute sous 0,55. Les deux sont construites.
- **Le plancher de s1 échoue à K2**, comme enregistré : il paie la copie d’aujourd’hui et une de plus. Elle est construite dans tous les cas, base de K3 et repli de F357.
- **Un écart, dit avant que toute option ne soit chronométrée : la sonde de K4 ne lit rien.** Le tas retenu après `run`, après un ramassage forcé, est sorti entre −96 656 et +2 584 octets : `run` rend une chaîne, et ce qu’il garde est dans le bruit du ramasse-miettes lui-même, plus grand que la borne de K4, une page de 64 Kio. K4 est lu sur les options avec la même sonde et dit indéterminé, sauf si une option retient plus que ce bruit ; il ne départage rien ici (constat M001).

### Les options, mesurées (2026-12-16)

À `27e623b`, `node scripts/bench-share.mjs`, 21 tours en trois séries, dans Node 24 sur le Xeon de la session, chaque version Peras construite pour la production ; les tours dans `bench/share/results.json`, les tableaux dans `bench/share/RESULTS.md`. Chaque version a donné le résultat de TypeScript, deux fois, avant d’être chronométrée. Rapports à TypeScript, la médiane et son intervalle à 95 % sur tous les tours ; entre options, le rapport pris tour par tour.

| W1, A1, 2 000 notes | Rapport à TypeScript  | Rapport à s0          |
| ------------------- | --------------------- | --------------------- |
| A/A                 | 1,032 (1,018 à 1,052) |                       |
| s0                  | 5,926 (5,751 à 6,063) | 1                     |
| s1                  | 5,818 (5,662 à 6,056) |                       |
| s2                  | 1,077 (1,053 à 1,129) | 0,184 (0,175 à 0,193) |
| s3                  | 2,876 (2,696 à 3,089) | 0,485 (0,448 à 0,542) |

| W2, notes changées dans une copie | Rapport à TypeScript  | Rapport à s1          |
| --------------------------------- | --------------------- | --------------------- |
| A/A                               | 0,980 (0,942 à 1,002) |                       |
| s0                                | 5,334 (4,561 à 5,731) |                       |
| s1                                | 5,207 (4,377 à 5,586) | 1                     |
| s2                                | 5,256 (4,484 à 5,612) | 0,985 (0,945 à 1,017) |
| s3                                | 2,397 (1,999 à 2,618) | 0,464 (0,416 à 0,485) |

La première série de W2 est plus lente pour TypeScript que les deux autres (l’A/A à 0,548, puis 0,998 et 1,031), donc chaque rapport à TypeScript de cette série est plus bas ; les rapports entre options, pris tour par tour, n’en dépendent pas, et ce sont eux que les critères lisent.

- **K1, juste.** W3 (`bench/share/probe.apeiron`, les cas de F357, puis une écriture par `&`, une méthode `inout self`, une copie et l’original après qu’une partie en a été prise) donne les résultats du mode possédé sous s1, s2 et s3, `1 5 6 7 8 a 1 b 2 / 3 1 2 102 7 12 4 5 2 1 5` ; s0 donne `8 8 8 8 8 b 2 b 2 / 3 3 112 112 7 112 4 5 2 1 5`. Tous les tests des deux modes passent avec s2.
- **K2, plus rapide sur W1.** s2 à 0,184 du temps de s0, borne haute 0,193 ; s3 à 0,485, borne haute 0,542, sous 0,55 de peu ; s1 échoue, comme son plancher le disait.
- **K3, pas plus lent là où un type est changé.** s2 à 0,985 du temps de s1 sur W2, borne haute 1,017, dans 1,02 ; s3 à 0,464. Face à s0, s2 est à 0,981 (0,940 à 1,010) : la correction de F357 ne coûte rien de mesurable à W2.
- **K4, mémoire.** Indéterminé, comme dit avant que les options soient chronométrées : le tas retenu se lit entre −21 504 et +4 816 octets, le bruit du ramasse-miettes ; aucune option ne retient davantage.
- **K5, octets et compilateur.** `node scripts/check-regression.mjs 9bb5040 PERAS_PROTO_SHARE=s2` : 430 modules comparés, `notes.js` d’A1 plus petit (19 752 à 19 649 octets), deux plus grands, deux programmes qui prennent une structure changée, `notes2.js` de W2 (+325, ses copies) et `probe.js` de W3 (+229, la correction de F357) ; tous les autres identiques ; le temps du compilateur 1,002 (0,868 à 1,161). s3 échoue K5 tel que construit : ses fonctions d’exécution allaient dans chaque module géré (+582 octets chacun) ; construit pour ne les porter que là où elles servent, il perdrait encore sur W1. Le compilateur avec les trois options, +20 040 octets ; avec s2 seul, tel qu’atterri, `node scripts/check-regression.mjs 9bb5040` : les trois mêmes modules, tous les autres identiques, le temps du compilateur 0,979 (0,930 à 1,178), sa taille +12 648 octets, constat ouvert F358.
- **K6, facilité.** Aucun programme ne change ; aucune nouvelle erreur ; les deux options sont invisibles à qui écrit.

### Verdict

**s2 atterrit.** Il remplit K1 à K6 avec le plus petit temps sur W1 : A1, les notes, de 5,93 à 1,08 fois le temps de TypeScript, là où le plancher promettait 1,03. s1 était le repli de F357 et n’est pas nécessaire ; s3 est plus lent sur W1 (2,7 fois le temps de s2 : une copie du tableau et une marque de chaque note à chaque `add`, là où s2 fait un `slice()`), et plus rapide sur W2 (0,467 de celui de s2) : là où un type est changé, ne copier qu’à l’écriture bat copier à chaque prise. Ce gain est l’idée I056, une étape suivante : la copie à l’écriture de s3 pour les types que s2 copie, mesurée sur son propre protocole. s1 et s3 sont retirés du compilateur, leurs chiffres ici et leur code à `27e623b` ; `PERAS_PROTO_SHARE` n’est plus lu.

Ce qui atterrit (`crates/perasc-codegen-js/src/share.rs`) : l’analyse des types de structure que chaque instruction d’un module change en place, et les copies là où une valeur d’un tel type est prise d’un endroit ; `copy()` d’un type jamais changé le partage, d’un tableau de ce type est un `slice()`. Deux tests qui échouaient avant : `a_structure_taken_from_an_array_is_its_own` (F357) et `a_structure_never_changed_is_shared`. Un module géré n’en importe aucun autre aujourd’hui (décision 0059) : le jour où il le fera, un type changé dans un module qui importe devra compter dans celui qui le partage, et cette analyse devra couvrir les deux.
