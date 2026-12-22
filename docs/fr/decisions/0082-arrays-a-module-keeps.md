# 0082 : Les tableaux qu’un module garde

_Version anglaise : [../../en/decisions/0082-arrays-a-module-keeps.md](../../en/decisions/0082-arrays-a-module-keeps.md)._

_Statut : **c2 atterrie le 2026-12-22**, sur la parole du propriétaire (« Atterrir c2 »), après avoir tenu K1, K3 et K4, le budget de K2 (11 016 octets sur 8 192) et K5 tel qu’écrit (42 lignes contre 37) manqués et dits ; c1 et c3 non construites. Protocole enregistré le 2026-12-22, avant tout prototype ou mesure, comme le veut la règle du projet ; le budget du compilateur estimé le même jour par un squelette de c2, construit et mis de côté (+2 248 octets). C’est le canal typé entre les deux modes dont a besoin la mémoire en flux de l’idée I063, choisi d’abord par le propriétaire le 2026-12-22 (« Canal typé dans 0082 »), le squelette à construire laissé à celui qui a le plus de sens (« Le squelette qui aura le plus de sens ») ; il répond au constat F369. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

Ce que fait Peras aujourd’hui, lu avant d’écrire ceci (constats M019, M064) :

- **Un module géré ne peut pas confier un tableau à un module possédé sans copie** (constat F369). Il passe un tableau JavaScript ; le chargeur d’une fonction possédée ordinaire le copie dans la mémoire du module et en retour à chaque appel, et le chargeur d’une fonction `@frame` ([décision 0081](0081-the-frame-rule.md)) le refuse, si bien qu’une fonction `@frame` qui prend un tableau ne peut pas du tout être appelée depuis un module géré : elle se construit, et lève une erreur à chaque appel.
- **Un module possédé ne peut pas garder un tableau entre deux appels** : une variable de module peut tenir des nombres et des booléens (décision 0023), et `let pool: Array<f32> = [];` en tête d’un fichier `.peras` est refusé par E0900, « des variables de module qui tiennent une chaîne, un tableau, une table ou un ensemble », bien que le vérificateur l’accepte (`lower.rs`, `module_variable`). Seul JavaScript peut garder un tableau d’un module possédé, comme `PerasArray` créé par `__perasHeap.array`, c’est ainsi que le jeu garde les tableaux de ses noyaux.
- **Ce dont a besoin la mémoire en flux d’I063** : une politique dans un module géré qui dit à un magasin d’un module possédé quels morceaux dessiner dans quel emplacement, à chaque image, les emplacements créés une fois ; avec le langage d’aujourd’hui, la politique ne peut pas tenir les emplacements, et le magasin ne peut pas les garder.
- **Un utilisateur sans cette décision** écrit les emplacements du magasin comme un `PerasArray` créé en JavaScript et passé à chaque appel, ou laisse le module géré passer son propre tableau et payer la copie (la référence du constat M053).

## Les options

- **c0, aujourd’hui** : le module géré crée les emplacements comme son propre `Array<f32>` et les passe à une fonction possédée qui n’est pas `@frame` à chaque appel ; le chargeur les copie à l’aller et au retour.
- **c2, le module possédé le garde** : une variable de module d’un module possédé peut tenir un tableau de nombres, créé quand le module est instancié, par la fonction de démarrage de WebAssembly, avant tout appel ; ses fonctions le lisent, l’écrivent, l’agrandissent et le prêtent comme un tableau local, et une fonction `@frame` peut s’en servir sans allouer. Un module géré ne passe alors que des nombres. Le tableau d’une variable de module n’est jamais déplacé hors d’elle ni remplacé : `return pool` et `pool = other` sont refusés, avec ce qu’il faut écrire (`copy()`, `clear` et `push`).
- **Le cas de F369** sous c2 : l’appel, depuis un module géré, d’une fonction `@frame` possédée qui prend un tableau est refusé à la construction, la correction de garder le tableau dans le module possédé, au lieu d’échouer à chaque appel.

