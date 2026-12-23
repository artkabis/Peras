# 0081 : La règle `@frame`

_Version anglaise : [../../en/decisions/0081-the-frame-rule.md](../../en/decisions/0081-the-frame-rule.md)._

_Statut : **f2 atterrie le 2026-12-22**, sur la parole du propriétaire (« Atterrir f2 »), après avoir tenu K1, K2, K3 et K5, et K4 pour ses images ; la mémoire de K4 non tenue telle qu’enregistrée, sa seule croissance faite par les tableaux de la page, dans a0 comme avec l’option ; f4 construit, au-delà de son budget, et retiré. Protocole enregistré le 2026-12-22, avant tout prototype ou mesure, comme la règle du projet le demande ; le budget du compilateur estimé le même jour par une ébauche de f2, construite et mise de côté (+9 248 octets). Elle répond à l’idée I057 et à la règle `@frame` de la phase 6, commandées par le propriétaire le 2026-12-22 (« Enchaîne pour finaliser la phase 6 dans l’ordre », I062). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

Ce que fait Peras aujourd’hui, lu avant d’écrire ceci (constats M019, M064) :

- **La spécification le promet** ([spécification](../spec.md)) : « une fonction annotée `@frame` ne peut ni allouer ni appeler une fonction qui alloue. Le compilateur le prouve ou refuse la construction », pour que la mémoire où une image est dessinée ne grandisse jamais pendant qu’elle l’est, et qu’aucune vue de celle-ci, les pixels du canvas compris, ne devienne périmée.
- **Le parseur accepte `@frame`, et tout `@mot`, et le compilateur les ignore.** `@frame` sur une fonction qui alloue se construit ; `@fram` aussi. L’attribut est gardé dans l’arbre syntaxique (`FnDecl::attributes`) et lu par rien d’autre que son afficheur : une promesse que rien ne tient (constat F366).
- **Ce qui alloue, dans l’IR** : un bloc fait (`ExprKind::Alloc`, `BufOp::New`, `Literal`, `Clone`, une fonction d’exécution qui rend une chaîne `owned`), un environnement fait (`EnvOp::New`, `Shared`), un buffer agrandi (`BufStmt::Push`, `Append`), une valeur de fonction appelée (sa cible inconnue), et l’appel d’une fonction qui fait l’une de ces choses.
- **Le jeu** (`examples/game`) exécute huit noyaux de `game.peras` à chaque image, chacun prenant des tableaux `inout`. Il n’y alloue rien aujourd’hui ; la croissance qu’il a connue le 2026-12-15 était dans sa colle, un tableau ordinaire copié dans la mémoire du module par le chargeur à chaque appel (`$toBuf`), qu’une règle sur les seules fonctions Peras n’aurait pas attrapée (idée I057).

## Ce qu’un utilisateur a sans elle (constat M053)

**a0** : rien ne marque une image ; une fonction qui alloue dans une image se découvre quand la mémoire grandit, par une vue périmée ou la mémoire d’une page qui monte sur une longue session, comme celle du jeu.

## Les options

- **f2, la preuve sur l’IR** : après la lowering, avant toute optimisation, les fonctions qui allouent sont trouvées par ce que leur corps fait et agrandit, puis par leurs appels jusqu’à un point fixe ; une fonction `@frame` parmi elles est refusée (un nouveau code, E0252) à son nom. Ce que l’optimiseur retire ensuite ne change pas le verdict : l’acceptation d’un programme ne dépend jamais d’une optimisation.
- **f4, la preuve sur le WebAssembly** : une fois le module construit, son graphe d’appels, fonctions d’exécution comprises, est parcouru depuis chaque fonction `@frame` ; une qui atteint `alloc` ou `realloc` de l’allocateur est refusée. La preuve la plus forte (aucun chemin vers l’allocateur), mais après l’optimisation, et nommant une fonction plutôt qu’une ligne.
- **La colle, pour l’une ou l’autre** : le chargeur d’une fonction `@frame` prend un `PerasArray` tel quel et refuse, par un `TypeError`, un tableau ordinaire qu’il copierait dans la mémoire du module, la copie étant une allocation de l’image.
- **Non construites, dit maintenant** : f1, la preuve sur la syntaxe, qui listerait de nouveau à la main tout ce que la lowering change en allocation, et s’en écarterait ; et une vérification à l’exécution, l’allocateur qui s’arrête pendant une image, qui ne prouve rien avant que le programme tourne.
- **Et avec chaque option** : un attribut que le compilateur ne connaît pas est refusé (F366), pour qu’un `@frame` mal écrit ne passe pas pour un vrai.

## L’estimation, avant tout prototype (constats M069, M078)

Une ébauche de f2 a été construite le 2026-12-22 à `eea618c` et mise de côté : la passe sur l’IR, le graphe d’appels jusqu’à un point fixe, E0252 avec ses messages dans les deux langues et ses pages (embarquées pour `perasc explain`). Elle refuse l’exemple de la page d’erreur et accepte sa correction ; les huit noyaux du jeu, tous marqués `@frame`, sont acceptés. **Elle ajoute 9 248 octets** à `perasc` (5 355 400 → 5 364 648).

