# 0065 : Les chaînes à travers le mur entre JavaScript et WebAssembly

_Version anglaise : [../../en/decisions/0065-strings-across-the-wall.md](../../en/decisions/0065-strings-across-the-wall.md)._

_Statut : protocole enregistré le 2026-12-07, avant tout prototype et toute mesure, comme le demande la règle du projet ; prototypes s1 à s3 construits le 2026-12-07, rien de mesuré encore. Elle répond au constat F318 et ouvre l’idée I005, choisie par le propriétaire le 2026-12-07, dont le but est des chaînes traitées aussi vite qu’en JavaScript, ou plus vite là où c’est possible. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’est intégré._

## Contexte

Ce qui est connu, lu avant d’écrire ceci (constats M019, M058, M059) :

- **Comment une chaîne passe aujourd’hui**, lu dans la colle qu’écrit `perasc-codegen-wasm` (`crates/perasc-codegen-wasm/src/lib.rs`, `$toStr`, `$bytesStr`, `$readStr`, `$takeStr`) : une chaîne donnée à une fonction exportée est copiée en UTF-8 dans un bloc que le runtime alloue (`buf_new`), par un `DataView` et un `Uint8Array` créés à chaque appel et `TextEncoder.encodeInto`, avec la place d’un octet par caractère et un huitième de plus, puis de trois octets par caractère restant si cela ne suffisait pas ; le bloc est libéré après l’appel (`buf_release`), sauf si le paramètre est `sink`. Une chaîne rendue est lue par un nouveau `DataView`, un nouveau `Uint8Array` et un `TextDecoder` fatal, puis libérée.
- **Ce que cela coûte, profilé en retirant** (constat F318, Node 24, un Xeon à 2,30 GHz) : `len(s)`, qui rend `s.length`, 185 à 190 ns par appel sur 8 ou 64 caractères ASCII, là où le `s.length` de JavaScript prend 6 ns et un appel avec un entier 7 ; les deux vues créées à chaque appel en font environ 100 ns ; gardées tant que la mémoire ne grandit pas, 92 à 94 ns. Sur 64 caractères accentués, 385 à 460 ns, encodés en deux tours ; 150 avec la place pour trois octets par caractère. `echo(s)`, la chaîne rendue, 440 à 1070 ns, pas encore décomposé. Un profil, qui ne décide rien (décision 0054).
- **Aucune charge du dépôt ne donne de chaînes au module depuis JavaScript** : les charges de F220 font leurs chaînes dans le module (constat M059). Les charges ci-dessous sont nouvelles.
- **Une `String` de Peras est faite d’octets UTF-8 dans la mémoire du module**, et `s.length` compte des octets : ce que JavaScript tient en UTF-16 ou en Latin-1 est transcodé à chaque passage.
- **Les JS String Builtins de WebAssembly** permettent à un module de recevoir une chaîne JavaScript comme un `externref` et de lire sa longueur et ses unités UTF-16 par des fonctions du moteur (`wasm:js-string`), sans copie : dans Chrome depuis la 130, donc dans Node 24, et dans Safari depuis la 26.2 ; l’état de Firefox n’était pas confirmé le 2026-12-07 ([MDN](https://developer.mozilla.org/en-US/docs/WebAssembly/JavaScript_builtins), [web-features](https://web-platform-dx.github.io/web-features-explorer/features/wasm-string-builtins)). Ils lisent de l’UTF-16, là où les chaînes de Peras et son `s.length` sont en UTF-8.
- **wasm-bindgen**, la colle du WebAssembly de Rust, écrit un texte ASCII par une boucle sur `charCodeAt` et n’appelle `encodeInto` qu’à partir du premier caractère qui n’est pas ASCII, et garde ses vues de la mémoire tant que la mémoire ne grandit pas. Il est dans le dépôt par `perasc build --backend rust`, qui ne compile pas encore un programme qui utilise le tas (lu le 2026-12-07 : « the IR uses the heap, which the Rust backend does not compile yet ») : il est cité, pas mesuré (constat M049).

## Ce qu’a un utilisateur sans elle (constat M053)

Deux choses. Un utilisateur qui a besoin de vitesse aujourd’hui écrit le travail en TypeScript, où une chaîne ne coûte rien à passer : c’est la référence à laquelle chaque option est comparée, le but du propriétaire. Et un utilisateur qui a beaucoup de chaînes à donner les joint en une seule, la donne une fois et la découpe dans le module, ce que Peras permet aujourd’hui : c’est la base de s5. Les unités que l’utilisateur rencontre sont les nanosecondes par appel et les millisecondes par charge, données à côté de chaque rapport.

## Les options

- **s0, aujourd’hui.** La référence.
- **s1, les vues gardées** : la colle garde un `Uint8Array` et un `DataView` de la mémoire et ne les recrée que lorsque le tampon de la mémoire n’est plus le même, après qu’elle a grandi ; chaque lecture et chaque écriture de la colle passe par eux. La place réservée reste celle d’aujourd’hui.
- **s2, une zone de passage pour une chaîne empruntée** : une chaîne donnée à un paramètre qui n’est pas `sink` est écrite dans un bloc que la colle garde pour la place de ce paramètre et réutilise d’un appel à l’autre, agrandi quand une chaîne n’y tient pas, au lieu d’un bloc alloué et libéré à chaque appel. Un appel qui arrive pendant que la zone est utilisée, un rappel qui appelle de nouveau le module, prend un bloc à lui comme aujourd’hui. Un paramètre `sink` garde la manière d’aujourd’hui.
- **s3, un texte court écrit et lu par une boucle** : à l’aller, les caractères sont écrits un à un par une boucle sur `charCodeAt` tant qu’ils sont ASCII, `encodeInto` prenant le relais au premier qui ne l’est pas, avec la place de trois octets par caractère restant ; au retour, une chaîne d’au plus _L_ octets, tous ASCII, est faite par `String.fromCharCode` sur eux au lieu de `TextDecoder`, qui garde les plus longues et les autres. _L_ est choisi parmi 16, 32, 64 et 128 sur le profil de F318, avant toute mesure, et écrit ici comme un écart (constat M003).
- **s4, les JS String Builtins** : un paramètre `String` emprunté reçu comme la chaîne JavaScript elle-même, lue par `wasm:js-string` sans copie, la copie gardée là où un moteur ne les a pas. Elle change la manière dont le module lit une chaîne, de l’UTF-16 derrière une `String` en UTF-8, et c’est un travail du compilateur : son **plancher** est mesuré d’abord (constat M041), un module écrit pour les charges, qui reçoit un `externref` et calcule ce qu’elles calculent par les builtins, longueurs en UTF-8 comprises. Si le plancher n’est pas plus rapide que la meilleure de s1 à s3 sur une charge, avec son intervalle, s4 n’est pas construite, et le plancher est sa mesure.
- **s5, des chaînes données en un seul lot** : une fonction exportée qui prend un tableau de chaînes, écrites dans le module en un seul passage, leurs longueurs à côté. Elle change ce qu’écrit un utilisateur, donc son **plancher** est mesuré d’abord aussi : la colle qui range les chaînes à la main dans un seul bloc, et le module qui le parcourt, face à la base qui joint et découpe, qu’un utilisateur a aujourd’hui. Si le plancher n’est pas plus rapide que cette base, avec son intervalle, s5 n’est pas construite.
- **Mesurées seules aussi** (constat M043) : s1, s2 et s3 changent trois choses qui s’ajoutent ; chacune est mesurée seule par rapport à s0 (a1, les vues ; a2, la zone ; a3, les boucles), à côté de l’échelle s1, s2, s3, afin que chaque gain soit attribué à ce qui le fait.
- **Pas construites, dit maintenant** : une chaîne gardée en cache par la colle, donnée de nouveau sans changement (elle tiendrait l’identité d’une chaîne JavaScript, que la colle ne peut connaître sans une table aussi coûteuse que la copie, et ne changerait aucune charge ci-dessous, où les chaînes varient) ; et les chaînes du module tenues en UTF-16 (un changement de tout le texte du langage, décision 0020, au-delà de cette décision).

## Les programmes

Nouveaux, dans `bench/strings/`, chacun écrit en Peras et en TypeScript faisant le même travail, chacun en ASCII et en texte français accentué, chacun vérifié pour donner le même résultat dans les deux avant que tout temps soit pris :

- **X1, des clés comptées** : 1 000 000 de clés de 8 à 24 caractères, 1 000 distinctes, données une à une à `count(key)`, qui les compte dans une `Map<String, i32>` du module ; le résultat, les comptes de la table relus.
- **X2, des lignes analysées** : 200 000 lignes d’un CSV de ventes, d’environ 60 octets chacune, données une à une à `parse(line)`, qui additionne un champ ; le résultat, la somme.
- **X3, des étiquettes rendues** : 1 000 000 d’appels à `label(i)`, qui rend une chaîne de 8 à 32 caractères, dont JavaScript additionne les longueurs.
- **X4, un texte donné et rendu** : un paragraphe de 4 Kio, donné 10 000 fois à `shout(text)`, qui le rend avec ses lettres ASCII en capitales.
- **X5, beaucoup de chaînes à la fois** (pour s5 seulement) : les 1 000 000 de clés de X1 données par lots de 1 000, face aux mêmes clés jointes par `"\n"`, données une fois par lot et découpées dans le module.

Construits pour la production (`--allocator tlsf`, constat M029). Les programmes gardés, qu’aucune option ne peut rendre plus lents : le jardin, l’étang, le flux (`examples/stream`, dont `digest(text)` prend son texte de JavaScript), Mnemosyne (`examples/mnemosyne`, dont `render(text)` prend du Markdown et rend du HTML), et chaque module du dépôt par `check-regression`.

## Ce qui est mesuré, enregistré maintenant

La mesure est faite par un script commité, `scripts/bench-strings.mjs`, à un commit nommé, sur les machines de GitHub par `measure.yml` (idée I023) ; il écrit `bench/strings/crossing/results.json`, avec le commit, la machine, les versions de Node, de Chromium et de Rust, les options et le temps brut de chaque tour, et `RESULTS.md` à côté (décision 0054, C1). Son `--check` exécute chaque ligne qu’exécute la mesure, avec un petit tour (constat M060). Il utilise `scripts/stats.mjs` pour chaque intervalle.

1. **La justesse, avant que tout temps soit pris** : chaque version donne le résultat de s0 deux fois sur chaque charge et les deux textes ; et les bords, chacun un test de la colle : une chaîne vide, une chaîne d’un caractère de quatre octets, un demi-codet isolé (changé en U+FFFD comme le fait `encodeInto` aujourd’hui), un U+FEFF gardé au début (constat F217), une chaîne qui fait grandir la mémoire pendant son propre appel, un rappel qui appelle de nouveau le module pendant que sa zone est utilisée, un paramètre `sink`, et des octets donnés comme un `Uint8Array`, qui ne sont pas de l’UTF-8, refusés comme aujourd’hui.
2. **Le bruit, d’abord** : trois séries A/A, s0 contre lui-même, avant que toute option soit chronométrée ; le plus petit effet décelable, la plus grande demi-largeur de leurs intervalles à 95 % (décision 0054, C2) ; s’il dépasse 0,025, le nombre de tours est augmenté jusqu’à ce qu’il ne le dépasse plus, et ce nombre est écrit ici avant que les options soient chronométrées.
3. **La vitesse** : sous Node, dans un seul processus, s0, s0 de nouveau (A/A), a1, a2, a3, s1, s2, s3, les planchers de s4 et de s5 et le TypeScript, l’ordre alterné à chaque tour, deux appels de chauffe par version à chaque tour, rien d’autre ne tournant (décision 0054, G7) ; 21 tours pour commencer. Le rapport à s0 et à TypeScript pris tour par tour, sa médiane et son intervalle à 95 % par un bootstrap de 10 000 tirages ; les nanosecondes par appel à côté. De nouveau dans Chromium, et dans WebKit là où c’est possible (G10).
4. **La charge CPU** : `process.cpuUsage` rapporté au temps réel, comme le mesure la décision 0012.
5. **La mémoire et les octets** : la mémoire à la fin de chaque charge ; les octets de la colle, bruts et compressés, sous chaque option, et ceux de chaque module par `check-regression` (les options changent la colle ; le `.wasm` d’un module devrait rester identique, et c’est vérifié).
6. **Le compilateur** : son temps par `check-regression` (rapport médian d’au plus 1,05) et sa taille.
7. **La facilité** : s1 à s4 ne changent rien de ce qu’écrit un utilisateur. Les lignes et les notions de s5 sont comptées sur X5 face à la base qui joint et découpe.

## Les critères, enregistrés maintenant

Une option est gardée quand tout ceci tient :

- chaque résultat est le même, sur chaque charge et chaque bord de l’étape 1 ;
- X1, X2 ou X3 prend au plus 0,90 du temps de s0, tout l’intervalle à 95 % sous 0,90, l’intervalle du contrôle A/A contenant 1 ;
- aucune charge, et aucun programme gardé, ne prend plus de 1,02 du temps de s0, le haut de l’intervalle au plus à 1,02 ;
- la mémoire au plus 1,10 fois celle de s0 ou une page de 64 Kio de plus (constat M037) ;
- la colle grandit au plus de ce que l’option mesure et enregistre, ses octets donnés ; chaque `.wasm` identique, sauf sous s4 ;
- le compilateur pas plus lent que 1,05.

Un intervalle qui chevauche un seuil donne « pas montré », jamais une réussite (constat M001). Parmi les options gardées, celle qui écrit le moins de colle, à moins qu’une autre prenne au plus 0,95 de son temps sur X1, X2 ou X3, son intervalle en dessous. **Face à TypeScript**, le but du propriétaire : le rapport de chaque version à TypeScript est donné sur chaque charge, et le verdict dit, charge par charge, si Peras atteint TypeScript (l’intervalle à 1,00 ou en dessous), et sinon de combien il en reste loin et quel plancher le rattraperait. Cela ne décide aucune option à soi seul : une option qui divise le passage par deux et reste derrière TypeScript reste une amélioration.

## Ce que ceci ne peut pas montrer, dit maintenant

- **Un appel qui ne fait presque rien ne peut pas atteindre JavaScript par une copie** : `s.length` coûte 6 ns à JavaScript, et toute copie d’une chaîne coûte plus. s1 à s3 réduisent la copie ; seule s4 la supprime, sur les moteurs qui ont les builtins. Là où Peras peut être plus rapide que JavaScript, c’est dans le travail fait sur une chaîne une fois qu’elle est dans le module, ce que mesurent X2 et X4, et dans les chaînes qui ne passent jamais, celles de F220, auxquelles cette décision ne touche pas.
- **V8 en décide la plus grande part** : `encodeInto`, `TextDecoder` et les builtins sont du moteur ; un gain mesuré sous Node 24 est montré pour cette version, écrite dans les résultats, et l’exécution dans WebKit dit s’il tient ailleurs.
- **Firefox ne tourne pas** dans ce dépôt ; un verdict n’en dit rien.
- **s4 et s5 sont mesurées par des planchers** : un plancher borne le gain d’une option, il ne montre pas que le compilateur peut l’atteindre ; si l’une est gardée, son prototype est mesuré sous les mêmes critères avant d’être intégré.

## Registre

### Écarts au protocole, avant toute mesure (2026-12-07)

- **_L_ : aucune longueur enregistrée ne donne de gain au retour, et s3 garde `TextDecoder`.** Lu sous Node 24 sur un Xeon à 2,30 GHz, 200 000 chaînes par manière, 11 tours alternés après 2, tout en ASCII : à 16 octets, `TextDecoder` 128 ns, une boucle sur `String.fromCharCode` 138, `String.fromCharCode.apply` 146 ; à 32, 122, 226 et 226 ; à 64, 133, 395 et 380 ; à 128, 100, 584 et 500. s3 est la boucle à l’aller seule.
- **Un appel qui arrive pendant qu’une zone est utilisée ne s’écrit pas en Peras aujourd’hui** : un module possédé n’appelle aucun JavaScript (les blocs `extern` sont ceux d’un module managé, `crates/perasc-syntax/src/ast.rs`), donc rien ne le rappelle pendant un appel. Ce bord est testé sur la colle elle-même, une place prêtée deux fois avant d’être rendue, et reste dans les tests pour le jour où un module possédé pourra appeler au-dehors.
- **Les vues des tableaux passent aussi par les vues de s1**, comme le protocole le dit de « chaque lecture et chaque écriture de la colle » : les cinq `DataView` et le `Uint8Array` des aides des tableaux ; la vue des nombres décimaux, `$memoryBytes`, déjà gardée, est laissée telle quelle.

### Les prototypes (2026-12-07)

`crates/perasc-codegen-wasm/src/strings_proto.rs`, choisis par `PERAS_PROTO_STRINGS` (`a1`, `a2`, `a3`, `s1`, `s2`, `s3` ; `s0` sinon). Il réécrit les aides de chaînes de la colle par des remplacements exacts, chacun vérifié pour n’apparaître qu’une fois, afin qu’un changement de la colle arrête le prototype au lieu de passer en silence ; un paramètre de chaîne empruntée devient `$lendStr(text, slot)` et `$endStr(slot, h)` sous une zone, une place par position de paramètre, numérotée sur tout le chargeur ; `__perasHeap.live()` et `checkLeaks()` libèrent d’abord les zones qu’aucun appel n’utilise, pour qu’une fuite soit comptée comme avant.

- **Sous s0, rien ne change** : la colle et le `.wasm` d’un programme qui prend et rend des chaînes, du flux (`telemetry`) et de Mnemosyne (`markdown`) sont identiques, octet pour octet, à ceux du compilateur d’avant le prototype.
- **Les bords**, sous s0, a1, a2, a3, s1, s2 et s3, 76 résultats chacun, tous identiques à ceux de s0 : une chaîne vide, `é`, un caractère de quatre octets, un demi-codet isolé seul et devant une lettre (U+FFFD, comme `encodeInto`), un U+FEFF gardé au début, 100 caractères ASCII et 120 accentués, 5 000 mélangés, chacun par `len`, une fonction de deux chaînes, une copie rendue, une chaîne `sink` rendue, un appel qui fait grandir la mémoire de 40 000 à 240 000 éléments avant de relire sa chaîne, et un appel qui s’arrête sur un indice hors des bornes ; des octets valides donnés comme un `Uint8Array`, des invalides refusés par une `TypeError` ; une zone agrandie à 10 000 octets, puis donnée un octet, puis 10 000 octets accentués ; sous a2, s2 et s3, une place prêtée deux fois donne un bloc à elle, puis est réutilisée.
- **Gardés par une vérification** : `node scripts/bench-strings.mjs --check`, dans la CI, construit `bench/strings/edges.peras` sous chaque option et s’arrête quand l’une ne donne pas les résultats de s0, laisse un bloc au-delà des appels qui s’arrêtent, ou prête deux fois un même bloc. Cassée exprès, la boucle laissant passer les caractères Latin-1 comme des octets, elle s’arrête sur a3 et s3 (`TextDecoder` : les octets ne sont pas de l’UTF-8), et passe de nouveau une fois rétablie (constat M015).
- **Un bogue trouvé à côté**, constat F319 : un appel qui s’arrête sur un indice hors des bornes laisse ses blocs vivants, sous s0 comme sous chaque option.
- **Un premier regard, qui ne décide rien** (un processus, pas d’A/A) : `len` sur 8 caractères ASCII 195 ns sous s0, 102 sous s1, 115 sous s2, 56 sous s3 ; sur 64 caractères accentués 574, 423, 356 et 216. a2 seule est plus lente que s0, 1,24 à 1,47 : sans les vues gardées, la zone crée plus de vues qu’aujourd’hui. Sur 4 Kio rendus, a1 et s1 sortent à 1,11 à 1,13 : la mesure dira si cela tient.
