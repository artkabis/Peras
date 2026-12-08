# 0066 : Les chaînes lues là où elles sont, par les fonctions intégrées du moteur

_Version anglaise : [../../en/decisions/0066-strings-read-in-place.md](../../en/decisions/0066-strings-read-in-place.md)._

_Statut : protocole enregistré le 2026-12-08, avant tout plancher, prototype ou mesure, comme la règle du projet le demande. Elle répond à l’idée I024, celle du propriétaire, et suit la décision 0065, qui conclut avec s3b et lui donne s4, dont le plancher a passé là-bas sur les chaînes courtes et échoué sur le long texte ASCII. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

Ce qui est connu, lu avant d’écrire ceci (constats M019, M049, M058) :

- **Le plancher de s4 de la décision 0065** ([`bench/strings/s4-floor.wat`](../../../bench/strings/s4-floor.wat), Node 24, un Xeon à 2,30 GHz, 24 × 10 blocs en miroir), rapporté à s0, en ASCII et en texte accentué : X1 0,205 et 0,087, X2 0,419 et 0,346, X3 0,162 et 0,134, X5 un par un 0,282 et 0,202 ; X4 1,818 et 0,585 ; X5 joint 1,255 et 0,972. s3b, l’option avec laquelle 0065 conclut, donne X1 0,646 et 0,612, X2 0,851 et 0,817, X3 0,851 et 0,863.
- **Où le plancher perd, lu dans son texte** : le `shout` de X4 copie déjà la chaîne une fois, par `intoCharCodeArray`, dans un tableau d’unités UTF-16 du GC de WebAssembly, le parcourt et refait une chaîne par `fromCharCodeArray` ; sur 4 Kio d’ASCII, cette copie et cette chaîne coûtent plus que l’`encodeInto` de s0 dans la mémoire du module et `TextDecoder`. X5 joint appelle `charCodeAt` à chacune des 4 Kio d’unités pour compter ses octets UTF-8. Sur les chaînes courtes, la traversée domine, et les fonctions intégrées la suppriment ; sur les longues, le travail par unité domine, et la copie d’octets UTF-8 par le moteur gagne.
- **Le compilateur ne connaît pas `externref` aujourd’hui** : aucun fichier de `crates/` ne le nomme (lu le 2026-12-08). Une `String` de Peras est faite d’octets UTF-8 dans la mémoire du module, et `s.length` compte des octets ; sous s4, une longueur est un parcours d’unités UTF-16.
- **Un `externref` ne peut pas être rangé dans la mémoire linéaire** : une chaîne gardée dans un `Array<String>`, une `Map` ou un champ vit dans la mémoire du module, donc une chaîne gardée y est copiée sous chaque option ici ; X5 en tableau traverse par une copie sous toutes.
- **Les fonctions intégrées** sont dans Chrome depuis la 130, donc dans Node 24 et dans le Chromium de ce conteneur (158), et dans Safari depuis la 26.2 ; l’état de Firefox n’était pas confirmé le 2026-12-07 (les sources de la décision 0065). Un moteur qui ne les a pas ne peut faire tourner un module qui importe `wasm:js-string` que par un polyfill JavaScript, dont chaque appel traverse le mur.
- **WebKit n’est pas installé dans ce conteneur**, qui ne lance pas `playwright install` : cette décision tourne dans Node et Chromium, et dit ce qu’elle ne peut pas montrer de Safari.

## Ce qu’un utilisateur a sans elle (constat M053)

s3b, une fois la décision 0065 atterrie : chaque option est lue par rapport à elle. Et TypeScript, où une chaîne ne coûte rien à passer, le but du propriétaire. Les unités que l’utilisateur rencontre sont des nanosecondes par appel et des millisecondes par charge, données à côté de chaque rapport.

## Les options

