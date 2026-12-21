# 0067 : Le JSON dans les modules owned

_Version anglaise : [../../en/decisions/0067-json-in-owned-modules.md](../../en/decisions/0067-json-in-owned-modules.md)._

_Statut : **atterrie le 2026-12-21 avec j1w**, sur la parole du propriétaire (« Atterris j1w avec W3 en constat ouvert ») : un module possédé lit et écrit du JSON, plus vite que j0 sur W1, W2 et W4 dans les deux moteurs ; W3, beaucoup de petits textes, reste plus lent dans Chromium et dans Node 22, un constat ouvert (F364) lié à l’idée I024. Avant cela : plancher de I024 sur W3 mesuré le 2026-12-09 : il passe dans Chromium (0,745 de j0), tout son gain dans la chaîne rendue, pas dans le texte lu par les fonctions natives (idée I028) ; le socle reste à commander par le propriétaire. Second tour mesuré le 2026-12-09 : L2, le scanner inliné, gardé dans j1w, W3 à 0,95 de j0 dans Node et 1,11 dans Chromium, où le passage du texte fait l’écart (idée I024) ; L1 et L3 non choisis, retirés ; j1w toujours derrière son option, la suite revenant au propriétaire. La grille mesurée le 2026-12-09, j1w pas une amélioration sur chaque axe (W3 1,20 à 1,26 de j0), gardé par le propriétaire derrière son option, pas par défaut ; planchers mesurés le 2026-12-09 : j1h non construite, le plancher de j1w passe et son prototype attend le propriétaire. Protocole enregistré le 2026-12-08, avant tout plancher, prototype ou mesure, comme la règle du projet le demande. Elle répond à ce que le constat F120 laisse ouvert, la première friction que classe la [décision 0046](0046-what-to-build-next-again.md), et reprend les deux voies dans un module owned que la [décision 0038](0038-json.md) a laissées à une décision ultérieure. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’entre._

## Contexte

Ce que fait Peras aujourd’hui, lu avant d’écrire ceci (constats M019, M064) :

- **Un module managed lit et écrit du JSON** (décision 0038, j1) : `T.fromJson(text)` donne un `Result<T, String>`, l’erreur nommant le chemin (`servers[0].port: …`), et `x.toJson()` écrit une structure, une énumération ou un tableau. Son lecteur est `JSON.parse`, puis la valeur vérifiée contre `T` par un lecteur fait une fois par type.
- **Un module owned refuse les deux avec E0900**, à sa descente. Depuis `92c4fcc` (constat F120), `perasc check` et un éditeur le signalent aussi ; avant, seul `perasc build` le faisait.
- **Un module owned ne reçoit une structure de JavaScript que comme paramètre d’une fonction exportée** : le chargeur copie l’objet dedans selon sa forme (`Shape` dans `crates/perasc-ir/src/lib.rs` : les scalaires d’une structure, un tableau de structures en un tampon par champ, une chaîne en octets UTF-8, une énumération, une option, une map). Aucun import du module ne rend une telle valeur : la copie va dans un sens, à un appel depuis JavaScript.
- **Le code Peras ne peut pas lire les octets d’une chaîne un à un** : ses méthodes sont `split`, `slice`, `indexOf`, `parseI32` et leurs semblables (`docs/fr/reference/methods.md`). Un utilisateur ne peut pas écrire un lecteur JSON en Peras, et un plancher non plus.
- **Un texte qui traverse est copié** (décision 0065, s3b ; la décision 0066 l’a gardée) : 10 Mo de JSON donnés à un module owned sont écrits une fois dans sa mémoire.

## Ce qu’a un utilisateur sans elle (constat M053)

**j0** : l’application lit le texte en JavaScript (`JSON.parse`) et passe l’objet à une fonction exportée du module owned, dont le chargeur le copie selon sa forme, une forme fausse levée en `TypeError`. Un texte que le module tient, fait ou gardé en lui, ne peut pas être lu. Le chercheur d’itinéraires de la décision 0046, A4, ne pouvait pas lire son réseau depuis du JSON et le construit en code.

## Les options

- **j0. Comme aujourd’hui**, la référence contre laquelle chaque option est mesurée.
- **j1h, par l’hôte** : `T.fromJson(text)` dans un module owned donne les octets du texte à la glue (un import), qui les décode, appelle `JSON.parse`, vérifie la valeur contre `T` avec le lecteur du j1 managed et son chemin, et la copie dans le module selon la forme de `T`, comme un paramètre est copié ; `x.toJson()` copie la valeur hors du module selon sa forme et appelle `JSON.stringify`. Nouveau : un import qui rend une valeur selon sa forme.
- **j1w, en WebAssembly** : un lecteur JSON dans le module, un scanner dans le runtime (`perasc-runtime/runtime/`) et un lecteur par type fait dans l’IR, qui remplit la disposition de `T` depuis les octets du texte et nomme le chemin d’une erreur comme le j1 managed ; `x.toJson()` écrit les octets dans le module. Le texte ne retourne jamais en JavaScript.
- **Non construits, dit dès maintenant** : j2, une valeur `Json` lue par `get` et `at`, mesurée et non choisie par la décision 0038 pour tout programme qui connaît sa forme ; un lecteur écrit en Peras par l’utilisateur (aucun moyen d’atteindre un octet, plus haut) ; une bibliothèque JavaScript (la règle du projet).

Les programmes écrits pour une option utilisent les mêmes `T.fromJson(text)` et `x.toJson()` qu’un module managed : j1h et j1w diffèrent par leur coût, jamais par ce qu’un programme écrit ou obtient.

## Les planchers d’abord (constat M041)

Chaque option est d’abord un module ou une glue écrits à la main, mesurés dans les tours des options (constat M048), leur source gardée dans `bench/json/` :

