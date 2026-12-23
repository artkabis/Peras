# 0084 : Un pont vers WebGPU

_Version anglaise : [../../en/decisions/0084-a-bridge-to-webgpu.md](../../en/decisions/0084-a-bridge-to-webgpu.md)._

_Statut : **mesurée le 2026-12-22, g0 reste** : aucune option ne tient les critères K1 à K4, et rien n’atterrit ; une page donne `xs.view()` à `writeBuffer`, comme aujourd’hui. Protocole enregistré le 2026-12-22, avant tout prototype ou mesure, comme le veut la règle du projet ; les budgets du compilateur et des chargeurs estimés le même jour par un squelette de g2, construit et mis de côté (+128 octets pour `perasc`, +219 octets pour le chargeur de chaque module qui utilise le tas). Il répond à l’idée I059, son périmètre choisi par le propriétaire le 2026-12-16, un pont de tampons, et au dernier élément de la phase 6, ordonné par le propriétaire le 2026-12-22 (« Clore 0083 et passer à WebGPU »). Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’atterrit._

## Contexte

Ce que font Peras et le navigateur aujourd’hui, lu avant d’écrire ceci (constats M019, M064) :

- **Le périmètre que le propriétaire a choisi** (I059, 2026-12-16) : des données calculées dans la mémoire du module, envoyées au GPU en une copie, sans réempaquetage ni `view()` refaite à chaque image (constat F351, idée I043) ; les liaisons pour les modules gérés et les shaders écrits en Peras mis de côté (I060).
- **WebGPU prend les octets d’un tampon dans n’importe quel `ArrayBuffer`** : `queue.writeBuffer(buffer, offset, data, dataOffset, size)` copie `size` octets de `data` dans le tampon du GPU ; `data` peut être un tableau typé ou l’`ArrayBuffer` lui-même, avec un décalage en octets. Sa source ne demande d’autre alignement que quatre octets ; 256 octets est l’alignement des décalages dynamiques d’un tampon uniforme du côté du GPU, pas de la source.
- **Ce que fait une page aujourd’hui** : elle appelle `xs.view()` sur un `PerasArray` à chaque image, un nouveau tableau typé à chaque appel (F351), et le donne à `writeBuffer`. Une vue gardée d’une image à l’autre est juste tant que la mémoire du module ne grandit pas et que le tableau n’est pas agrandi ; `@frame` ([décision 0081](0081-the-frame-rule.md)) prouve la première chose pour les fonctions qu’appelle une image, et un tableau qu’un module garde ([décision 0082](0082-arrays-a-module-keeps.md)) est créé une fois, avant toute image.
- **WGSL n’a pas de `f64`** : un tampon de sommets ou de stockage du GPU tient des `f32`, `i32`, `u32` ; les noyaux du jeu calculent en `f64`, si bien qu’une page qui les enverrait convertirait chaque nombre, ce qui est le réempaquetage que le périmètre écarte. La scène est écrite en `f32`.
- **Le Chromium de ce conteneur a WebGPU**, sur SwiftShader, le GPU émulé par le processeur (`--enable-unsafe-webgpu`, une page servie sur `127.0.0.1`) : un tampon écrit puis relu a rendu ses quatre nombres le 2026-12-22.
- **Un utilisateur sans cette décision** écrit `queue.writeBuffer(buffer, 0, xs.view())` à chaque image (la référence du constat M053).

## Les options

- **g0, aujourd’hui** : `xs.view()` à chaque image, donnée à `writeBuffer`.
- **g1, une vue gardée** : la vue créée une fois, et recréée seulement quand elle est devenue caduque : son `buffer` détaché (la mémoire a grandi) ou la `length` du tableau changée. Aucun changement du compilateur ni du chargeur ; le motif écrit dans le guide, sa vérification en deux lignes.
- **g2, le chargeur écrit** : une méthode `xs.write(queue, buffer, at)` sur `PerasArray`, qui donne à `writeBuffer` la mémoire du module elle-même avec le décalage et la taille du tableau, sans créer aucun tableau typé. Elle est dans le chargeur de chaque module qui utilise le tas, qu’il l’appelle ou non.

**Non construites** : des liaisons vers WebGPU dans les modules gérés (mises de côté par le propriétaire, I059) ; des shaders écrits en Peras (I060) ; un tampon du GPU projeté sur la mémoire du module, que WebGPU n’offre pas (une plage projetée est la mémoire du GPU, pas celle de la page).

## L’estimation, avant tout prototype (constats M069, M078)

Un squelette de g2 a été construit le 2026-12-22 à `aa70769` et mis de côté : la méthode dans le `PerasArray` du chargeur. **Il ajoute 128 octets** à `perasc`, et **219 octets** au chargeur de chaque module qui utilise le tas (le `game.js` du jeu, 18 441 → 18 660), que le module l’appelle ou non. **Budgets, enregistrés maintenant** : **g1, 0 octet** ; **g2, 1 Kio** pour `perasc`, et la croissance de ses chargeurs mesurée par `check-regression`, où la règle du propriétaire ne laisse grandir qu’un programme qui choisit ce que la décision apporte.