- **h0, s3b.** La référence, ce que 0065 fait atterrir.
- **h1, s4 seule** : un paramètre `String` emprunté reçu comme la chaîne JavaScript (`externref`), chaque opération par `wasm:js-string` ; un parcours de toute une chaîne par `charCodeAt` ou par un tableau d’unités UTF-16. Son plancher est celui de 0065, mesuré de nouveau ici.
- **h2, s4 avec une copie pour les longs parcours** : une seule représentation, la chaîne JavaScript ; les opérations qui ne parcourent pas une chaîne (`==`, `+`, une tranche, un caractère à un indice) par les fonctions intégrées ; une opération qui parcourt toute une chaîne (une boucle sur ses caractères, `split`, `toUpperCase`, `parseI32`, sa longueur en octets UTF-8) lit ses unités par `charCodeAt` quand elle en a au plus _B_, et au-delà la copie une fois dans la mémoire du module en octets UTF-8, à la manière de s3b, par une aide de la glue que le module importe, puis parcourt les octets ; une longue chaîne rendue est lue par `TextDecoder`, comme sous s3b. Seuls les parcours sont compilés deux fois, la borne testée dans le module.
- **h3, deux représentations choisies à la traversée** (l’idée I024 telle que le propriétaire l’a posée) : la glue donne une chaîne d’au plus _B_ unités comme la chaîne JavaScript et une plus longue copiée comme le fait s3b ; chaque fonction qui prend une chaîne est compilée pour les deux, la glue en choisissant une à chaque appel.
- **_B_** est choisi parmi 64, 128, 256, 512, 1 024, 2 048 et 4 096 unités sur un profil de X6 ci-dessous, h1 contre h0, avant qu’aucune option ne soit chronométrée, et écrit ici comme un écart (constat M003) : la plus grande longueur dont le rapport reste sous 0,90, comme 0065 a choisi la borne de s3b.
- **Les moteurs sans les fonctions intégrées** : sous h1 à h3, la glue vérifie que le moteur les a (`WebAssembly.validate` d’un module qui en importe une, avec `builtins`), et charge le module de h0 sinon ; les octets des deux sont comptés, et ce chemin est mesuré en refusant exprès les fonctions intégrées.
- **Non construit, dit maintenant** : des chaînes gardées comme `externref` dans une table du module, pour qu’un `Array<String>` ou une `Map` les tienne sans copie (un changement de la façon dont le module garde chaque chaîne, au-delà de cette décision) ; les chaînes du module tenues en UTF-16 (décision 0020) ; un polyfill JavaScript de `wasm:js-string` comme chemin pour un moteur qui ne les a pas (chaque unité lue traverserait le mur, les 4 Kio de X4 quatre mille fois).

## Les planchers d’abord (constat M041)

Chaque option est d’abord un module écrit à la main, avec la disposition et le travail que le compilateur produirait, mesuré dans les tours des options (constat M048), sa source gardée dans `bench/strings/` :

- **h1** : `s4-floor.wat` tel quel.
- **h2** : `s4-floor.wat` avec une mémoire et une aide importée qui y écrit une chaîne en UTF-8 (`encodeInto`) et une qui relit des octets (`TextDecoder`) ; `shout`, `parse`, `one` et `joined` prennent la copie au-delà de _B_ unités.
- **h3** : une glue écrite à la main sur la construction de h0 et le plancher de h1, qui choisit l’une ou l’autre à chaque appel selon la longueur de la chaîne ; ses octets sont la somme des deux.

Une option dont le plancher échoue aux critères ci-dessous n’est pas construite, le plancher étant sa mesure. Le prototype d’une option gardée est construit dans le compilateur (`PERAS_PROTO_STRINGS`) et mesuré selon les mêmes critères avant d’atterrir.

## Les programmes

Ceux de la décision 0065, `bench/strings/workloads.peras` et `workloads.ts`, les quatorze programmes de X1 à X5 en ASCII et en texte accentué, et un nouveau :