- **j1h** : la glue de la mesure fait à la main ce que ferait l’import de j1h : le texte prêté comme s3b le prête, relu par le `$readStr` de s3b, `JSON.parse`, le lecteur de `T` du j1 managed (celui du build `.apeiron`), puis la fonction exportée de j0 appelée avec l’objet. Son coût est celui de j0 et les deux traversées du texte.
- **j1w** : un lecteur en Rust compilé en WebAssembly (`serde_json`, son `Deserialize` dérivé pour chaque type, comme le compilateur ferait un lecteur par type), qui lit les enregistrements de P2 et les réglages de P1 depuis les octets et somme le champ. Sa disposition est celle de Rust, pas celle de Peras : il borne la vitesse qu’atteint un lecteur en WebAssembly, pas celle qu’atteindrait celui du compilateur. Dit dès maintenant, pour qu’un plancher qui passe ne soit pas lu comme le chiffre de j1w (constat M046).

Une option dont le plancher échoue aux critères ci-dessous n’est pas construite, le plancher étant sa mesure. Le prototype d’une option gardée est construit dans le compilateur (`PERAS_PROTO_JSON_OWNED`) et mesuré selon les mêmes critères avant d’entrer.

## Les programmes

Ceux de la décision 0038, écrits en modules owned (`bench/json/owned/`), et un tiré d’une application :

- **P1**, des réglages lus d’un texte dans une structure : une structure imbriquée, un tableau de structures, un champ optionnel, une énumération ; un texte invalide répondu par un message qui nomme le champ.
- **P2**, 100 000 enregistrements lus d’un texte (`id`, `name`, `price`, `tags`), un champ sommé.
- **P3**, un résumé écrit en JSON.
- **P4**, cinq textes invalides (mal formé, un champ manquant, un mauvais type, un nombre hors de l’intervalle de son entier, une variante inconnue) : ce que chaque option dit au programme, et si une valeur fausse peut passer inaperçue.
- **A4**, le chercheur d’itinéraires de la décision 0046, son réseau lu d’un texte JSON plutôt que construit en code, les itinéraires qu’il trouve inchangés.

## Ce qui est mesuré, enregistré maintenant

1. **Exactitude** : chaque programme donne le résultat de TypeScript sous chaque option, sur les deux instances ; `toJson` puis `fromJson` rend la valeur ; les textes de P4 sont refusés sous chaque option avec le chemin que nomme le j1 managed ; `perasc check` ne signale rien que `perasc build` refuse.
2. **Vitesse**, du texte au résultat du programme, dans Node puis dans Chromium (constat M051, G10), 24 tours en blocs et en miroir comme les mesurent les décisions 0065 et 0066, l’ordre alterné, deux appels d’échauffement par version à chaque tour, le rapport médian tour par tour et son intervalle à 95 % :
   - **W1**, un texte de 100 000 enregistrements, environ 10 Mo, lu et un champ sommé (P2) ;
   - **W2**, 100 000 enregistrements écrits en JSON ;
   - **W3**, les réglages de P1 lus 100 000 fois, là où le coût de chaque traversée compte le plus ;
   - **W4**, le réseau de A4 lu, puis ses trois itinéraires.
     Les versions : j0, j1h, j1w, le j1 managed pour son chiffre, et TypeScript (`JSON.parse`, puis les champs vérifiés à la main, comme la décision 0038 l’a écrit).
3. **Charge CPU**, le temps pendant lequel un cœur est occupé sur le temps réel, comme la décision 0012 la mesure.
4. **Mémoire**, celle du module à la fin de chaque charge et son pic, contre j0.
5. **Octets** : chaque module, brut et gzippé, sa glue ; chaque module du dépôt sous chaque option par `scripts/check-regression.mjs`, qui donne aussi le temps de compilation et la taille du compilateur.
6. **Facilité** : P1 à P4 et A4 écrits pour j0 (son JavaScript compté) et pour j1 (un programme pour j1h et j1w), comptés comme la décision 0038 compte : lignes, notions à apprendre, erreurs rencontrées.
7. **Bruit** : j0 contre lui-même dans les mêmes tours, trois passes, avant qu’une option soit chronométrée (constat M042) ; un seuil dans sa marge ne décide rien.

## Les critères, enregistrés maintenant

- **Chaque résultat est le même**, sous chaque option, sur les deux instances, dans les deux moteurs.
- **Contre j0, ce qu’a un utilisateur** : W1, W3 et W4 au plus 1,02 du temps de j0, élargi de la marge ; W2 au plus 1,02 de celui de j0, qui écrit avec `JSON.stringify` de l’objet que le module rend.
- **Mémoire** : à la fin, au plus 1,10 fois celle de j0 ou une page de 64 Kio de plus (constat M037) ; le pic rapporté, et un pic au-dessus de deux fois celui de j0 nommé comme un coût.
- **Octets** : chaque module qui ne lit pas de JSON identique à celui d’aujourd’hui ; un module qui en lit rapporté, brut et gzippé.
- **Le compilateur** pas plus lent que 1,05, sa taille rapportée.
- **Facilité** : le programme en Peras seul au plus les lignes de j0, Peras et JavaScript comptés.

## Ce que ceci ne peut pas montrer, dit maintenant

- Le plancher de j1w est le lecteur de Rust, pas celui du compilateur : un plancher qui passe montre qu’un lecteur en WebAssembly le peut, pas que j1w le fera.
- WebKit n’est pas installé dans ce conteneur ; Firefox n’est pas lancé.
- Les textes sont faits par la mesure, comme ceux de la décision 0038 ; le texte d’une vraie API n’est pas mesuré.

## Registre

### Écart : les planchers sur W1 et W3 seulement (2026-12-09, sur la parole du propriétaire, avant tout plancher)

Le propriétaire, 2026-12-09 : cinq à sept heures, c’est trop pour une si petite partie du langage. Les planchers sont mesurés sur ce qui départage j1h et j1w, le reste gardé pour le prototype de l’option choisie :

