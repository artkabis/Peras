# 0083 : La mémoire en flux par proximité

_Version anglaise : [../../en/decisions/0083-memory-streamed-by-proximity.md](../../en/decisions/0083-memory-streamed-by-proximity.md)._

_Statut : **close le 2026-12-22, p0 reste**, sur la parole du propriétaire (« Clore 0083 et passer à WebGPU ») : s1 a échoué à K3 sur J2, et rien de nouveau n’atterrit ; le magasin et p0 non faits paquet, la scène non construite. Protocole enregistré le 2026-12-22, avant tout prototype ou mesure, comme le veut la règle du projet. Il répond à l’idée I063, l’étude que le propriétaire a proposée le 2026-11-23, redéfinie sans `Pool<T>` par le propriétaire le 2026-12-22 (« La redéfinir sans Pool »), et à l’ordre de la phase 6 (« Enchaîne pour finaliser la phase 6 dans l’ordre », I062) ; le canal typé dont elle a besoin a atterri d’abord, [décision 0082](0082-arrays-a-module-keeps.md) (« Canal typé dans 0082 », « Atterrir c2 »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

Ce que font Peras et le jeu aujourd’hui, lu avant d’écrire ceci (constats M019, M064) :

- **L’étude telle que la feuille de route l’écrivait** ([feuille de route](../reference/roadmap.md), phase 6) : un module géré dit à un module possédé de quels morceaux de taille fixe l’utilisateur va avoir besoin (la vue, la vitesse du pointeur, la prochaine étape d’une tâche), le module possédé en gardant un budget fixe ; sa politique, un score, mesurée contre un simple LRU et contre ne rien charger à l’avance, sur une application réaliste, avec des sondes, montrée comme le jardin d’Apeiron l’a été (décision 0013). Elle devait reposer sur `Pool<T>`, que la [décision 0044](0044-pools.md) a mesuré et n’a pas gardé.
- **Ce sur quoi elle peut reposer maintenant** : TLSF, l’allocateur de toute construction ; la règle `@frame` ([décision 0081](0081-the-frame-rule.md)), qui prouve qu’une fonction ne crée rien ; un module possédé qui garde ses tableaux dans des variables de module, qu’un module géré pilote avec des nombres seulement ([décision 0082](0082-arrays-a-module-keeps.md)), son magasin de 200 carrés de la ville déjà mesuré là (P2, les plus proches d’abord) ; le framebuffer en paquet (`framebuffer-peras`).
- **Une application réaliste fait déjà du flux par proximité** : la ville sans fin du jeu (`examples/game/index.html`, `cityStep`). Chaque carré de 120 m est un morceau de taille fixe, au plus 160 bâtiments de 9 flottants, dessiné par le noyau `city` de `game.peras` dans un emplacement d’une réserve de 640, créée une fois. Chaque image libère les carrés plus loin que la portée plus un carré et demi, et construit les carrés manquants les plus proches d’un disque autour du joueur, les plus proches d’abord, au plus six par image. La portée va de 4 à 11 carrés selon l’appareil et la qualité choisie, un disque de 50 à 380 carrés : **le budget de 640 ne contraint jamais**, et rien ne regarde devant le joueur.
- **Un utilisateur sans l’étude** a la règle du jeu : un disque autour du joueur, les plus proches d’abord, son budget plus grand que le disque (la référence du constat M053).

## Redéfinie sans `Pool<T>`

- **Le magasin, possédé** : celui de la décision 0082 (`bench/module-arrays/store-c2.peras`), un budget de `B` emplacements d’un carré chacun, gardé dans une variable de module et créé une fois ; `draw(slot, ci, cj)`, marquée `@frame`, remplit un emplacement des bâtiments d’un carré par le noyau `city` du jeu. Rien n’est alloué après le départ, si bien que la mémoire du module est la même à chaque image (le K4 de 0082).
- **La politique, gérée** (`bench/proximity/policy-*.apeiron`, à côté du `flight.apeiron` de 0082, dont la règle est celle de p0) : informée à chaque image de la position, du cap et de la vitesse de l’observateur, elle choisit quels carrés dessiner et quels emplacements rendre, et appelle les fonctions exportées du magasin avec des nombres (la clé d’un carré, un emplacement), jamais avec une adresse.
- **Le canal entre eux** est ces appels, typés par les deux modules (décision 0082) ; aucune adresse brute n’est écrite depuis JavaScript.

## Les options

Toutes sur le même magasin, le même budget et les mêmes trajets ; au plus six carrés dessinés par image, comme dans le jeu.

- **n0, rien à l’avance** : un carré est dessiné quand il est en vue (dans la distance de vue et l’angle de la vue), et l’emplacement du carré le plus lointain libéré quand le budget est plein.
- **p0, la règle du jeu** : le disque de la portée autour de l’observateur, les plus proches d’abord ; le plus lointain libéré.
- **l1, LRU** : le disque de p0 voulu ; quand le budget est plein, l’emplacement du carré vu le moins récemment est rendu.
- **s1, un score de proximité** : chaque carré noté par sa distance à la position prévue de l’observateur, `p + v·τ` (`τ` les images que les carrés manquants prennent à dessiner à six par image), et par son angle au cap ; les meilleurs dessinés d’abord, les pires rendus.

**Non construite** : une politique apprise sur des trajets passés (un modèle à entraîner et à livrer, et des trajets d’apprentissage qu’un test ne peut pas tenir à l’écart de ceux mesurés) ; la prochaine étape d’une tâche et la vitesse du pointeur dans un document, que nomme la feuille de route, n’ont pas d’application dans le dépôt où les mesurer, dit dans « Ce que ceci ne peut pas montrer ».

## L’estimation, avant tout prototype (constats M069, M078)

Aucune option ne touche au compilateur : chacune est un programme Peras, dans un module possédé et un module géré, construit par le `perasc` d’aujourd’hui (le magasin et le vol de la décision 0082 construits et lancés le 2026-12-22, P2). **Budget : 0 octet.** Une option qui demande un changement du compilateur s’arrête, et un squelette donne son budget d’abord.

## Les programmes

- **La ville** : le noyau `city` du jeu et son plan, les mêmes carrés pour chaque option ; la clé d’un carré sa colonne et sa rangée, d’un seul côté du fleuve, comme les dessine le magasin de 0082.
- **Le budget** : `B = 200` emplacements, la portée 11 carrés (un disque de 380) : le budget contraint, comme la mémoire d’un appareil quand une scène est plus grande qu’elle.
- **J1, un vol** : 7 200 images (deux minutes à soixante par seconde), scripté et le même pour chaque option : des lignes droites au pas et à la vitesse de pointe du jet pack, des virages de 90° et de 180°, un arrêt, un piqué le long d’une rue.
- **J2, l’errance** : 7 200 images d’une marche au hasard, son cap et sa vitesse changés à intervalles aléatoires, trois graines, la même pour chaque option.

## Ce qui est mesuré, enregistré maintenant

À chaque image, une fois que la politique et le magasin ont fait leur travail :

- **Réussites et manques** : les carrés en vue, jusqu’à 6 carrés devant et 45° de chaque côté du cap, dessinés ou non ; le taux de manques, les carrés en vue non dessinés sur ceux en vue, sommés sur le trajet.
- **L’attente** : pour chaque carré qui entre en vue, les images avant qu’il soit dessiné, médiane et 95e centile.
- **Dessinés pour rien** : les carrés dessinés et rendus sans avoir été en vue.
- **Le processeur** : le temps de la politique et du dessin de chaque image, médiane et 99e centile, la politique et le magasin à part ; une image manquée est une image dont le travail passe 8 ms, une demi-image à soixante par seconde.
- **La mémoire** : les pages du module toutes les 600 images ; le tas du module géré au début et à la fin.
- **Le bruit** : les comptes sont les mêmes à chaque passage d’un trajet (vérifiés ainsi, lancés deux fois) ; les temps par cinq tours, l’ordre des options alterné, p0 mesuré contre lui-même (l’A/A), son plus petit effet détectable tiré des tours.
- **La facilité** : les lignes de la politique, les notions qu’elle demande et les erreurs rencontrées en l’écrivant, pour chaque option.

La scène : une page, la ville vue de haut, un panneau par option et le même trajet dans chacun, chaque carré coloré selon son état (dessiné, en vue, manquant, dessiné pour rien), les chiffres dessous, comme le jardin montre ses sondes.

## Les critères, enregistrés maintenant

- **K1, justesse** : chaque option garde au plus `B` carrés, ne dessine jamais deux fois un carré qu’elle garde, et un carré dessiné tient les octets que le noyau lui donne dessiné seul.
- **K2, une mémoire plate** : les pages du module les mêmes à chaque relevé après le premier, pour chaque option.
- **K3, le score mérite sa place** : le taux de manques de s1 au plus 0,8 de celui de p0 et de celui de l1, sur J1 et sur la moyenne de J2, avec au plus 1,25 fois leurs carrés dessinés pour rien ; la médiane de ses images au plus 1,10 de celle de p0, élargie de l’A/A.
- **K4, aucune image manquée à cause d’elle** : aucune option ne manque plus d’images que p0, au-delà de celles de l’A/A.
- **K5, facilité** : les lignes et les notions de la politique ; une politique qui ne demande aucune notion que p0 ne demande pas se classe première à égalité.
- **Choix** : s1 s’il tient K1 à K4 ; sinon l’option qui manque le moins parmi celles qui tiennent K1, K2 et K4, p0 si aucune ne fait mieux. Ce qui atterrit : le magasin et la politique choisie comme paquet de l’espace de travail, avec la scène ; la ville du jeu passée dessus est une étape après cette décision, dite alors.

## Ce que ceci ne peut pas montrer, dit maintenant

- Une application, la ville d’un jeu, sur une machine ; les comptes ne dépendent pas de la machine, les temps si, et ils sont refaits dans Chromium pour la ligne G10 de la décision 0054.
- La prochaine étape d’une tâche et la vitesse d’un pointeur dans un document, que la feuille de route nomme comme sources, ne sont pas mesurées : aucune application du dépôt ne les a.
- Un budget de 200 contre un disque de 380 est un rapport ; un second, `B = 300`, est lancé pour les comptes seulement, pour dire si l’ordre des options tient.

## Registre

### Les prototypes (2026-12-22)

- **Construits** à `c1cee40` (`bench/proximity`) : le magasin de la décision 0082 avec un emplacement de plus, pour vérifier un carré contre le noyau seul ; un module géré commun, `world.apeiron`, avec J1, J2, la vue et les sondes ; et les quatre politiques, chacune un module géré qui ne diffère des autres que par son `choose`. Aucun changement du compilateur (0 octet).
- **Un défaut du premier s1, trouvé avant toute mesure** : ses candidats étaient pris autour de la position prévue, seize carrés devant à la vitesse du jet pack, hors de la vue, et il manquait 54 % des carrés en vue à un premier essai de J1. Le protocole dit « chaque carré » ; les candidats sont maintenant ceux de p0, le disque autour de l’observateur, chacun noté par sa distance à la position prévue.

### Les mesures (2026-12-22)

`scripts/bench-proximity.mjs`, `bench/proximity/results.json` ; Node 24.22, un Intel Xeon à 2,30 GHz, 4 cœurs ; `perasc build --allocator tlsf`, la construction de production, à `c1cee40`.

- **Comptes, `B = 200`** (chaque passage lancé deux fois, le même les deux fois ; chaque carré gardé est celui du noyau seul) : les carrés en vue manqués, et les carrés dessinés pour rien.

| Trajet        | n0         | p0                  | l1              | s1                  |
| ------------- | ---------- | ------------------- | --------------- | ------------------- |
| J1            | 0,04165, 0 | 0,00098, 12 910     | 0,01469, 33 146 | **0,00043**, 14 184 |
| J2, graine 1  | 0,03008, 0 | 0,00105, 0          | 0,00105, 0      | **0,00048**, 0      |
| J2, graine 2  | 0,03805, 0 | **0,00150**, 9 826  | 0,00584, 26 065 | 0,00586, 10 770     |
| J2, graine 3  | 0,03659, 0 | **0,00099**, 11 611 | 0,01651, 33 796 | 0,00444, 12 731     |
| Moyenne de J2 | 0,03491, 0 | **0,00118**, 7 146  | 0,00780, 19 954 | 0,00360, 7 834      |

- **L’attente** d’un carré qui entre en vue : 0 image en médiane pour chaque option ; au 95e centile, p0 et s1 0, l1 de 0 à 3, n0 de 2 à 4.
- **`B = 300`**, les comptes seulement : le même ordre sur J1 (s1 0,00043, p0 0,00098, l1 0,00101, n0 0,04165) et sur J2.
- **Temps**, J1, cinq tours : la médiane d’une image, n0 0,0128 ms, p0 0,1201, l1 0,0189, s1 0,0835 ; contre p0, n0 0,107, l1 0,158, s1 **0,695** (0,555 à 0,791) ; l’A/A de p0 contre lui-même 0,951 (0,742 à 1,004). Le 99e centile au plus 0,332 ms (p0). La politique seule, rien dessiné : n0 0,0115, p0 0,1071, l1 0,0086, s1 0,0754 ms. **Aucune image manquée** par aucune option (aucune au-delà de 8 ms).
- **Mémoire** : les 65 pages du magasin à chaque relevé, pour chaque option ; le tas JavaScript sur un vol, de 199 à 232 Ko de plus.
- **Facilité** : les politiques, sans lignes vides ni commentaires, n0 77 lignes, p0 79, l1 77, s1 121, sur le `world.apeiron` commun de 174 ; les notions de s1, une position prévue et un score, sont celles dont les autres n’ont pas besoin.

### Verdict (2026-12-22)

- **K1, justesse** : tenu par chaque option.
- **K2, une mémoire plate** : tenu par chaque option.
- **K3, le score mérite sa place** : sur J1, s1 manque 0,44 de ce que manque p0 et 0,03 de ce que manque l1, avec 1,10 fois les carrés dessinés pour rien de p0, et ses images à 0,695 de celles de p0 : tenu là. **Sur la moyenne de J2, il manque 3,05 fois ce que manque p0** (0,00360 contre 0,00118) : **non tenu**. Sa prévision regarde devant, le long d’un cap que la marche au hasard change, et y dessine ce que la marche n’atteint pas.
- **K4, aucune image manquée** : tenu par chaque option.
- **K5, facilité** : n0, p0 et l1 se valent, s1 le plus long.
- **Choix, selon la règle enregistrée** : s1 ne tient pas K3 ; parmi les autres, p0 manque le moins sur chaque trajet, et s1 ne fait mieux que p0 que sur J1 et la première graine de J2 ; sur la moyenne des quatre trajets, p0 manque 0,00113, s1 0,00280 : **p0 reste**, la règle du jeu. Ni un score ni LRU ne mérite sa place sur cette ville ; LRU manque jusqu’à dix-sept fois ce que manque p0 sur J2. Rien de nouveau n’atterrit comme politique ; que le magasin et p0 atterrissent comme paquet, avec la scène, est la parole du propriétaire, la scène pas encore construite.
