# 0083 : La mémoire en flux par proximité

_Version anglaise : [../../en/decisions/0083-memory-streamed-by-proximity.md](../../en/decisions/0083-memory-streamed-by-proximity.md)._

_Statut : protocole enregistré le 2026-12-22, avant tout prototype ou mesure, comme le veut la règle du projet. Il répond à l’idée I063, l’étude que le propriétaire a proposée le 2026-11-23, redéfinie sans `Pool<T>` par le propriétaire le 2026-12-22 (« La redéfinir sans Pool »), et à l’ordre de la phase 6 (« Enchaîne pour finaliser la phase 6 dans l’ordre », I062) ; le canal typé dont elle a besoin a atterri d’abord, [décision 0082](0082-arrays-a-module-keeps.md) (« Canal typé dans 0082 », « Atterrir c2 »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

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