- **Gardé** : les deux planchers ; W1 (les 100 000 enregistrements de P2 lus, un champ sommé) et W3 (les réglages de P1 lus 100 000 fois) ; j0 et la référence à côté ; l’A/A de j0 contre lui-même dans les mêmes tours ; l’exactitude, la charge du processeur, les octets et la mémoire du module à la fin.
- **Laissé au prototype** : W2 et W4, P3, P4 et A4, Chromium, les 24 tours en blocs et en miroir (21 tours alternés, comme la décision 0038 a mesuré), la facilité comptée.
- **Pourquoi j1w reste** : le plancher de j1h fait le travail de j0 et davantage (le passage du texte, sa relecture, la vérification contre `T`), donc il peut au mieux égaler j0 ; seule j1w, qui remplit la disposition de `T` depuis les octets sans faire d’objet JavaScript, peut battre ce qu’un utilisateur a. La laisser de côté manquerait la seule option qui peut gagner.
- **Les planchers tels qu’écrits** : le glue de j1h fait passer le texte dans le module possédé comme s3b le fait, décode les mêmes octets UTF-8 avec `TextDecoder` (comme `$readStr`), les analyse, vérifie chaque champ contre `T` comme la référence le fait à la main (le lecteur de j1 géré, fait dans le JavaScript du module, ne peut pas être appelé seul), puis appelle la fonction exportée de j0 avec l’objet. Le plancher de j1w est une crate de `serde_json` compilée pour `wasm32-unknown-unknown` (`bench/json/floor-j1w/`), le texte écrit dans sa mémoire comme le glue écrit une chaîne ; sa chaîne de résultat relue de la même façon.
- **Le critère inchangé** : le plancher d’une option à au plus 1,02 du temps de j0 sur W1 et W3, élargi par la marge de l’A/A.

### Les planchers mesurés (2026-12-09, à `27148ec`)

`node scripts/bench-json-owned.mjs`, trois passes de 21 tours, l’ordre alterné, un appel non chronométré de chaque version avant chaque passe ; Intel Xeon à 2,30 GHz, 4 cœurs, Node v22.23.5 ; modules possédés construits avec `--allocator tlsf`, le plancher de j1w avec `--release`. Chaque version donne la réponse de la référence sur les deux charges. Résultats dans [bench/json/OWNED.md](../../../bench/json/OWNED.md), les tours bruts dans [owned-rounds.json](../../../bench/json/owned-rounds.json).

| / j0, médiane [95 %], trois passes       | W1, 100 000 enregistrements sommés (j0 : 99 ms)                    | W3, réglages lus 100 000 fois (j0 : 116 ms)                        |
| ---------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| référence, JavaScript à la main          | 0,289, 0,305, 0,317                                                | 0,390, 0,384, 0,391                                                |
| j0 A/A                                   | 0,997 [0,969, 1,018] ; 0,981 [0,964, 1,000] ; 0,969 [0,950, 1,036] | 1,012 [0,981, 1,088] ; 1,022 [0,985, 1,047] ; 1,009 [0,983, 1,018] |
| borne, 1,02 élargi par la marge de l’A/A | 1,070                                                              | 1,108                                                              |
| plancher de j1h                          | 1,120 [1,038, 1,222] ; 1,046 [1,012, 1,074] ; 1,008 [0,965, 1,063] | 1,185 [1,165, 1,217] ; 1,233 [1,195, 1,279] ; 1,207 [1,163, 1,237] |
| plancher de j1w                          | 0,352 [0,339, 0,362] ; 0,345 [0,327, 0,380] ; 0,315 [0,273, 0,339] | 0,700 [0,673, 0,720] ; 0,719 [0,705, 0,739] ; 0,720 [0,698, 0,730] |

- **j1h échoue** : son plancher dépasse la borne à chaque passe de W3 (1,19 à 1,23), et n’est pas montré sur W1 (une passe au-dessus, une au-dessous). Une option dont le moindre coût échoue déjà n’est pas construite (constat M041).
- **Le plancher de j1w passe, de loin** : environ un tiers du temps de j0 sur W1, sept dixièmes sur W3, un cœur occupé. Ce que j0 paie, c’est la copie de l’objet par forme dans le module : la référence, le même `JSON.parse` sans passage, prend 0,29 à 0,39 de j0. j1w rejoint la référence sur W1 et reste plus lente qu’elle sur W3, où chacun des 100 000 appels fait passer un texte court.
- **Octets** : le plancher de j1w fait 118 522 octets (46 686 compressés), contre 17 096 (6 744) pour le module possédé de P2 : le code générique de `serde_json` et le formatage de Rust, pas ce que pèserait un lecteur fait par le compilateur pour un seul `T`. Le prototype le mesure ; ce plancher ne le borne pas.
- **Mémoire** : l’unique instance du plancher sert les deux charges et sa mémoire ne rétrécit jamais, donc ses 34 752 Kio à la fin sont le texte de 10 Mo de W1 et ses enregistrements, pas W3 ; le module de j0 finit W1 à 22 272 Kio. Un défaut du plancher, gardé tel que mesuré : sa mémoire par charge revient au prototype, contre la borne de la décision 0054 (1,10 fois ou une page de plus).
- **Grille** : G1 à G8 tenues (protocole et écart enregistrés avant le plancher, script et tours bruts committés, constructions et machine nommées, A/A en trois passes, intervalles à 95 %, ordre alterné et chauffe dite, résultats vérifiés) ; G9 et G10 non, donc aucune affirmation publique.

**Verdict des planchers** : seule j1w va à un prototype, un lecteur de `T` généré en WebAssembly par le compilateur, mesuré sur la grille complète du protocole (W1 à W4, P1 à P4, Chromium, octets, mémoire, facilité) ; j1h n’est pas construite. Le prototype attend la parole du propriétaire.

### Écart : la grille telle que construite (2026-12-09, avant ses passes)

Sur la parole du propriétaire du 2026-12-09, le prototype de j1w a été construit, `toJson` avec lui, puis la grille complète du protocole, `node scripts/bench-json-grid.mjs` (ses charges dans `scripts/json-runner.mjs`), sans d’abord rendre le lecteur plus rapide. Ce qu’elle fait que le protocole ne disait pas, écrit avant aucune de ses passes :