**Non construites** :

- **c1, le module géré garde un tableau de la mémoire du module possédé**, la voie que le propriétaire avait choisie d’abord : chaque façon de la construire enfreint une règle du projet. Soit chaque module possédé dont une fonction exportée rend un tableau gagne dans son chargeur un second chemin, qui ne copie pas, et les modules qui ne s’en servent pas grandissent (la règle du propriétaire du 2026-11-17 ; check-regression échoue), soit la construction d’un module possédé doit savoir quels modules gérés l’importent et comment, ce que n’a pas une construction de chaque fichier seul, comme la fait le plugin Vite.
- **c3, le tableau créé au premier appel**, un test à l’entrée de chaque fonction exportée : construit en premier par le squelette, et refusé par `@frame` lui-même (E0252 sur le `draw` du magasin, dont l’entrée peut créer le tableau). La fonction de démarrage le crée avant tout appel, si bien qu’aucune fonction du module ne le crée.

## L’estimation, avant tout prototype (constats M069, M078)

Un squelette de c2 a été construit le 2026-12-22 à `3fb17b3` et mis de côté (un `git diff` de 153 lignes) : un tableau de nombres dans une variable de module, créé par une fonction de démarrage qu’ajoute la lowering, la section de démarrage du module, et les deux règles du vérificateur. Le magasin des programmes ci-dessous se construit avec lui, son `draw` prouvé `@frame`, et un module géré l’appelle avec des nombres. **Il ajoute 2 248 octets** à `perasc` (5 368 184 → 5 370 432).

**Budget, enregistré maintenant** : **c2, 8 Kio** au-dessus de `3fb17b3` : le squelette, les tableaux de structures (un tampon par champ), une valeur initiale autre que `[]`, les refus avec leurs messages dans les deux langues et leurs pages, le refus de F369 à la construction. Au-delà de son budget, le prototype s’arrête et est mesuré pièce par pièce (constat M013).

## Les programmes

- **P1, la sonde** : des variables de module qui tiennent `Array<f32>`, `Array<i32>`, `Array<u8>` et un tableau d’une structure, créées par `[]` et par un littéral ; lues par indice, écrites, agrandies par `push`, réduites par `pop`, parcourues par `for … of`, leur `length`, prêtées `inout` à une fonction du module ; une fonction `@frame` qui en écrit une ; et les refus, `return pool`, `pool = other`, l’appel de F369.
- **P2, le magasin** : 200 emplacements d’un carré de la ville du jeu chacun (160 bâtiments de 9 flottants, 1 440 flottants par emplacement), dessinés par le noyau `city` du jeu ; une politique gérée l’appelle six fois par image, 7 200 images, les carrés d’un vol scripté, les plus proches d’abord, comme le jeu les dessine. c0 avec les emplacements dans le module géré, copiés à chaque appel ; c2 avec les emplacements gardés par le magasin.

## Ce qui est mesuré, enregistré maintenant

- **Justesse** : les cas de P1 donnent les valeurs écrites à côté d’eux, dans un test, en WebAssembly et par l’interpréteur de l’IR ; chaque refus donne son code ; P2 dessine les mêmes octets sous c0 et c2.
- **Aucun coût** : chaque module des bancs et des exemples construit par `check-regression` contre `3fb17b3`, identique ; le temps du compilateur, ratio médian ; sa taille.
- **Vitesse et processeur** : le temps par image de P2, c2 contre c0, dans un même processus, l’ordre alterné, cinq tours, l’A/A de c0 contre lui-même.
- **Mémoire** : la mémoire du module de P2 toutes les 600 images, et le tas JavaScript au début et à la fin, sous chaque option.
- **Facilité** : le magasin et sa politique écrits sous chaque option : lignes, notions, erreurs rencontrées.

## Les critères, enregistrés maintenant