## Les programmes

- **S1, la scène** : 65 536 particules déplacées par un noyau `@frame` d’un module possédé, leurs positions et leurs couleurs gardées dans des variables de module (décision 0082) comme `Array<f32>`, dessinées par WebGPU en points à partir de deux tampons de sommets écrits à chaque image ; le même noyau, le même shader et la même page pour chaque option, seule l’écriture des deux tampons différant. Dans Chromium (SwiftShader), 3 600 images.
- **S2, plus grande** : la même avec 262 144 particules, 1 200 images.

## Ce qui est mesuré, enregistré maintenant

- **Justesse** : après la dernière image, les tampons du GPU relus (`mapAsync`) égalent les tableaux du module, octet pour octet, sous chaque option.
- **Aucun coût** : chaque module des bancs et des exemples construit par `check-regression` contre `aa70769`, pour g2 la croissance de ses chargeurs ; le temps et la taille du compilateur.
- **Vitesse et processeur** : le travail de chaque image dans la page (l’appel du noyau et les deux écritures), médiane et 99e centile, g1 et g2 contre g0, cinq tours, l’ordre alterné, g0 mesuré contre lui-même (l’A/A).
- **Mémoire et déchets** : le tas JavaScript de la page toutes les 600 images, lu après une collecte forcée par le banc (`--js-flags=--expose-gc`) ; la mémoire du module en pages aux mêmes relevés.
- **Facilité** : les lignes de la page pour l’écriture, et les notions qu’elle demande, sous chaque option.

## Les critères, enregistrés maintenant

- **K1, justesse** : les tampons du GPU égalent les tableaux du module sous chaque option.
- **K2, aucun coût** : chaque module identique sauf, sous g2, les chargeurs qui grandissent, ce que la règle ne permet qu’à un programme qui appelle `write` ; le compilateur dans le budget de son option.
- **K3, vitesse** : la médiane des images au plus 1,02 de celle de g0, élargie de l’A/A, pour l’option choisie.
- **K4, aucun déchet** : la croissance du tas sur S1 au plus un dixième de celle de g0, et la mémoire du module la même à chaque relevé après le premier.
- **K5, facilité** : les lignes et les notions de l’écriture ; une option qui ne demande aucune notion que g0 ne demande pas se classe première à égalité.
- **Choix** : parmi les options qui tiennent K1 à K4, la meilleure sur K5, puis la plus petite. Ce qui atterrit : l’option choisie, une page de guide qui la montre sur S1, et S1 comme exemple ; F351 et I043 y trouvent leur réponse.

## Ce que ceci ne peut pas montrer, dit maintenant

- SwiftShader, c’est le processeur qui dessine pour le GPU : les temps des images comprennent son dessin, le même pour chaque option, et ceux d’un vrai GPU ne sont pas mesurés ; les écritures, les déchets et la mémoire sont ceux de la page, les mêmes sur n’importe quel GPU. La ligne G10 de la décision 0054, un autre moteur, n’est pas à portée ici : le WebGPU de Firefox et de Safari n’est pas dans ce conteneur.
- Une image de WebGPU dans une page est aussi une image du navigateur ; ce que les options changent est la part de la page, et c’est elle qui est mesurée.

## Registre

### Écarts, écrits avant la mesure (2026-12-22)

Décidés pendant l’écriture du banc, après avoir vu son mode de contrôle (un tour de 120 images), avant tout passage mesuré ; les critères ne changent pas.

- **Les tableaux sont ceux de la page, pas du module.** Le protocole garde les particules dans des variables de module (décision 0082). Une page ne peut pas lire un tel tableau : une fonction exportée qui le rendrait le déplacerait (E0209), et rien d’autre ne donne son adresse à JavaScript (constat F372). La scène les garde comme des `PerasArray` créés une fois par `__perasHeap.array` et prêtés au noyau `@frame` à chaque image, comme le fait le jeu.
- **g2 est mesuré par son plancher** (constat M041) : la page donne elle-même à `writeBuffer` la mémoire du module, avec le décalage et la taille du tableau trouvés une fois, ce qui est le moins que pourrait coûter une méthode `write`. La méthode n’est pas dans le compilateur ; ses octets sont ceux du squelette.
- **Dessinée dans une texture, pas dans un canvas.** Dans ce Chromium sans écran, une image présentée dans un canvas casse l’instance de WebGPU (« A valid external Instance reference no longer exists » au `onSubmittedWorkDone` suivant), cas réduit à une passe de rendu vide. La passe et ses particules sont les mêmes ; la présentation n’est pas mesurée.
- **Une mesure ajoutée : les octets alloués par image**, la somme des hausses du tas lues à chaque image sans collecte. K4 lit le tas après une collecte forcée, qui a déjà pris les vues que g0 laisse derrière lui : il voit ce qui est gardé, pas les déchets pour lesquels il était écrit (le piège du constat M036). K4 est jugé tel qu’enregistré, et cette mesure est donnée à côté.