- **Les versions** : TypeScript, j0, j0 encore (l’A/A, sa propre construction mesurée dans les mêmes tours), j1w (`PERAS_PROTO_JSON_OWNED=j1w`) et j1 géré ; j1h n’est pas une version, son plancher ayant échoué.
- **Les tours** : 24 en miroir, comme les mesure le `runProgram` de la décision 0065 (chaque partie quatre tours de suite, les deux ordres, les deux instances ; deux appels de la même partie en échauffement avant chaque appel mesuré), trois passes, dans Node puis dans Chromium. Les 100 000 lectures de W3 sont coupées en 10 blocs de 10 000 ; W1, W2 et W4 sont mesurées entières à chaque tour, un appel chacune, le texte étant unique.
- **A4 dans un module géré** : ses paramètres `: sink String` y sont écrits `: String`, un module géré refusant `sink` (E0243) ; ses itinéraires sont les mêmes.
- **Mémoire** : la mémoire linéaire d’un module ne rétrécit jamais, donc sa taille à la fin d’une charge est aussi son pic ; j1 géré n’a pas de mémoire linéaire et rien n’est rapporté pour lui.
- **P4** : chacun des cinq textes porte une erreur, et on demande à chaque version ce qu’elle dit. Deux différences avec j1 géré sont connues avant la passe et non atteintes par ces textes : quand un texte porte plusieurs erreurs, j1w nomme la première dans l’ordre du texte, j1 géré la première dans l’ordre du type ; et d’un texte qui n’est pas du JSON, j1w dit « unexpected end » ou « unexpected text at byte N » là où V8 donne ses propres mots.
- **L’aller-retour** : le tableau de W2, écrit par le `toJson` de j1w, est relu par le j1w de P2 sous `items` (`{"items": …}`), les `Records` de P2 y tenant le tableau, et ses prix sommés contre la somme calculée.
- **`--check`** exécute tout au centième de l’échelle, un tour et une passe, sans rien écrire ; `--preview` donne un aperçu en moins de tours, dit avec la marge de son A/A (constat M066).

### La grille mesurée (2026-12-09, à `a781298`)

`node scripts/bench-json-grid.mjs`, puis avec `--browser chromium` : trois passes de 24 tours en miroir chacune, Intel Xeon à 2,30 GHz, 4 cœurs, Node v22.23.5 et Chromium 158.0.8127.36 ; modules possédés construits avec `--allocator tlsf`. Résultats dans [bench/json/grid/RESULTS.md](../../../bench/json/grid/RESULTS.md) et [RESULTS-chromium.md](../../../bench/json/grid/RESULTS-chromium.md), les tours bruts à côté. Une première passe à `9fd9470` avait donné les mêmes chiffres à quelques centièmes près (W3 1,223 dans Node, 1,192 dans Chromium) ; elle a été refaite parce que `check-regression` a ensuite trouvé le constat F327, dont la correction a changé les modules de j1w.

**Exactitude** : chaque version donne le résultat de TypeScript sur W1 à W4, les deux instances, les deux moteurs ; P3 est le même texte sous chaque version ; 1 010 enregistrements écrits par le `toJson` de j1w et relus par son `fromJson` donnent la somme calculée. P4 : j1w refuse les cinq textes avec le chemin et les mots de j1 géré, sauf pour le texte qui n’est pas du JSON (`the text: not JSON, unexpected end` contre les mots de V8). j0 en refuse deux, et en lit trois comme des valeurs fausses : un `retries` absent et `"three"` comme 0, `3000000000` comme -1294967296 (constat F326, les deux modes, tout nombre qui passe dans un entier).

**Vitesse**, j1w contre j0, médiane [95 %] de chaque passe ; la borne est 1,02 élargie par la marge de l’A/A :

| Charge                                          | Node                                                                  | borne | Chromium                                                              | borne | Verdict    |
| ----------------------------------------------- | --------------------------------------------------------------------- | ----- | --------------------------------------------------------------------- | ----- | ---------- |
| W1, 100 000 enregistrements lus, un champ sommé | 0,921 [0,915 ; 0,942] ; 0,911 [0,897 ; 0,919] ; 0,949 [0,927 ; 0,974] | 1,064 | 0,646 [0,636 ; 0,665] ; 0,670 [0,659 ; 0,696] ; 0,687 [0,652 ; 0,722] | 1,094 | passe      |
| W2, 100 000 enregistrements écrits              | 0,597 [0,587 ; 0,608] ; 0,604 [0,583 ; 0,625] ; 0,588 [0,576 ; 0,616] | 1,055 | 0,299 [0,285 ; 0,319] ; 0,287 [0,272 ; 0,301] ; 0,293 [0,283 ; 0,308] | 1,185 | passe      |
| W3, les réglages de P1 lus 100 000 fois         | 1,260 [1,252 ; 1,269] ; 1,263 [1,250 ; 1,269] ; 1,262 [1,252 ; 1,267] | 1,030 | 1,203 [1,194 ; 1,211] ; 1,194 [1,188 ; 1,202] ; 1,207 [1,200 ; 1,214] | 1,045 | **échoue** |
| W4, le réseau d’A4 lu, puis trois itinéraires   | 0,991 [0,972 ; 1,000] ; 0,977 [0,966 ; 0,987] ; 0,975 [0,966 ; 0,988] | 1,044 | 0,868 [0,838 ; 0,891] ; 0,859 [0,841 ; 0,882] ; 0,874 [0,839 ; 0,888] | 1,066 | passe      |

j1 géré est plus rapide encore sur chaque charge (0,50 à 0,67 de j0 dans Node), et TypeScript plus rapide que tous (0,20 à 0,75).