- **K1, justesse** : chaque cas de P1 tel qu’écrit ; chaque refus avec son code à la ligne qui le donne ; les octets de P2 les mêmes sous les deux.
- **K2, aucun coût** : chaque module identique ; le compilateur pas plus lent (médiane au plus 1,05) ; dans le budget de c2.
- **K3, vitesse** : la médiane par image de P2 sous c2 au plus 0,5 de celle de c0, hors de la marge de l’A/A.
- **K4, une mémoire plate** : sous c2, la mémoire du module de P2 la même à chaque relevé après le premier.
- **K5, facilité** : le magasin et la politique de c2 pas plus longs que ceux de c0, et sans notion que ceux de c0 n’ont pas.
- **Choix** : c2 s’il tient K1 à K5 ; sinon rien n’atterrit, et F369 est fermé par son seul refus à la construction, mesuré comme un changement à part.

## Ce que ceci ne peut pas montrer, dit maintenant

- Des tableaux de nombres et de structures de nombres seulement : une variable de module qui tient une chaîne, une table ou un ensemble reste refusée (E0900) ; dit dans le registre de la décision, non mesuré.
- P2 est un magasin et une politique ; la décision 0083 mesure les politiques (I063) sur ce qui atterrit ici.
- Les temps de P2 sont ceux de Node ; ils sont refaits dans Chromium pour la ligne G10 de la décision 0054.

## Registre

### Le prototype (2026-12-22)

- **c2, construit** à `c1490ae` : une variable de module d’un module possédé tient un tableau de nombres, ou de structures de nombres, un tampon par champ (`let pool: Array<f32> = [];`, `let is: Array<i32> = [1, 2, 3];`, `let ps: Array<P> = [];`), créé par une fonction de démarrage qu’ajoute la lowering et que WebAssembly lance quand il instancie le module, avant tout appel. Ses fonctions le lisent, l’écrivent, l’agrandissent et le prêtent `inout`, et une fonction `@frame` s’en sert sans allouer (E0252 ne voit pas la fonction de démarrage). Le déplacer hors de la variable reste refusé (E0209) ; le remplacer, `pool = [1.0]`, est refusé (E0900, « un nouveau tableau donné à une variable de module, qui garde le sien »), comme le protocole l’enregistrait : construit d’abord en gardant son tampon, il coûtait 4 638 octets. Un module géré qui importe une fonction `@frame` prenant un tableau est refusé à l’import (E0243, F369). L’interpréteur lance d’abord la fonction de démarrage et ne compte pas les tableaux gardés comme laissés sur le tas.
- **Trouvé en construisant** (constat F370) : l’éditeur de liens gardait la fonction de démarrage du runtime et perdait celle du module ; lié, le tableau initial d’une variable de module lisait n’importe quoi. Corrigé, son test échouant avec l’ancienne règle.
- **La taille** : **11 016 octets**, au-delà du budget de 8 192 (de 2 824, 34 %). Mesurée pièce par pièce (`nm`, F369) : 3,1 Ko pour créer les tableaux, 1,5 Ko la fonction de démarrage, 0,8 Ko le démarrage de l’interpréteur, 0,5 Ko le prêt `inout`, 0,4 Ko chacun le vérificateur, la section de démarrage et l’éditeur de liens, environ 1,8 Ko le refus de F369 avec ses messages.

### Les mesures (2026-12-22)