**Budgets, enregistrés maintenant** : **f2, 14 Kio** au-dessus de `eea618c` (l’ébauche, l’attribut inconnu refusé, la colle, un message qui nomme l’allocation ou l’appel qui l’atteint) ; **f4, 14 Kio** (son parcours des fonctions du module à la place de celui de l’IR). Au-delà de son budget, un prototype s’arrête et se mesure pièce par pièce (constat M013).

## Les programmes

- **P1, le jeu** : ses huit noyaux marqués `@frame`, construits comme la page les construit.
- **P2, la sonde** : un fichier de petites fonctions `@frame`, chacune allouant d’une façon, directement et par un appel (un littéral de tableau, `push`, une chaîne gabarit, `copy()`, `slice`, `map`, le `set` d’une `Map`, une valeur de fonction faite et une appelée, `Rc.new`, une structure tenant un tableau, `toJson`), et autant qui n’allouent rien et doivent passer (écritures `inout`, scalaires, vecteurs, boucles, `sum`, l’appel d’une fonction qui n’alloue rien).
- **W1, un long vol** : la page du jeu dans Chromium pendant 18 000 images (cinq minutes à soixante par seconde), sa mémoire WebAssembly lue toutes les 600 images, avec la construction de a0 et celle de l’option.

## Ce qui est mesuré, enregistré maintenant

- **Correction** : sur P2, chaque cas refusé ou accepté comme listé, le refus au nom de la fonction `@frame` ; sur P1, rien de refusé ; un attribut mal écrit refusé.
- **Aucun coût** : chaque module des benchmarks et des exemples, et celui de P1, construit par `check-regression` contre `eea618c`, identique sauf le chargeur d’une fonction `@frame` ; le temps du compilateur, rapport médian.
- **Mémoire et images** : la mémoire de W1, ses pages à chaque lecture, et les temps de ses images, la construction de a0 contre celle de l’option, l’ordre alterné ; l’A/A de a0 contre lui-même.
- **Le compilateur** : sa taille à chaque commit de prototype contre le budget de l’option.
- **Facilité** : ce que dit le message sur chaque cas de P2 : s’il nomme la ligne qui alloue, ou seulement la fonction.

## Les critères, enregistrés maintenant

- **K1, sûre (bloquant)** : chaque cas de P2 qui alloue refusé, directement et par un appel ; un attribut mal écrit refusé.
- **K2, aucun refus à tort** : chaque cas de P2 qui n’alloue rien accepté, et les huit noyaux de P1.
- **K3, aucun coût** : chaque module identique sauf le chargeur d’une fonction `@frame` ; le compilateur pas plus lent (médiane au plus 1,05) ; dans le budget de l’option.
- **K4, une mémoire plate** : la mémoire de W1 du même nombre de pages à chaque lecture après la première, avec l’option ; la médiane de ses images au plus 1,02 de celle de a0, élargie par l’A/A.
- **K5, facilité** : le refus nomme la fonction `@frame` et dit quoi faire ; une option qui nomme la ligne qui alloue passe devant.
- **Choix** : parmi les options qui tiennent K1 à K4, la meilleure sur K5 ; puis le plus petit compilateur.

## Ce que ceci ne peut pas montrer, dit maintenant

- Les allocations que l’exécution fait dans une fonction qu’elle fournit (`includes` sur les chaînes, la recherche dans une table) sont comptées par f4 et pas par f2, qui ne lit que ce que l’IR fait ; P2 dit lesquelles, cas par cas.
- W1 est une page sur une machine ; une image dessinée dans un canvas par `present` (le framebuffer de la décision 0047) n’est pas dans le jeu, et n’est pas mesurée ici.

## Registre

### Les prototypes (2026-12-22)

- **f2, construit** à `927c766` : l’IR avant optimisation est parcourue jusqu’à un point fixe depuis chaque fonction `@frame`, et celle qui crée un bloc du tas, en agrandit un, appelle une valeur de fonction ou appelle une fonction qui le fait est refusée par E0252 à son nom, la fonction appelée nommée quand l’allocation passe par un appel. Un attribut autre que `@frame`, ou placé devant ce qui n’est pas une fonction, est refusé (E0104, constat F366). Le chargeur d’une fonction `@frame` exportée ne prend qu’un `PerasArray`, et ne recopie rien. **12 048 octets**, dans son budget de 14 336 : environ 3,9 Ko de code, 2,5 Ko les deux pages E0252 et 2,9 Ko les messages, embarqués (F366).
- **f4, construit** à `b4ab82a` (`PERAS_PROTO_FRAME=f4`) : le graphe d’appels du module construit, et celui du runtime qu’il importe, parcouru depuis chaque fonction `@frame` exportée ; celle qui atteint `memory.grow` ou un appel indirect est refusée, à son nom. Il réutilise la lecture d’un module par l’élagueur (11 240 octets au-dessus de f2 avant, 6 472 après). **15 008 octets construit seul**, au-delà de son budget de 14 336 ; il ne nomme que la fonction, pas l’appel qui alloue, et ne voit que les fonctions `@frame` exportées du fichier construit, un trou que P2 ne sonde pas (ses cas sont tous exportés).
- **P2** (`crates/perasc-driver/tests/frame.rs`, chaque cas construit en entier pour que les deux options soient jugées de même) : les treize façons d’allouer sont refusées et les sept qui n’allouent rien acceptées, par f2 et par f4 ; un attribut mal écrit et un attribut devant une structure sont refusés. Faire accepter tout à la marche de f4 fait échouer le test.