- **W3 échoue dans les deux moteurs.** Sur un texte de 140 octets, le coût n’est pas la lecture : faire passer le texte dans le module et le résultat dehors, puis le travail fixe du lecteur généré (le curseur, la clé comparée champ par champ, chaque feuille d’abord mise à zéro), là où j0 fait passer un objet que V8 tient déjà. Le profil par retrait du 2026-12-09 mettait la comparaison des champs et la mise à zéro chacune à environ un dixième de W3. Un aperçu de neuf tours sur un autre processeur, avant la machine de cette session, avait donné 0,695 pour le même module (identique octet pour octet) : le ratio de W3 dépend du processeur, ce que cette grille, sur un seul processeur, ne peut trancher (G10).
- **Mémoire**, celle du module à la fin, qui est son pic : W1 29 760 Kio contre 22 272 (1,34), W2 39 296 contre 22 912 (1,72), W4 2 240 contre 1 856 (1,21), W3 la même. Le critère (1,10 ou une page de plus) échoue tel qu’écrit, mais il ne compte pas pareil (constat M006) : l’objet de j0 vit dans le tas de V8, qu’aucune colonne ne compte, alors que le texte de j1w et sa valeur sont dans le module. La mémoire n’est donc **pas montrée**, ni dans un sens ni dans l’autre.
- **Charge CPU** : j1w occupe un cœur, 0,99 à 1,02 du temps réel ; j0 1,20 à 1,24 sur W1 et W2, où V8 ramasse les déchets de l’objet sur d’autres fils.
- **Octets** : les modules de j1w sont plus gros de 41 à 45 % bruts (P1 26 118 contre 19 153 ; P2 24 808 contre 17 096 ; A4 36 090 contre 27 257), le lecteur et l’écrivain de chaque type ; compressés, de 34 à 48 %.
- **Le compilateur** : `node scripts/check-regression.mjs 4df1c18 PERAS_PROTO_JSON_OWNED=j1w`, chaque module des bancs et des exemples identique (351 comparés, aucun plus gros, aucun plus petit), le temps de compilation 0,987 (0,873 à 1,108), le compilateur plus gros de 134 208 octets.
- **Facilité**, lignes de code (lignes vides et commentaires exclus), le JavaScript compté avec j0 :

| Programme                      | j0, Peras + JavaScript | j1w, Peras seul |
| ------------------------------ | ---------------------: | --------------: |
| P1, réglages                   |                 20 + 1 |              25 |
| P2, enregistrements sommés     |                 19 + 1 |              23 |
| P3, un résumé                  |                 15 + 1 |              15 |
| W2, enregistrements écrits     |                 13 + 1 |              13 |
| A4, le chercheur d’itinéraires |                152 + 1 |             159 |

j1w ne demande aucun JavaScript mais plus de Peras là où un texte est lu : le `match` de `Ok` et `Err` dont j0 n’a pas l’usage, puisque j0 ne vérifie rien (F326). Une erreur rencontrée en écrivant, le constat F325 (`e.copy()` là où l’erreur sort d’un temporaire). Le critère, au plus les lignes de j0, échoue tel qu’écrit sur P1, P2 et A4 ; ce que ces lignes achètent, c’est P4.

- **Grille** : G1 à G8 tenues (protocole et écarts enregistrés avant les passes, script et tours bruts committés, constructions et machine nommées, A/A en trois passes, intervalles à 95 %, ordre en miroir et échauffement dit, résultats vérifiés) ; G9 et G10 non, donc aucune affirmation publique.

**Verdict de la grille** : j1w n’est pas une amélioration sur chaque axe, donc il n’est pas adopté tel quel : il est plus rapide que ce qu’a un utilisateur sur W1, W2 et W4 dans les deux moteurs, et c’est la seule option possédée qui refuse les textes de P4, mais il est 1,20 à 1,26 fois plus lent sur W3, beaucoup de petits textes, ses modules sont plus gros de 41 à 45 %, et sa mémoire n’est pas montrée. Selon la règle du projet, l’option est retirée du compilateur à moins que le propriétaire ne choisisse un autre tour, visant le coût fixe de W3 par texte, ses chiffres gardés ici. La décision attend le propriétaire.

### La parole du propriétaire (2026-12-09)

Le propriétaire, à qui l’on demandait si j1w part ou a droit à un second tour : « on garde ». j1w reste dans le compilateur derrière `PERAS_PROTO_JSON_OWNED=j1w`, un prototype, pas le comportement par défaut : un programme qui ne pose pas l’option est compilé comme avant, chaque module identique. Ses 134 208 octets sont un constat ouvert, F328. Un second tour visant W3 est l’idée I027, en attente du feu vert du propriétaire.

### Le second tour, enregistré (2026-12-09, sur la parole du propriétaire, avant aucune de ses mesures)

Le propriétaire, 2026-12-09 : « Lance le second tour sur W3 ». Idée I027. Ce qui échoue est W3, beaucoup de petits textes : 1,26 de j0 dans Node, 1,20 dans Chromium, là où le lecteur de Rust, faisant passer le même texte, était à 0,72 sur cette machine (l’aperçu de bench-json-owned du 2026-12-09). L’écart est le travail fixe du lecteur généré par texte, pas le passage.

- **D’abord un profil par retrait** (constat M013), sur W3 seul, dans un processus : j1w tel quel contre j1w avec une étape retirée à la fois, le résultat alors faux et seulement mesuré, chaque retrait une variante du compilateur derrière une variable de sonde retirée à la fin du tour. Les étapes, lues dans le code : les clés comparées au nom de chaque champ à tour de rôle, un appel chacune (`JsonKeyIs`) ; le tampon vide fait pour chaque feuille texte ou tableau avant sa lecture, puis libéré (`zero_value`) ; l’état d’échec demandé par un appel à chaque tour de boucle (`JsonFailed`) ; le curseur fait et libéré pour chaque texte (`JsonOpen`) ; les chaînes décodées (`JsonStr`). Le profil est un diagnostic : il choisit ce qui est construit et ne décide rien.
- **Puis les leviers** que le profil montre dignes d’être pesés, chacun construit comme le compilateur le ferait, juste, et mesuré seul et ensemble (constat M043) : chacun contre j1w tel quel, sur W3, par les tours de `scripts/bench-json-grid.mjs` (24 en miroir, trois passes, son A/A), dans Node puis dans Chromium.
- **La version gardée** refait ensuite toute la grille, W1 à W4, P3, P4 et l’aller-retour, dans Node et Chromium, avec `check-regression` ; les critères sont ceux enregistrés, inchangés : W3 au plus 1,02 de j0 élargi par la marge, et aucune charge qui passait ne doit échouer.
- **Ce que ce tour ne peut montrer, dit maintenant** : un seul processeur encore (G10), l’aperçu antérieur sur un autre ayant donné 0,695 pour le même module ; la mémoire reste non montrée, le protocole ne comptant nulle part l’objet de j0.