### La mesure (2026-12-22)

Faite à `5d64da6` sur ce conteneur (son processeur et la version de Chromium sont dans les résultats bruts), cinq tours, une page neuve à chaque passage, l’ordre alterné, rien d’autre sur la machine : `node scripts/bench-webgpu.mjs`, résultats bruts dans [bench/webgpu/results.json](../../../bench/webgpu/results.json). Le travail de chaque image dans la page, la médiane des cinq médianes, son rapport à celui de g0 avec un intervalle à 95 %.

| Scène       | Option             |  Médiane | Rapport à g0          | 99ᵉ centile | Tas gardé, de la deuxième lecture à la dernière | Alloué par image |  Mémoire |
| ----------- | ------------------ | -------: | --------------------- | ----------: | ----------------------------------------------: | ---------------: | -------: |
| S1, 65 536  | g0, aujourd’hui    | 0,410 ms | 1                     |    1,075 ms |                                       +15 644 o |            615 o | 17 pages |
|             | g1, une vue gardée | 0,395 ms | 0,961 (0,907 à 0,988) |    0,970 ms |                                       +17 692 o |            496 o | 17 pages |
|             | g2, son plancher   | 0,385 ms | 0,952 (0,856 à 0,987) |    0,965 ms |                                       +15 380 o |            494 o | 17 pages |
|             | A/A, g0 encore     |          | 1,000 (0,964 à 1,021) |             |                                                 |                  |          |
| S2, 262 144 | g0, aujourd’hui    | 1,400 ms | 1                     |    2,155 ms |                                          −676 o |            780 o | 65 pages |
|             | g1, une vue gardée | 1,325 ms | 0,949 (0,939 à 0,996) |    2,175 ms |                                          −676 o |            661 o | 65 pages |
|             | g2, son plancher   | 1,320 ms | 0,989 (0,887 à 1,034) |    2,070 ms |                                          −676 o |            656 o | 65 pages |
|             | A/A, g0 encore     |          | 0,997 (0,901 à 1,117) |             |                                                 |                  |          |

### Les critères

- **K1, exactitude : tenu.** Les tampons du GPU sont égaux aux tableaux du module après la dernière image de chaque passage.
- **K2, aucun coût : tenu par g1, manqué par g2.** g1 ne change rien à Peras. Les 128 octets de g2 tiennent dans son budget, mais ses 219 octets sont dans le chargeur de chaque module qui utilise le tas, qu’il l’appelle ou non, ce que la règle du propriétaire ne permet pas.
- **K3, vitesse : tenu par les deux, et aucun gain montré.** Aucune n’est plus lente que g0. Leurs médianes sont de 1 à 5 % plus basses, mais chaque intervalle recouvre celui de l’A/A : ce n’est pas un gain montré.
- **K4, pas de déchets : manqué par les deux.** Le tas gardé pendant S1 grandit de 17 692 octets sous g1 et de 15 380 sous g2, là où un dixième des 15 644 de g0 était demandé. La mémoire du module est la même à chaque lecture. Comme craint avant la mesure, une collecte forcée prend les vues avant qu’on les lise, donc ce critère ne pouvait départager aucune option ; il est jugé tel qu’enregistré malgré tout.
- **K5, facilité** : pas atteint, aucune option ne tenant K1 à K4. g0 tient en une ligne par tampon et ne demande aucune notion au-delà de `view()`.

La mesure ajoutée avant le passage dit ce que K4 ne pouvait pas dire : g0 laisse environ 120 octets de plus par image que g1 ou g2 pour ses deux vues, 615 contre 496 et 494 sur S1, soit quelque 7 Ko par seconde à 60 images par seconde. Aucun 99ᵉ centile ne montre de pause qui en vienne.

## Verdict

**g0 reste ; rien n’atterrit.** Aucune option ne tient K1 à K4. Une page envoie aujourd’hui les données d’un module à WebGPU par `queue.writeBuffer(buffer, 0, xs.view())` : une copie, aucun réemballage, aucune conversion pour du `f32`, et les octets sont justes. C’est le pont de tampons que l’idée I059 demandait, et Peras n’a besoin de rien de plus pour lui. Faire la vue une seule fois est juste aussi, épargne environ 120 octets par image et ne coûte rien à Peras ; il n’est pas montré que ce soit plus rapide.

Ce que ceci ne montre pas : un vrai GPU, un autre moteur que celui de Chromium, et la présentation sur un canvas.