### Les mesures (2026-12-22)

- **P1** : les huit noyaux du jeu marqués `@frame` se construisent sous les deux options ; rien n’est refusé. Le module est identique à celui d’a0 ; son chargeur a 3 594 octets de moins (`game.js`, 47 680 → 44 086 sous TLSF), les chemins de copie d’un tableau ordinaire partis.
- **Aucun coût** (`check-regression eea618c`, et avec `PERAS_PROTO_FRAME=f4`) : 467 modules comparés, aucun plus gros, le chargeur du jeu le seul changé (plus petit, sous les deux allocateurs) ; le temps du compilateur 1,013 (0,963 à 1,098) pour f2, 1,033 (0,969 à 1,062) pour f4, médianes de 11 tours.
- **W1** (`scripts/bench-frame-rule.mjs`, `bench/frame-rule/w1.json` ; Chromium 158 sans écran, 400 × 225, trois passages de chaque version, l’ordre alterné, un Intel Xeon à 2,30 GHz, 4 cœurs ; le jeu piloté vers l’avant, Peras pour moteur) : le travail des images, médiane, option contre a0 passage par passage, **1,035, 0,984, 1,033**, médiane 1,033 ; l’A/A d’a0 entre ses passages, son plus grand écart **0,088**. La mémoire : **1 812 pages, puis 1 851 à partir d’un relevé du douzième ou treizième, jusqu’au dernier, dans chaque passage des deux versions de même**.
- **Où la mémoire a grandi** (un passage ajouté après le protocole, un écart, la construction de l’option, 9 000 images, chaque `__perasHeap.array` de la page relevé avec son image) : la page crée ses tableaux aux images 7 à 299, puis quatre tableaux `f64` de 80 000 à l’image 6 843, qui font passer la mémoire de 1 812 à 1 851 pages ; rien d’autre. Ce sont les tableaux de la page, créés en JavaScript pour une simulation qu’elle lance, hors de toute fonction `@frame` ; les noyaux, prouvés sans allocation, n’ont jamais agrandi la mémoire.

### Verdict (2026-12-22)

- **K1, la justesse** : tenu par f2 ; tenu par f4 sur P2, qui n’atteint pas son trou (une fonction `@frame` non exportée).
- **K2, aucun refus à tort** : tenu par les deux, les sept cas de P2 et les huit noyaux de P1 acceptés.
- **K3, aucun coût** : tenu par f2 (dans son budget, 1,013) ; f4 au-delà de son budget (15 008 sur 14 336), donc il échoue à K3.
- **K4, une mémoire plate** : la médiane des images 1,033 de celle d’a0, sous 1,02 élargi de l’écart de l’A/A, 0,088 : tenu. La mémoire **n’est pas plate au sens où K4 était écrit**, dans les passages de l’option comme dans ceux d’a0 : une croissance de 39 pages, que fait la page, pas les noyaux. K4 tel qu’enregistré demandait à la page ce que `@frame` ne peut promettre, un JavaScript qui n’alloue rien ; ce que la règle promet, des noyaux qui n’agrandissent jamais la mémoire pendant qu’une image se dessine, tient. Dit tel quel : K4 non tenu tel qu’enregistré, sa cause montrée hors de l’option.
- **K5, la facilité** : f2 nomme la fonction et, à travers un appel, la fonction appelée qui alloue ; f4 ne nomme que la fonction. f2 se classe premier.
- **Choix** : f2, la seule option dans son budget, et première sur K5. Il ne tient pas K4 tel qu’enregistré ; son atterrissage est la parole du propriétaire.

### Atterrissage (2026-12-22)

- **f2 atterrit** sur la parole du propriétaire (« Atterrir f2 »), à qui K4 a été dit tel quel. **f4 est retiré** du compilateur le même jour, avec sa marche sur la lecture de l’élagueur et son interrupteur dans le driver ; son code est gardé à `b4ab82a`, ses chiffres ci-dessus.
- **Trouvé en atterrissant** (constat F367) : un module géré acceptait `@frame` et ne prouvait rien, la preuve ne tournant que dans la lowering des modules possédés. `@frame` y est désormais refusé par E0243, la correction d’écrire la fonction dans un module `.peras` ; le test échouait avant.
- **Mis à jour** : une page de guide, [Des images qui n’allouent pas](../guide/frame.md), ses blocs compilés par le test de la doc ; le statut, le `@frame` de la phase 6 barré dans la feuille de route, la page d’architecture, `agents/today.md`, les README, le changelog ; l’idée I057 faite ; F366 corrigé. Le compilateur, 5 368 184 octets, environ 12 800 au-dessus d’`eea618c` : le prix de la fonctionnalité, accepté avec elle, gardé comme constat ouvert F368.