### Le second tour, mesuré (2026-12-09)

**Le profil par retrait**, W3 dans Node, un diagnostic : j1w à 1,29 de j0 ; la partie fixe sans rien lire 0,36, le passage du texte seul 0,25, un saut de ses 140 octets 0,41, la lecture 0,52. Node 22 n’inline pas les appels entre fonctions WebAssembly : avec l’inlining de V8 activé par une option, le même module donnait 1,075. Le coût était dans les appels que le scanner fait pour chaque octet (l’octet, l’état, le chiffre, les blancs), pas dans le plan du lecteur. Trois leviers en ont été construits, chacun juste (le test du tas exécute le programme JSON sous chaque ensemble, et a échoué sous une mutation de chacun) :

- **L1**, `json_field` : une clé et son `:`, et le champ qu’elle nomme, trouvé en un appel parmi les noms des champs à partir de celui qui suit le dernier lu, au lieu d’un appel de `JsonKeyIs` par champ.
- **L2**, le scanner inliné à la main dans le runtime : l’octet, l’état et le chiffre lus sur place, et les blancs sautés par un appel seulement quand l’octet suivant en est un.
- **L3**, `json_next` : après un membre ou un élément, la virgule ou la fermeture en un appel.

L1 et L3 ont été construits derrière `PERAS_PROTO_JSON_LEVERS` ; aucun n’apporte un type à lui (le test de F327). L2 ne change que le runtime.

**Les leviers mesurés** à `0e62e22`, W3 seul, trois passes de 24 tours en miroir, dans Node puis dans Chromium, contre `j1w before` (le compilateur à `e9be25a`, avant L2) et j0, [RESULTS-levers.md](../../../bench/json/grid/RESULTS-levers.md) et [RESULTS-levers-chromium.md](../../../bench/json/grid/RESULTS-levers-chromium.md). La médiane des trois passes :

| Version         | Node, / j0 | / avant | Chromium, / j0 | / avant | Module de P1 |
| --------------- | ---------: | ------: | -------------: | ------: | -----------: |
| j0 refait (A/A) |      1,024 |         |          0,983 |         |       19 153 |
| j1w avant L2    |       1,31 |   1,000 |           1,27 |   1,000 |       26 118 |
| j1w avec L2     |      1,024 |   0,780 |          1,195 |   0,944 |       26 736 |
| L2 et L1        |      1,035 |   0,788 |          1,185 |   0,934 |       27 103 |
| L2 et L3        |      1,008 |   0,768 |          1,174 |   0,928 |       26 864 |
| L2, L1 et L3    |      1,004 |   0,765 |          1,182 |   0,937 |       27 231 |

La marge de l’A/A est de 0,030 dans les deux moteurs. **L2 est le levier** : 22 % de moins pour j1w dans Node, 6 % dans Chromium. L1 ne gagne rien et coûte 367 octets ; L3 gagne 1 à 2 %, sous la marge, pour 128 octets. **Aucun des deux n’est choisi** : tous deux ont quitté le compilateur et le runtime à `b21de6d`, leur code dans git à `0e62e22`, et le module de W3 est le même octet pour octet qu’avec L2 seul. Une sonde qui reconnaissait chaque clé par sa position donnait 0,90 de j1w dans Node et 0,94 dans Chromium : le plancher que visait L1 existe, et `json_field`, une recherche parmi les noms dans le runtime, ne l’atteint pas.

**Chromium, profilé par retrait** à `0e62e22`, un diagnostic : le passage du texte seul, à l’aller et au retour, y fait 0,51 de j1w contre 0,25 dans Node, environ 1 µs par appel contre 0,26 µs ; la partie fixe sans rien lire 0,58 contre 0,38 ; la mise à zéro de chaque feuille environ 5 %, les clés environ 6 %. Ce qui garde W3 au-dessus de j0 dans Chromium est le passage de la chaîne, qui n’est pas propre au JSON : c’est ce que le s4 de la décision 0066 lit sur place (idée I024). Avec chaque petit coût du lecteur retiré, W3 y resterait vers 1,06, une estimation tirée du profil, pas une mesure. La page n’était pas isolée, son horloge arrondie à 0,1 ms, environ 2 % d’une mesure.

**La grille de nouveau** à `b21de6d`, j1w avec L2 seul, W1 à W4, trois passes de 24 tours en miroir, dans Node puis dans Chromium, [RESULTS-l2.md](../../../bench/json/grid/RESULTS-l2.md) et [RESULTS-l2-chromium.md](../../../bench/json/grid/RESULTS-l2-chromium.md) :

| Charge | Node                                                               | borne | Chromium                                                           | borne | Verdict                                   |
| ------ | ------------------------------------------------------------------ | ----- | ------------------------------------------------------------------ | ----- | ----------------------------------------- |
| W1     | 0,698 [0,618, 0,727] ; 0,731 [0,719, 0,739] ; 0,730 [0,721, 0,742] | 1,048 | 0,658 [0,640, 0,666] ; 0,645 [0,639, 0,651] ; 0,657 [0,651, 0,666] | 1,049 | passe                                     |
| W2     | 0,602 [0,589, 0,611] ; 0,602 [0,583, 0,621] ; 0,615 [0,599, 0,620] | 1,043 | 0,312 [0,307, 0,318] ; 0,314 [0,300, 0,325] ; 0,314 [0,309, 0,336] | 1,173 | passe                                     |
| W3     | 0,948 [0,945, 0,955] ; 0,950 [0,938, 0,955] ; 0,945 [0,938, 0,949] | 1,031 | 1,110 [1,104, 1,116] ; 1,118 [1,111, 1,121] ; 1,118 [1,114, 1,124] | 1,033 | passe dans Node, **échoue dans Chromium** |
| W4     | 0,916 [0,901, 0,922] ; 0,909 [0,886, 0,930] ; 0,907 [0,903, 0,912] | 1,055 | 0,827 [0,815, 0,847] ; 0,831 [0,820, 0,841] ; 0,844 [0,826, 0,852] | 1,047 | passe                                     |

