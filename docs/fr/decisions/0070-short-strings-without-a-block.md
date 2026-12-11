# 0070 : Les chaînes courtes tenues sans bloc du tas

_Version anglaise : [../../en/decisions/0070-short-strings-without-a-block.md](../../en/decisions/0070-short-strings-without-a-block.md)._

_Statut : protocole enregistré le 2026-12-11, avant tout temps pris, prototype ou mesure, comme la règle du projet le demande ; les planchers écrits le même jour, chacun donnant le résultat de son programme, rien de chronométré. Elle répond à l’idée I030 et au constat F220, lancée par le propriétaire le 2026-12-11 (« On peut intercaler 2 ? »), entre les étapes de la phase 7. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’entre._

## Contexte

Ce que fait Peras aujourd’hui, lu avant d’écrire ceci (constats M019, M020) :

- **Toute chaîne est un bloc du tas.** Une chaîne est un `i32`, l’adresse d’un en-tête de 16 octets (longueur, capacité, adresse de ses octets, taille d’un élément), alloué par l’allocateur et libéré à la fin de la portée de son propriétaire (`crates/perasc-runtime/runtime/buffers.wat`). Une chaîne courte prend déjà une allocation, pas deux : jusqu’à 256 octets suivent son en-tête dans le même bloc (`INLINE`, `INLINE_MAX`). En faire une, en copier une et en libérer une sont chacun un appel à l’allocateur.
- **Ce qu’elle coûte, par retrait** (constat F220, `node scripts/profile-options.mjs` à `e63366c`, Node 24, 21 tours) : sur le W2 de la décision 0028, une ligne qui tient une chaîne courte faite par un gabarit, la chaîne fait 0,84 du temps : sans chaîne dans la ligne, 0,164 ; un littéral à la place du gabarit, 0,711 ; le gabarit seul, 0,910. Sur W3, les noms copiés hors d’une table font 0,52 du temps ; la décision 0069 prête une valeur dont le repli est prêté, ce que n’est pas le repli gabarit de W3, et W3 n’en change pas.
- **Ce que fait JavaScript** : V8 tient chaque chaîne comme un objet de son tas, les courtes comprises ; sa vitesse sur W2 et W3 vient d’une pépinière qui alloue en avançant un pointeur et libère par un balayage, pas de chaînes sans objet. Le module géré prend 0,12 à 0,36 du temps du module owned sur ces charges (F220).
- **Ce que font d’autres** : une chaîne tenue dans sa propre poignée quand elle est courte, l’« optimisation des petites chaînes », est dans les bibliothèques standard de C++ (libc++ jusqu’à 22 octets, libstdc++ jusqu’à 15) et dans les crates Rust `smol_str` et `compact_str` (jusqu’à 23 ou 24 octets) ; elle est citée ici, jamais installée (la règle du projet).

## Ce qu’un utilisateur a sans elle (constat M053)

La chaîne telle qu’écrite, un bloc par chaîne, la référence ; ou les octets tenus à la main dans des entiers à côté de leur longueur, ce qu’est le plancher de chaque programme ci-dessous : des lignes de décalages et de masques, le texte n’étant plus une chaîne, rien des méthodes des chaînes. L’unité que rencontre l’utilisateur est le temps de la boucle, en millisecondes, donnée à côté de chaque rapport.

## Les planchers d’abord (constat M041)

Avant de concevoir une option, le plancher de chaque programme est écrit à la main en Peras, les octets de la chaîne courte dans un `i64` et sa longueur à côté, aucun bloc du tas, son résultat celui du programme, octet pour octet, commité dans `bench/short/` avec ce protocole. C’est le moins que pourrait coûter une chaîne tenue dans sa propre poignée : il fait les octets, copie un mot là où la chaîne est copiée, et lit la longueur ; il ne paie rien du test qu’une option ajouterait à chaque opération sur une chaîne (courte ou non), que la mesure des options trouverait. Si l’intervalle d’aucun plancher n’atteint sous la borne de gain ci-dessous, aucune option n’est construite, et la décision consigne les planchers comme sa mesure.

- **Le plancher de W2** (`bench/short/w2-floor.peras`) : la chaîne de la ligne, `r${i % 100}`, écrite dans un `i64` comme le gabarit l’écrit, en UTF-8, le premier octet au plus bas.
- **Le plancher de W3** (`bench/short/w3-floor.peras`) : la table tient une structure du mot et de la longueur pour chaque nom, `name${k}` (7 octets au plus) ; un nom lu hors de la table est une copie du mot ; le repli, `unknown ${id}`, plus long que ce que tient un mot, garde son bloc, comme il le ferait sous une telle représentation.

## Les programmes