- **P1** (`crates/perasc-driver/tests/module_arrays.rs`) : chaque cas tel qu’écrit, à côté de son runtime et lié avec lui, dans wasmi, et par l’interpréteur ; trois appels `@frame` laissent les blocs vivants tels qu’ils étaient ; les refus donnent E0209, E0900, E0900 pour une chaîne, E0243.
- **Aucun coût** (`check-regression cc57891`) : 468 modules comparés, aucun plus gros, aucun plus petit, aucun changé ; le temps du compilateur 0,981 (0,833 à 1,149), médiane de 11 tours.
- **P2** (`scripts/bench-module-arrays.mjs`, `bench/module-arrays/results.json` ; Node 24.22, un Intel Xeon à 2,30 GHz, 4 cœurs ; `perasc build --allocator tlsf`, la construction de production, à `c1cee40` ; cinq tours de 7 200 images, l’ordre alterné, chaque version une instance neuve) : les mêmes 569 653 bâtiments dessinés et les mêmes octets sous les deux. Une image, **c0 de 33,0 à 35,5 ms, c2 de 0,050 à 0,051 ms** : c2 contre c0 **0,0015** (0,0014 à 0,0016) ; l’A/A de c0 contre lui-même 1,007 (0,960 à 1,052). La mémoire du magasin, **c2 65 pages à chaque relevé** (ses 200 emplacements gardés), c0 36 à chaque relevé (les emplacements copiés puis libérés à chaque appel). Le tas JavaScript sur un vol, c0 environ 3,2 Mo de plus, c2 environ 60 Ko.
- **Un écart, gardé avec son défaut** (constat M080) : le premier passage de P2, à `7784cbe`, construisait les modules avec la valeur par défaut de `perasc build`, la construction de débogage, ses entiers et sa mémoire vérifiés, là où le protocole ne nomme pas de construction et où la ligne G3 de la décision 0054 demande celle de production. Il donnait c0 de 35,8 à 37,1 ms et c2 de 0,133 à 0,137 ms, 0,0037, et le magasin de c0 à 1 513 pages, environ 95 Mo, qui étaient la quarantaine de l’allocateur de débogage, pas la copie. Ces chiffres ont été dits au propriétaire et écrits dans ce registre, le changelog et les README le 2026-12-22, et corrigés le même jour par le passage ci-dessus.
- **Facilité** : le magasin et sa politique, sans lignes vides ni commentaires, **c2 42 lignes** (magasin 23, politique 19), **c0 37** (13 et 24). c2 a une fonction qui crée ses emplacements une fois (`reserve`) et deux marques `@frame` ; c0 passe les emplacements et un tableau d’état à chaque appel. La notion de c2, une variable de module qui tient un tableau, est celle de TypeScript ; celles de c0 ne sont pas nouvelles non plus.

### Verdict (2026-12-22)

- **K1, justesse** : tenu.
- **K2, aucun coût** : chaque module identique et le compilateur pas plus lent, tenu ; **hors du budget de c2** (11 016 sur 8 192), non tenu.
- **K3, vitesse** : 0,0015 du temps de c0, bien sous 0,5 et hors de la marge de l’A/A : tenu.
- **K4, une mémoire plate** : les 65 pages de c2 à chaque relevé : tenu.
- **K5, facilité** : le magasin et la politique de c2 font 42 lignes contre 37 pour c0, donc **non tenu tel qu’écrit** ; sans ses deux marques `@frame` facultatives, 40.
- **Choix, selon la règle enregistrée** : c2 ne tient ni K2 ni K5, donc rien n’atterrit sauf le refus de F369 à la construction, mesuré comme un changement à part. Que c2 atterrisse malgré eux, son coût et ses cinq lignes contre sa vitesse et sa mémoire, est la parole du propriétaire.

### Atterrissage (2026-12-22)

- **c2 atterrit** sur la parole du propriétaire (« Atterrir c2 »), à qui le budget de K2 et K5 ont été dits tels quels. Aucune option ne reste dans le compilateur à retirer : c1 et c3 n’ont pas été construites, le test de c3 à chaque entrée était celui du squelette et l’a quitté.
- **Mis à jour** : les variables de module du guide ([bases](../guide/basics.md)), avec un bloc que compile le test de la doc ; `agents/today.md`, les README, le changelog ; F369 corrigé, F370 corrigé, l’idée I063 passée à la décision 0083. Le compilateur, 5 379 200 octets, 11 016 au-dessus de `cc57891` : le prix de la fonctionnalité, accepté avec elle, gardé comme constat ouvert F371.