- Chaque résultat est le même qu’avant : W1 à W4 donnent le résultat de TypeScript, P3 le même texte, P4 les mêmes refus, l’aller-retour sa somme.
- W1 passe de 0,91 à 0,95 à 0,70 à 0,73 dans Node ; W4 de 0,98 à 0,91 ; W3 de 1,26 à 0,95. Dans Chromium, W3 de 1,20 à 1,11. Aucune charge qui passait n’échoue.
- W3 dans Node fait ici 0,95 et 1,024 dans les tours des leviers, le même module : huit versions chargées là contre cinq ici, le biais du constat M061 ; chaque verdict se lit dans sa propre passe.
- **Octets** : les modules de j1w grossissent de l’inlining de L2, P2 24 808 → 25 450 (+642), P1 26 118 → 26 736 (+618), A4 36 090 → 36 677 (+587), W2 le même (il ne fait qu’écrire) ; compressés, +41 à +44.
- **Le compilateur** : `node scripts/check-regression.mjs 4df1c18 PERAS_PROTO_JSON_OWNED=j1w`, 351 modules comparés, aucun plus gros, aucun plus petit, les dix constructions de j1w nouvelles ; le temps de compilation 0,988 (0,960 à 1,059) ; le compilateur 5 298 776 octets, 2 560 de plus qu’à `a781298`, le runtime de L2 (constat F328).
- La mémoire, la charge CPU et la facilité sont inchangées depuis la première grille ; la mémoire reste non montrée.

**Verdict du second tour** : L2 entre dans j1w, toujours derrière son option ; L1 et L3 non. W3 passe dans Node et échoue dans Chromium, où l’écart est le passage du texte, un coût de chaque module owned qui prend une chaîne, pas du lecteur. Les critères ne sont pas tous remplis, donc j1w n’est toujours pas le comportement par défaut. Ce qui comblerait l’écart dans Chromium est l’idée I024 (le s4 de la décision 0066), qui attendait une application réelle : W3 en est une désormais. La suite revient au propriétaire : I024, un autre processeur (G10), ou j1w laissé tel quel.

### Écart : le plancher de I024 sur W3, enregistré (2026-12-09, sur la parole du propriétaire, avant qu’il soit écrit ou mesuré)

Le propriétaire, 2026-12-09 : « Lance le plancher de I024 sur W3 ». Ce qui garde W3 au-dessus de j0 dans Chromium est le passage du texte (le profil du second tour). L’idée I024 lirait une chaîne au moyen de `wasm:js-string` jusqu’à _B_ = 64 unités et copierait une chaîne plus longue comme le fait s3b (décision 0066) ; le texte de W3 fait 140 unités, au-delà de _B_, donc sous I024 tel qu’il est écrit il serait encore copié. Le plancher qui porte sur W3 est donc le h2c de la décision 0066, que cette décision n’a mesuré que sur des chaînes courtes : la copie faite par le module, non par la colle.

- **Le plancher, `bench/json/owned/h2c-floor.wat`**, écrit à la main par-dessus la construction de P1 par j1w, qu’il importe (sa mémoire, son `describe` compilé, les `buf_new`, `buf_reserve` et `buf_release` du runtime) à côté des fonctions natives. `describe(text)` prend la chaîne JavaScript ; le module lit chaque unité par `charCodeAt` dans une zone de la mémoire de j1w gardée d’un appel à l’autre (la zone de s3b), exécute le `describe` de j1w dessus sans changement, puis fabrique lui-même la chaîne rendue, par `fromCharCodeArray` à partir d’un tableau d’unités gardé d’un appel à l’autre. Une unité au-delà de 0x7F, dans le texte ou le résultat, renvoie l’appel à la colle de j1w : le plancher est celui de l’ASCII, comme l’est le texte de W3. Son moindre coût : aucune colle autour de l’appel, aucune vérification qu’un compilateur ajouterait.
- **Sa moitié, `h2c-floor in`** : la même copie dans le module, le résultat relu par la colle de j1w (`TextDecoder`), afin de distinguer les deux passages.
- **Non construit, dit maintenant** : un lecteur de la chaîne JavaScript sur place, le scanner de j1w réécrit sur `externref` (vingt fonctions du runtime) ; sous I024 le texte de W3 est au-delà de _B_, et la décision 0066 a mesuré un parcours par `charCodeAt` au-delà de 64 unités à 1,33 à 5,28 fois la copie de s3b sur `joined`. Son moindre coût ne peut s’écrire sans cette réécriture : il n’est pas classé (constat M001).
- **Mesuré** : W3 seul, par `scripts/bench-json-grid.mjs --floor --only W3` (j0, j0 refait, j1w, les deux planchers, le j1 managé et TypeScript), trois passes de 24 tours en miroir, son A/A, dans Chromium, puis dans Node 24, qui a les fonctions natives (Node 22, celui de la grille, ne les a que derrière une option : ce qu’il fait est dit avec la passe). Les planchers donnent le résultat de TypeScript sur W3, les deux instances, ou la passe s’arrête.
- **Ce qu’il décide** : si `h2c-floor` amène W3 à au plus 1,02 de j0, élargi par la marge, dans Chromium, le socle de I024 a une application réelle qu’il ferait passer, et le commander revient au propriétaire ; sinon, ce qui reste est dit par le plancher, et W3 dans Chromium reste tel que l’a laissé le second tour. Octets : ceux du plancher et ceux de j1w, comptés tous deux. Il ne décide rien de l’entrée de j1w : les critères de j1w sont inchangés.

### Le plancher de I024 sur W3, mesuré (2026-12-09, à `45f6ad7`)

`node scripts/bench-json-grid.mjs --floor --only W3 --browser chromium`, puis la même chose sous Node 24 (v24.22.3), trois passes de 24 tours en miroir chacune, Intel Xeon à 2,30 GHz ; [RESULTS-floor-chromium.md](../../../bench/json/grid/RESULTS-floor-chromium.md) et [RESULTS-floor-node24.md](../../../bench/json/grid/RESULTS-floor-node24.md), les tours bruts à côté. Chaque version donne le résultat de TypeScript sur W3, les deux instances, et les planchers refusent les textes de P4 avec les mots de j1w ; sur le texte de W3 le plancher ne retombe jamais sur la colle de j1w (compté une fois à la main, 0 sur 1 000 appels ; un titre accentué la prend, une fois). Par rapport à j0, la médiane [95 %] de chaque passe :