- **W2**, le W2 de la décision 0028, chaque ligne bonne, tel que profilé pour F220 (`bench/short/w2.peras`, copie de `bench/options/profile/w2v0.peras`) : 1 000 000 de lignes, chacune tenant une chaîne courte faite par un gabarit, sa longueur lue.
- **W3**, le W3 de la décision 0069 (`bench/short/w3.peras`, copie de `bench/lend/w3.peras`) : 1 000 000 de recherches dans une table de 900 noms courts, trouvés neuf fois sur dix, le nom copié hors de la table ; son repli un gabarit.
- **Pour les options, dit maintenant et non chronométré par les planchers** : un programme de chaînes longues, qu’une option ralentit par son test et n’accélère jamais (le W4 de la décision 0069 ajoute des libellés à un texte qui grandit) ; le tableau de bord de la décision 0014 ; le registre ; chaque module du dépôt par `check-regression`.

## Les options, dites maintenant et construites seulement si un plancher passe

- **k0, un bloc par chaîne** : la disposition d’aujourd’hui, la référence.
- **k1, une chaîne courte dans la poignée** : une chaîne d’au plus N octets tenue dans la valeur elle-même, un bit de la poignée disant laquelle ; chaque opération sur les chaînes le teste d’abord. Sa disposition (une poignée `i32` qui tient 3 octets, un `i64` qui en tient 7, ou une valeur plus large), N et ce qui passe vers JavaScript sont choisis après les planchers, par un protocole à eux écrit dans le registre de cette décision avant tout prototype.
- **Non construites, dit maintenant** : des chaînes comptées et partagées (le `Rc` de la décision 0032 le donne à qui le demande ; il change la libération de chaque chaîne, pas son allocation) ; une arène pour les chaînes d’une boucle (la décision 0043 a mesuré les arènes et ne les a pas gardées ; elles peuvent revenir avec `@frame`).

## Ce qui est mesuré, enregistré maintenant

La mesure est faite par un script commité, `node scripts/bench-lend.mjs --set short`, à un commit nommé ; il écrit `bench/short/results.json`, avec le commit, la machine, les versions de Node et de Rust et le temps brut de chaque tour, et `RESULTS.md` à côté (décision 0054, C1) ; chaque intervalle par `scripts/stats.mjs`.

1. **La justesse, avant tout temps pris** : chaque plancher donne deux fois le résultat de son programme sur une instance, à 10 000 et à 1 000 000, dans chaque moteur.
2. **Le bruit, d’abord** : `--aa`, trois passes A/A, k0 contre lui-même, à 21 tours ; le plus petit effet détectable est la plus grande demi-largeur de leurs intervalles à 95 % (décision 0054, C2). S’il dépasse la moitié de la distance de 1 à la borne de gain, 0,10 pour 0,80, les tours sont augmentés jusqu’à ce qu’il ne la dépasse plus, et le nombre retenu est écrit ici avant que les planchers soient chronométrés.
3. **La vitesse** : dans Node 24, dans un seul processus, k0, k0 de nouveau et le plancher, l’ordre alterné à chaque tour, deux appels de chauffe par version à chaque tour, rien d’autre ne tournant (décision 0054, G7). Le rapport à k0 pris tour par tour, sa médiane et son intervalle à 95 % par un bootstrap de 10 000 tirages. La même chose dans Chromium (`--browser chromium`), un second moteur (G10), qui ne décide rien seul.
4. **La charge CPU** : `process.cpuUsage` sur le temps réel dans Node, comme la décision 0012 la mesure.
5. **La mémoire et les octets** : la taille de chaque module, brute et gzippée ; la mémoire à la fin de la boucle (un plancher sans tas lit 0).
6. **La facilité** : les lignes du plancher contre celles du programme, comptées ; ce qu’une option épargnerait à un utilisateur, ce sont les lignes du plancher, puisqu’une option ne change rien de ce qu’il écrit.

## Les critères, enregistrés maintenant

Les planchers passent, et une option peut être conçue, quand :

- chaque plancher donne le résultat de son programme, dans les deux moteurs ;
- le plancher de W2 ou de W3 prend au plus 0,80 du temps de k0 dans Node 24, tout l’intervalle à 95 % sous 0,80, l’intervalle du contrôle A/A contenant 1.

Un intervalle qui chevauche 0,80 donne « non montré », jamais un succès (constat M001). Les critères d’une option elle-même (chaque programme et module gardé à au plus 1,02, aucun module plus gros sauf ceux mesurés plus rapides, la mémoire à au plus 1,10 fois ou une page de plus, le compilateur à au plus 1,05) sont ceux de la décision 0069, écrits de nouveau dans le protocole de l’option avant qu’elle soit construite.

## Ce que ceci ne peut pas montrer, dit maintenant

- **Un plancher ne paie aucun test** : une option teste la forme de chaque chaîne à chaque opération ; le plancher montre ce que gagne le retrait du bloc, pas ce que coûte le test. Un plancher qui passe de peu peut donner une option qui ne passe pas.
- **Une seule famille de moteurs** : Node et Chromium sont tous deux V8 ; Firefox et WebKit ne tournent pas (G10 pour V8 seulement).
- **Deux programmes de chaînes courtes**, choisis parce que le profil de F220 y a trouvé le coût ; une application réelle dont les chaînes sont longues ne gagnerait rien et paierait le test.

## Registre

Rien de mesuré encore.