- **X6, la longueur d’un parcours** : `shout(text)` et `joined(text)` sur des textes de 16, 64, 256, 1 024, 4 096 et 16 384 octets, en ASCII et accentués, 4 Mio de texte donnés en tout à chaque longueur ; c’est là qu’on lit où la borne doit tomber.

Les programmes gardés, qu’aucune option ne doit rendre plus lents : ceux de 0065, le jardin, l’étang, le flux et Mnémosyne, et chaque module du dépôt par `check-regression`.

## Ce qui est mesuré, enregistré maintenant

Par `scripts/bench-strings.mjs` à un commit nommé, qui écrit ses résultats avec le commit, la machine, les versions de Node, Chromium et Rust, les options et le temps brut de chaque tour, à côté d’un tableau (décision 0054, C1) ; son `--check` passe par chaque ligne que la mesure exécute, au centième des tailles (constat M060).

1. **L’exactitude** : chaque version donne deux fois le résultat de h0, sur chaque programme, les deux textes et les deux instances ; un prototype garde aussi les bords de 0065.
2. **Le bruit, d’abord** : trois passes A/A, h0 contre elle-même, 24 × 10 blocs en miroir (le calendrier de la décision 0065) ; la plus grande demi-largeur au plus 0,025 sur chaque programme, un biais compté comme 0065 le compte (constat M061) ; la marge d’un programme, sa demi-largeur et son biais, ou la distance à 1 de son témoin dans la passe si elle est plus grande.
3. **La vitesse** : dans Node, dans un processus, h0, h0 encore, h1, h2, h3 et le TypeScript, l’ordre alternant, les deux instances, deux appels de chauffe ; le rapport à h0 et à TypeScript pris tour par tour, sa médiane et son intervalle à 95 % par `scripts/stats.mjs`. De nouveau dans Chromium (G10) ; WebKit là où il peut tourner, ce qui n’est pas ce conteneur.
4. **La charge processeur** : `process.cpuUsage` sur le temps écoulé, dans Node.
5. **La mémoire et les octets** : la mémoire à la fin de chaque programme ; le `.wasm` et la glue, bruts et compressés, sous chaque option, le module de h0 compté là où une option l’embarque pour les moteurs sans les fonctions intégrées.
6. **Les moteurs sans les fonctions intégrées** : chaque option gardée, ses fonctions intégrées refusées exprès, donne les résultats et le temps de h0.
7. **Le compilateur**, pour un prototype : son temps par `check-regression` (rapport médian au plus 1,05) et sa taille, les octets qu’apportent `externref` et les parcours compilés deux fois.
8. **La facilité** : aucune option ne change ce qu’un utilisateur écrit ; les lignes et les notions qu’un prototype ajoute au compilateur sont comptées.

## Les critères, enregistrés maintenant

Une option est gardée quand tout ceci tient :

- chaque résultat est celui de h0, sur chaque programme, texte et bord ;
- X1, X2 ou X3 prend au plus 0,90 du temps de h0, tout l’intervalle à 95 % en dessous, élargi par la marge du programme ;
- aucun programme de X1 à X6, et aucun programme gardé, ne prend plus de 1,02 du temps de h0, le haut de l’intervalle au plus 1,02 après sa marge ;
- la mémoire au plus 1,10 fois celle de h0 ou une page de 64 Kio de plus (constat M037) ;
- les octets livrés grossissent au plus de ce que l’option mesure et consigne, donnés bruts et compressés ;
- sur un moteur sans les fonctions intégrées, les résultats et le temps de h0, dans la même borne de 1,02 ;
- pour un prototype, le compilateur pas plus lent que 1,05.

Un intervalle qui chevauche un seuil donne « non montré », jamais un succès (constat M001). Des options gardées, celle qui livre le moins d’octets, à moins qu’une autre ne prenne au plus 0,95 de son temps sur X1, X2 ou X3, son intervalle en dessous. Face à TypeScript, le rapport de chaque version sur chaque programme, et le verdict dit où Peras l’atteint.

