# 0080 : Des modules gérés qui s’importent entre eux

_Version anglaise : [../../en/decisions/0080-managed-modules-that-import-each-other.md](../../en/decisions/0080-managed-modules-that-import-each-other.md)._

_Statut : **m1 atterrie le 2026-12-22**, sur la parole du propriétaire (« Oui, atterris m1 »), après avoir tenu K1 à K5 ; m3 et m2 non construites (leur plancher n’économise rien). Protocole enregistré le 2026-12-21, avant tout plancher, prototype ou mesure, comme la règle du projet le demande ; le budget du compilateur estimé le même jour par une ébauche de m1, construite et mise de côté (+11 264 octets pour les seules fonctions). Elle répond à l’idée I061, venue quand le propriétaire a demandé si Apeiron avait pris du retard (« Apeiron a til pris beaucoup de retard? »), et commandée par le propriétaire le 2026-12-21 (« Oui »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

Ce que fait Peras aujourd’hui, lu avant d’écrire ceci (constats M019, M064) :

- **Un module possédé en importe d’autres** (décision 0022) : `import { f, Point } from "./geometry.peras"` ; les fichiers sont vérifiés un à un contre ce que les autres exportent, puis compilés ensemble en un seul module WebAssembly ; les méthodes d’un type viennent avec lui (décision 0059).
- **Un module géré n’importe que des modules possédés.** `import { twice } from "./lib.apeiron"` dans un fichier `.apeiron` est E0244, « pas un module possédé qui compile », puis E0200 pour chaque nom. Une application gérée tient donc en un fichier : chaque programme de `bench/` et `examples/` écrit en `.apeiron` l’est.
- **Ce en quoi un module géré se compile** (`crates/perasc-codegen-js`) : un module ES ; une fonction exportée est `export function f` ; une structure est un objet simple et ses méthodes des fonctions nommées `Type$method`, non exportées ; une énumération `{ kind, values }` ; les fonctions d’exécution qu’il utilise (`$bounds`, `$vmin`, la boîte `Rc` de la décision 0033…) écrites en tête, seulement celles qu’il utilise. Un import de `./x.peras` est gardé comme un `import` ES, de `./x.js` (le chargeur que `perasc build` écrit) ou de `./x.peras` pour Vite.
- **Deux analyses travaillent sur un module à la fois** : celle de la décision 0077, qui décide si une structure qu’une fonction change sur place est partagée ou copiée (`share.rs`), et les détenteurs d’un `Rc` de la décision 0033. Leur registre dit qu’elles doivent couvrir les importeurs le jour où les modules gérés s’importeront entre eux.
- **Le plugin Vite** compile chaque fichier `.apeiron` en un module ES avec `perasc build --imports source`, et surveille les fichiers `.peras` qu’il importe.

## Ce qu’un utilisateur a sans elle (constat M053)

Un seul fichier `.apeiron` pour toute l’application : la référence, **a0**. Un utilisateur qui veut des fichiers découpe le programme en TypeScript autour, en renonçant aux vérifications de Peras à chaque jointure ; ce n’est pas mesuré ici, seulement nommé.

## Les options

- **m1, un module ES par fichier** : chaque `.apeiron` se compile en son propre `.js`, un `import` de `./x.apeiron` devenant un `import` ES de `./x.js` (ou de `./x.apeiron` pour Vite, qui le charge par le plugin) ; les fonctions, structures et énumérations exportées passent, les méthodes d’une structure exportées avec elle en `Type$method` ; `perasc build` écrit chaque fichier importé à son chemin relatif. Chaque module garde ses propres fonctions d’exécution.
- **m3, m1 avec l’exécution partagée** : comme m1, les fonctions d’exécution écrites une fois dans un module à elles (`peras-managed.js`) que chaque fichier importe.
- **m2, un module pour le graphe** : comme les modules possédés, les fichiers compilés ensemble en un seul `.js`, les noms rendus uniques ; une seule copie des fonctions d’exécution.
- **Non construite, dit maintenant** : un module géré qui en importe un autre par un bloc `extern`, déjà possible pour tout JavaScript, sans que les types passent ni de vérification à la jointure : c’est la jointure TypeScript de a0 sous un autre nom.

Les programmes écrits pour chaque option sont les mêmes : ce qui diffère est ce que le compilateur écrit, jamais ce que dit un programme.

## L’estimation, avant tout prototype (constats M069, M078)

Une ébauche de m1 a été construite le 2026-12-21, à `20f1bc8`, et mise de côté : le driver qui résout `./x.apeiron` depuis un module géré et lit ses exports (un cycle arrête), le vérificateur qui prend les types d’une fonction gérée tels quels, le backend qui nomme `./x.js`, `perasc build` qui écrit chaque fichier importé. Deux fichiers, une fonction importée, exécutés dans Node. **Elle ajoute 11 264 octets** à `perasc` (5 315 440 → 5 326 704), pour les seules fonctions.

**Budgets, enregistrés maintenant**, chacun vérifié à chaque commit de son prototype par `scripts/check-compiler-size.mjs` et le hook de session `size.mjs` :

- **m1 : 24 Kio** au-dessus de `20f1bc8` : l’ébauche, les structures et énumérations avec leurs méthodes, et le résumé entre fichiers des analyses des décisions 0077 et 0033.
- **m3 : 4 Kio** au-dessus de m1 : les fonctions d’exécution écrites à part et importées.
- **m2 : 40 Kio** au-dessus de `20f1bc8`, si son plancher le laisse construire : les fichiers abaissés en un seul module, chaque nom rendu unique.

Un prototype au-dessus de son budget s’arrête et se mesure pièce par pièce (constat M013) avant de continuer ; son excès est dit ici.

## Les planchers d’abord (constat M041)

m3 et m2 ne diffèrent de m1 que par les fonctions d’exécution écrites une fois, après un bundler. Leur plancher est l’application de m1, construite par `vite build`, chaque fonction d’exécution écrite plus d’une fois retirée à la main du bundle, le reste intact : les octets que m3 ou m2 pourraient au mieux économiser. **Si ce plancher économise moins de 1 % du bundle compressé et moins de 300 octets sur chaque programme, ni m3 ni m2 n’est construite**, et le plancher est leur mesure. m2 n’est construite que si son plancher passe et que le prototype de m3 échoue à un critère que m2 pourrait tenir.

## Les programmes

Chacun est écrit deux fois : en un fichier (a0), comme aujourd’hui, et découpé en fichiers comme un développeur le ferait, le même code déplacé, rien de réécrit :

- **P1, les notes** (`bench/share/notes2.apeiron`, l’A1 de la décision 0077) : découpé en `note.apeiron` (la structure, `load`, `save`), `notes.apeiron` (`search`, `tagCounts`, `add`, qui change le tableau sur place) et `app.apeiron` (`run`, `mount`). **W1** : `run(n)` à la taille de la décision 0077.
- **P2, les commandes** (`bench/case-study/orders.apeiron`) : découpé en `orders.apeiron` (les structures, `summarize`, `visible`) et `view.apeiron` (`mount`). **W2** : `summarize` et `visible` sur les commandes de la décision 0011, en boucle.
- **P3, les jointures** : la sonde de la décision 0077 (`bench/share/probe.apeiron`) découpée pour que chaque cas traverse un fichier : une structure changée sur place par une fonction importée, la même valeur passée deux fois, un `Rc` tenu à travers un appel, le résultat d’une fonction importée gardé et changé. Correction seulement.

## Ce qui est mesuré, enregistré maintenant

- **Correction** : chaque programme découpé donne le résultat de a0, construit par `perasc build` et exécuté dans Node, et construit par `vite build` et exécuté dans Chromium ; P3 cas par cas, ses résultats comparés à ceux de a0.
- **Vitesse** : le programme découpé contre a0, tous deux construits pour la production, dans un seul processus, en alternance, 21 tours après 2 d’échauffement (constat M017), trois séries, dans Node 24 (les fichiers de `perasc build`, modules ES non regroupés) et dans Chromium (le bundle de `vite build`) ; l’A/A de a0 contre lui-même dans les mêmes tours (constat M042), chaque instance placée de même (constat M061).
- **Charge CPU** : comme la décision 0012 la mesure, dans les mêmes tours.
- **Mémoire** : le tas de V8 utilisé après chaque charge dans Node (`process.memoryUsage().heapUsed` après un ramassage), découpé contre a0, dans les mêmes tours.
- **Octets livrés** : le bundle de `vite build`, brut et compressé, découpé contre a0 ; les fichiers de `perasc build` additionnés.
- **Le compilateur** : sa taille à chaque commit de prototype contre son budget ; `node scripts/check-regression.mjs 20f1bc8`, son temps de compilation.
- **Facilité** : lignes et notions à apprendre pour le programme découpé, les erreurs rencontrées en découpant chaque programme, dites avec leur message.

## Les critères, enregistrés maintenant

- **K1, les mêmes résultats** : chaque programme découpé donne le résultat de a0 dans les deux façons de le construire ; chaque cas de P3 aussi. Une différence fait échouer l’option.
- **K2, pas plus lent** : le programme découpé au plus à 1,02 du temps de a0, élargi par la marge de l’A/A, sur W1 et W2, dans Node et Chromium.
- **K3, pas plus lourd** : le bundle au plus 1 % ou 300 octets plus gros que celui de a0, compressé, le plus grand des deux, sur P1 et P2 ; le tas après W1 et W2 au plus 1,10 de celui de a0 ou 64 Kio de plus (constat M037).
- **K4, le compilateur** : dans le budget de l’option ; son temps de compilation au plus 1,05 de celui de `20f1bc8` (rapport médian) ; chaque module existant identique (`check-regression`), un programme qui n’importe rien inchangé.
- **K5, facilité** : découper un programme ne demande aucune réécriture de son code, seulement des lignes `export` et `import` ; une erreur rencontrée nomme le fichier et ce qu’il faut écrire.
- **Choix** : parmi les options qui tiennent K1 à K5, le moins d’octets livrés ; puis le plus petit compilateur.

## Ce que ceci ne peut pas montrer, dit maintenant

- Les programmes sont petits (100 à 135 lignes) : le bundle d’une grande application, où les copies des fonctions d’exécution pèsent relativement moins, n’est pas mesuré.
- Un cycle d’imports est refusé par chaque option, comme dans les modules possédés ; qu’une application en ait besoin n’est pas demandé.
- Le serveur de développement de Vite, modules non regroupés chargés un à un, est vérifié pour la correction seulement, pas chronométré.

## Registre

### Le prototype (2026-12-21 et 22)

- **m1, construite** à `98b87ad`, `ac860bb` et `c4e01a1` : le driver résout `./x.apeiron` depuis un module géré et le vérifie pour ses exports, un cycle refusé ; le vérificateur laisse passer ce que seuls les modules gérés tiennent (`Promise`, `Rc`, les callbacks, les types du navigateur) et prend les méthodes des types que l’autre module déclare `export`, que ce module exporte en `Type$method` ; `perasc build` écrit chaque fichier à son chemin ; le plugin Vite surveille les fichiers `.apeiron` qu’un module importe. E0244 dit « pas un module managed qui se vérifie » pour un fichier `.apeiron` qui a des erreurs, là où il disait « pas un module owned ».
- **La jointure** (constat F365) : l’analyse de la décision 0077 couvre un module. Le module qui importe copie, à chaque appel des fonctions de l’autre, les arguments et le résultat d’un type qu’il change. Le test de P3, trois fichiers contre le même programme en un (`crates/perasc-driver/tests/fixtures/seams`), donne `4 4 4 4` sans ces copies et le `1 2 3 4 1 11 1 9 1 2` de a0 avec elles, une structure exportée (`S`) comme une qui passe sans être exportée (`T`) ; cassé exprès, il échoue.
- **Une règle essayée et reprise**, le même jour : toute structure passant entre modules gérés comptée comme changée dans chaque module qu’elle traverse. Elle mettait le compilateur à +27 904 octets, au-dessus du budget de m1, et copiait là où a0 ne copie rien (l’`Order` de P2, jamais changé, copié après `filter`, 1,08 à 1,21 de a0 sur un tour de `--check`). Son code est dans git, pas dans le compilateur.
- **Au-dessus du budget une fois, mesuré pièce par pièce** (constat M013, `scripts/compiler-symbols.mjs`) : un tri stable de `String` coûtait 5 608 octets, les méthodes importées maintenant ordonnées par leurs identifiants ; un `HashSet<FnId>` 1 400, maintenant un `Vec`.

### Les mesures (2026-12-22, à `c4e01a1`)

`node scripts/bench-imports.mjs` : trois séries de 21 tours, l’ordre alterné, deux d’échauffement ; Intel Xeon à 2,30 GHz, 4 cœurs, Node 24 et Chromium ; construits par `perasc build --allocator tlsf` (Node, modules ES tels quels) et `vite build` (Chromium). Résultats dans [bench/imports/RESULTS.md](../../../bench/imports/RESULTS.md), les tours bruts à côté. La correction du paragraphe suivant ne change que les méthodes qu’un module exporte ; P1 et P2 n’en déclarent pas, leurs modules sont les mêmes.

- **Plancher de m3 et m2** : aucune fonction d’exécution n’est écrite dans plus d’un fichier du m1 de P1 ou de P2, chaque fichier ne portant que celles qu’il utilise : 0 octet à économiser. **Aucune n’est construite**, comme enregistré.
- **K1** : chaque programme découpé donne le résultat de a0 dans Node et dans Chromium ; P3 aussi.
- **K2**, m1 contre a0, médiane [95 %] de chaque série :

| Charge                | Node                                                               | borne | Chromium                                                           | borne | Verdict |
| --------------------- | ------------------------------------------------------------------ | ----- | ------------------------------------------------------------------ | ----- | ------- |
| W1, P1, les notes     | 1,026 [1,015, 1,045] ; 1,006 [0,997, 1,033] ; 1,017 [1,012, 1,037] | 1,092 | 1,029 [1,002, 1,083] ; 1,012 [0,980, 1,052] ; 1,009 [0,992, 1,057] | 1,232 | passe   |
| W2, P2, les commandes | 1,006 [0,994, 1,012] ; 1,004 [1,000, 1,007] ; 1,007 [1,002, 1,010] | 1,036 | 1,002 [0,994, 1,010] ; 1,000 [0,990, 1,008] ; 1,004 [0,992, 1,012] | 1,039 | passe   |

- **K3** : le bundle, compressé, P1 4 613 contre 4 523 octets (+90, la borne 300), P2 1 779 contre 1 788 (−9) : passe. Le tas retenu par un résultat bouge de dizaines de kilo-octets dans les deux sens entre deux copies de a0 (l’A/A de W1 : −32 584 et +1 928 octets), ses résultats étant des chaînes : dans le bras des 64 Kio, il ne montre aucune différence, et n’en pourrait montrer une petite.
- **Charge CPU** : 1,02 contre 1,03 sur W1, 1,002 de part et d’autre sur W2.
- **K4** : `node scripts/check-regression.mjs 20f1bc8` : 464 modules comparés, tous identiques, les trois qui se construisent maintenant seulement étant les fichiers découpés de P1 et P2 ; le temps de compilation 0,973 (0,875 à 1,138) ; le compilateur plus gros de 21 760 octets (5 315 440 → 5 337 200), dans le budget de m1 de 24 Kio. Une première passe trouvait `bench/share/probe.apeiron` plus gros de 14 octets : les méthodes d’un type non déclaré `export` étaient exportées ; seules celles des types exportés le sont maintenant.
- **K5** : découper n’a demandé aucune réécriture, seulement des lignes `import` et `export` sur les structures qui passent : P1 de 119 lignes à 122 en trois fichiers (trois `import`, un `export struct`), P2 de 90 à 91 en deux (un `import`, deux `export struct`) ; aucune erreur rencontrée dans P1 et P2 ; dans P3, la seule rencontrée (une fonction sans son type de retour dans le fichier importé) nomme maintenant le fichier qui ne se vérifie pas.

### Verdict

**m1 tient K1 à K5** ; m3 et m2 ne sont pas construites, leur plancher n’économisant rien. m1 est l’option, son atterrissage au propriétaire de le dire.

### Atterrie (2026-12-22)

La parole du propriétaire : « Oui, atterris m1 ». Rien à retirer du compilateur : m3 et m2 n’ont jamais été construites, la règle essayée sur les bords jamais commitée. Pages mises à jour : le guide des modules gérés (une section, ses deux blocs compilés par le test de la doc, qui donne maintenant un `./notes.apeiron` géré à importer), E0244, l’état, la référence de la CLI, la phase 5 de la feuille de route, `agents/today.md`, le journal des changements. Les 21 760 octets du compilateur sont le prix de la fonctionnalité, acceptés avec elle : le constat F365 garde ce qu’il faut mesurer pour y revenir.