| Version                                                        | Chromium                                                           | Node 24                                                            | Octets (gzip)   |
| -------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | --------------- |
| j0 refait (A/A)                                                | 0,988 [0,981, 0,994] ; 0,995 [0,987, 0,998] ; 0,990 [0,984, 0,996] | 0,989 [0,982, 0,995] ; 0,990 [0,985, 0,995] ; 0,990 [0,984, 0,996] | 19 153 (7 553)  |
| j1w                                                            | 1,197 [1,188, 1,206] ; 1,206 [1,198, 1,220] ; 1,196 [1,185, 1,206] | 0,702 [0,697, 0,708] ; 0,706 [0,703, 0,709] ; 0,704 [0,698, 0,709] | 26 736 (10 477) |
| `h2c-floor`, copie et résultat dans le module                  | 0,745 [0,742, 0,750] ; 0,749 [0,745, 0,753] ; 0,745 [0,739, 0,749] | 0,554 [0,551, 0,557] ; 0,556 [0,554, 0,562] ; 0,553 [0,550, 0,556] | 28 277 (11 413) |
| `h2c-floor in`, copie dans le module, résultat lu par la colle | 1,392 [1,382, 1,400] ; 1,399 [1,390, 1,405] ; 1,388 [1,375, 1,392] | 0,700 [0,698, 0,702] ; 0,701 [0,697, 0,704] ; 0,694 [0,690, 0,700] | 28 305 (11 428) |
| j1 managé                                                      | 0,618 [0,612, 0,623] ; 0,619 [0,613, 0,623] ; 0,611 [0,605, 0,617] | 0,769 [0,763, 0,773] ; 0,767 [0,760, 0,772] ; 0,764 [0,758, 0,768] | 9 186 (2 356)   |

Les marges de l’A/A sont de 0,019 dans Chromium et 0,018 dans Node 24 ; la borne est 1,039 et 1,038.

- **Le plancher passe dans Chromium**, 0,745 de j0 là où j1w est à 1,20, et dans Node 24, 0,554 là où j1w est à 0,70 : comme enregistré, le socle de I024 a une application réelle qu’il ferait passer, et le commander revient au propriétaire.
- **Mais sa moitié dit où est le gain.** Avec la copie faite par le module et le résultat lu par la colle, W3 est à 1,39 dans Chromium, plus lent que j1w : lire le texte par `charCodeAt` y coûte plus que l’`encodeInto` de la colle, environ 0,19 de j0. Tout le gain, 0,65 de j0 dans Chromium et 0,15 dans Node 24, est la chaîne rendue, faite par `fromCharCodeArray` au lieu de `TextDecoder` : un résultat de 26 caractères. La décision 0065 n’a lu le chemin du retour que dans Node 24, où `TextDecoder` était le plus rapide de 16 à 128 octets, et l’a gardé ; Chromium n’a jamais été lu pour lui.
- **Node 24 n’est pas Node 22** : j1w y est à 0,70 de j0, contre 0,95 dans la grille de Node 22, le même module. W3 passe déjà dans les deux Node ; ce qui échoue est Chromium.
- **Ce que cela ouvre, avant tout socle** : le chemin du retour seul, un résultat ASCII court fait sans `TextDecoder` dans Chromium, est un changement de la colle, pas de l’IR. C’est l’idée I028, son plancher d’abord ; le socle de I024 reste à commander par le propriétaire, son plancher montrant ici que l’aller, lu par les fonctions natives, n’est pas là où se trouve le gain de W3.
- **Octets** : le plancher ajoute 835 octets de WebAssembly et 706 de colle au P1 de j1w (1 541 en tout, 936 compressés).

### Atterrie (2026-12-21, sur la parole du propriétaire)

Le propriétaire a choisi de faire atterrir j1w avec W3 en constat ouvert, contre le critère que W3 ne tient pas (« Atterris j1w avec W3 en constat ouvert »), comme la règle de F231 le permet : un coût accepté est un constat ouvert.

- **Ce qui atterrit** : `T.fromJson(text)` et `x.toJson()` dans un module possédé, le lecteur et l’écrivain par type de j1w, par défaut ; `PERAS_PROTO_JSON_OWNED` n’est plus lue. `u64` et les énumérations à données y restent E0900.
- **Ce qu’elle gagne**, d’après la grille à `a781298` (j1w contre j0, médiane de trois séries) : W1 0,91 à 0,95 dans Node, 0,65 à 0,69 dans Chromium ; W2 0,59 à 0,60 et 0,29 à 0,30 ; W4 passe.
- **Ce qu’elle coûte, redit** : W3 à 0,95 de j0 dans Node 24 et 1,11 dans Chromium après le second tour (L2), 1,20 à 1,26 dans le Node 22 de la grille : constat F364, sa sortie le socle de l’idée I024 ; un module qui utilise le JSON est 41 à 45 % plus gros brut, son lecteur et son écrivain par type ; le compilateur porte les 75 240 octets de j1w (constat F328).
- **Non-régression** : `node scripts/check-regression.mjs 3a9be34` : 450 modules comparés, tous identiques ; les dix qui se construisent maintenant seulement sont les cinq programmes de j1w sur les deux allocateurs, refusés avant ; le temps de compilation 1,015 (0,825 à 1,128) ; le compilateur plus petit de 1 880 octets (5 317 320 → 5 315 440), l’interrupteur parti.
- **Tests** : les cas de `json_in_an_owned_module_gives_what_the_managed_module_gives` tournent maintenant sans l’interrupteur, dans l’interpréteur et en WebAssembly, rien laissé sur le tas ; les scripts de mesure (`bench-json-grid.mjs`, `bench-json-owned.mjs`) construisent j1w avec le compilateur tel qu’il est.