## Ce que ceci ne peut pas montrer, dit maintenant

- **Un plancher borne un gain** : il ne montre pas que le compilateur peut l’atteindre ; un prototype est mesuré avant que rien n’atterrisse.
- **Les chaînes gardées dans la mémoire du module** (un `Array<String>`, une `Map`, un champ) sont copiées sous chaque option ; cette décision accélère la traversée d’une chaîne lue puis lâchée, pas d’une chaîne gardée.
- **Safari et Firefox ne tournent pas** : la vitesse des fonctions intégrées chez eux, et le choix de h3 à chaque appel, ne sont pas montrés ; le verdict le dit.
- **V8 en décide l’essentiel** : les fonctions intégrées, `encodeInto` et `TextDecoder` sont celles du moteur ; un gain est montré pour les versions écrites dans les résultats.

## Registre

### Écarts au protocole, avant toute mesure (2026-12-08)

- **X6, écrit, et la façon de lire _B_, enregistrée avant le profil** : X6 est dans [`scripts/strings-runner.mjs`](../../../scripts/strings-runner.mjs), `x6-shout-<octets>-<texte>` et `x6-joined-<octets>-<texte>`, 24 programmes : un texte coupé à un caractère pour tenir au plus sa longueur en octets UTF-8, le paragraphe de X4 répété pour `shout`, les clés de X1 jointes par `"\n"` pour `joined`, 4 Mio donnés en tout à chaque longueur ; sous `--check`, au centième, chaque version donne le résultat de s3b, le plancher de s4 compris. `bench-strings.mjs` prend `--out` et `--decision`, pour que les résultats de cette décision aillent dans `bench/strings/read-in-place/` et que ceux de 0065 restent comme mesurés. Le profil : `--only x6 --blocks 10 --mirror --rounds 24 --versions "s3b again,s4 floor,typescript" --decision 0066 --out read-in-place`, une passe dans Node, environ 4 minutes. _B_ est la plus grande longueur _L_ parmi 64, 256, 1 024 et 4 096 (les longueurs de X6 qui sont parmi les candidates de _B_) telle qu’à _L_ et à chaque longueur plus courte de X6, `shout` et `joined`, texte ASCII et accentué, le plancher de s4 prenne moins de 0,90 du temps de s3b, tout l’intervalle à 95 % élargi de la distance à 1 du témoin de la passe (s3b again) ; un texte accentué de _L_ octets tient moins d’unités que _L_, donc _B_ en unités est _L_ lu sur le texte ASCII. Si aucune longueur ne passe, h2 et h3 ne sont pas construites, le profil étant leur mesure (constat M041).
- **Le profil de X6, mesuré** (2026-12-08, commit `4fb7bc9`, un Xeon à 2,10 GHz, Node 24, 24 × 10 blocs en miroir, une passe, [RESULTS-b10-m.md](../../../bench/strings/read-in-place/RESULTS-b10-m.md), [results-b10-m.json](../../../bench/strings/read-in-place/results-b10-m.json)) : chaque version donne le résultat de s3b sur les 24 programmes. Le plancher de s4 sur s3b, la borne haute élargie par le témoin de la passe, `shout` puis `joined` : en ASCII, 16 octets 0,189 (0,194) et 0,360 (0,364), 64 octets 0,305 (0,315) et 0,607 (0,646), 256 octets 0,762 (0,770) et **1,325 (1,360)**, 1 024 octets 1,531 et 2,439, 4 096 octets 1,837 et 2,879, 16 384 octets 2,059 et 3,074 ; en texte accentué, 0,206 et 0,150, 0,202 et 0,378, 0,353 et 0,439, 0,513 et 0,765, 0,597 et 1,662, 0,611 et 1,096. **_B_ vaut 64 unités**, par la règle enregistrée : chaque programme passe à 16 et 64 octets, et `joined` en ASCII échoue à 256, son parcours par `charCodeAt` de 256 unités à 1,33 fois la copie de s3b. Les deux parcours se croisent à part : `shout` en ASCII entre 256 et 1 024 octets, en texte accentué au-delà de 16 384 ; `joined` en ASCII entre 64 et 256, en texte accentué entre 1 024 et 4 096. Chaque programme a un bloc de moins de 2 ms, signalé comme le demande le protocole : à partir de 256 octets, une part de s3b prend 0,14 à 1,8 ms ; les intervalles restent à ±0,02 et la borne tombe là où les rapports valent 0,65 et 1,36, loin de 0,90 de part et d’autre.
- **Les planchers de h2 et h3, écrits** (2026-12-08, avant qu’aucun ne soit chronométré) : [`bench/strings/h2-floor.wat`](../../../bench/strings/h2-floor.wat), le plancher de s4 avec une mémoire et deux imports de la glue, `encode` (`encodeInto` dans la mémoire à l’adresse 0, la place de trois octets par unité, la mémoire agrandie quand une chaîne en demande plus) et `decode` (`TextDecoder`), une vue de la mémoire gardée tant qu’elle ne grandit pas ; `parse`, `shout`, `one` et `joined` lisent les unités par les fonctions intégrées jusqu’à _B_ = 64 et parcourent les octets copiés au-delà ; 2 325 octets (1 303 compressés), sa glue 409 (250). Le plancher de h3 est une glue écrite à la main dans `bench-strings.mjs` (`hybrid`), sur des instances à elle du module de s3b et du plancher de s4 : une chaîne de 64 unités au plus va au plancher de s4, une plus longue au module de s3b, à chaque appel ; X3, qui ne prend aucune chaîne, tourne sur le plancher de s4, dont il fait les chaînes, et X5 en tableau sur celui de s3b ; ses octets sont ceux des deux modules et les siens, 11 291 de `.wasm` (5 483 compressés) et 15 562 de glue (5 429). Sous `--check`, chaque version donne deux fois le résultat de s3b sur les 38 programmes, les deux instances. Cassé exprès, le `shout` long de h2 laissant de côté les lettres `u` à `z`, la vérification s’arrête sur X4 et sur X6 dès 256 octets, passe à 16 et 64, et passe de nouveau une fois restauré (constat M015) ; une première casse, `z` seul, passait : les textes ne contiennent aucun `z`, une mutation qui n’atteignait pas ce qu’elle teste (skill `peras-compiler`).
- **Phase 2, le bruit, passée** (2026-12-08, commit `6a4789d`, le Xeon à 2,10 GHz, Node 24, 24 × 10 blocs en miroir, trois passes, environ 25 minutes, [AA-b10-m.md](../../../bench/strings/read-in-place/AA-b10-m.md), [aa-b10-m.json](../../../bench/strings/read-in-place/aa-b10-m.json)) : la plus grande demi-largeur vaut 0,0024 à 0,0152, sous 0,025 sur les 38 programmes. Les témoins de quatre programmes laissent 1 dehors aux trois passes, leurs biais comptés (constat M061) : X1 en texte accentué 0,026, comme dans la décision 0065 (0,021), le `shout` de X6 sur 16 octets de texte accentué 0,026, X1 en ASCII 0,010, X5 une à une en texte accentué 0,010. Les marges, demi-largeur et biais : 0,004 à 0,036, le `shout` de X6 sur 16 octets accentués et X1 en texte accentué les plus larges. Des blocs de moins de 2 ms sont signalés sur X6 dès 256 octets, comme dans le profil. Chaque seuil de 0,90 reste lisible ; sur ces quatre programmes, la borne de 1,02 donne « non montré » sous sa marge. Ses temps bruts, et ceux du profil, sont écrits à la nanoseconde, au-delà de la résolution de l’horloge, comme `bench-strings.mjs` les écrit depuis, pour que chaque fichier reste sous 1 Mio (constat M052) : 1,35 Mo tel qu’écrit d’abord, 0,73 Mo.
