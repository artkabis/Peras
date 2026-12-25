# 0092 : Ce qu’une scène coûte en mémoire et en processeur, en Peras et en JavaScript

_Version anglaise : [../../en/decisions/0092-what-a-scene-costs.md](../../en/decisions/0092-what-a-scene-costs.md)._

_Statut : protocole enregistré le 24 décembre 2026, avant toute mesure ; ses définitions essayées sur une première version, `--check`, où toutes les versions d’un travail donnent le même résultat (constat M003). Demandé par le propriétaire le même jour (idée I089). Une étude, pas un changement du compilateur : rien n’y atterrit, et les verdicts disent ce qui est montré, ce qui ne l’est pas, et ce qui reste indéterminé. Mesuré sur une première machine le même jour : moins de mémoire et moins de processeur, montrés pour les trois travaux ; une seconde machine est attendue avant de rien dire dans la page._

## Contexte

Les deux infinis ([l’exemple](../../../examples/infinities/README.fr.md)) sont là pour montrer ce que Peras fait bien. Leur panneau, « Mesurer Peras », ne chronomètre qu’une chose : un pas de gravité, en Peras et en JavaScript écrit pour la vitesse, sur l’appareil du lecteur. Le propriétaire, le 24 décembre 2026 : le but est de montrer les forces de Peras, la mémoire d’abord, et ce qu’il demande au processeur, « en étant factuel et non au doigt mouillé ».

Ce qui avait été regardé avant ce protocole, et ne montre rien (constat M066) : le tunnel construit six fois par le même texte dans les deux modes, environ 0,33 s en WebAssembly et 0,8 s en JavaScript, aucun déchet d’un côté et 1,25 Go de l’autre pour un tunnel. Une seule machine, aucun témoin, aucun intervalle.

## Ce qui est comparé

Trois travaux de la scène, chacun un calcul que la page fait vraiment. Avant de prendre le moindre temps, toutes les versions donnent le même résultat (ligne G8) : à l’octet près pour le sol et le tunnel ; au millième, comme le demande le panneau de la page, pour la gravité, dont Peras fait les sommes quatre par quatre.

| Travail   | Ce que c’est                                                                                                         | Versions                             |
| --------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `land`    | `ground.peras` : le sol au-dessus du collisionneur, 1 310 720 hauteurs, deux millions de triangles ramenés à 126 000 | `owned`, `managed`, `speed`, `usual` |
| `gravity` | un pas de `universe.peras` : 262 144 masses, une grille de 64³, deux transformées de Fourier                         | `owned`, `speed` (celle de la page)  |
| `tunnel`  | `tunnel.peras` et `mesh.peras` : 169 000 faces, leur peinture et leur place dans la lumière                          | `owned`, `managed`                   |

- `owned` : le module `.peras` tel que la page l’envoie, `perasc build --allocator tlsf`.
- `managed` : le même texte, son extension seule changée en `.apeiron`, compilé en JavaScript.
- `speed` : du TypeScript écrit pour la vitesse, des tableaux typés plats faits une fois, ni objet ni fermeture dans une boucle, les nombres arrondis à 32 bits là où ceux de Peras le sont.
- `usual` : du TypeScript tel qu’on l’écrit d’abord, un point est un objet, un triangle trois points, des listes qui grandissent, une table.

Chaque version en JavaScript est en entier dans le dépôt (ligne G9). `tunnel` n’en a aucune écrite à la main : 2 000 lignes, écrites par qui veut que Peras gagne, compareraient deux auteurs ; il ne compare que les deux modes, et le dit.

## Ce qui est mesuré

Chaque tour est un processus à lui, qui charge une version et ses données, fait le travail une fois (`first`, ce que vit une page), puis neuf fois encore (`warm`, la médiane des cinq dernières), et s’arrête. Chaque tour part donc de la même mémoire, et une version ne laisse rien à une autre (constat M061). Le travail du sol et celui du tunnel vont de ce que la page reçoit aux listes de nombres qu’elle envoie à la carte graphique, quelle que soit la façon dont une version les tient.

- **Mémoire** : le plus que le processus ait tenu pendant les dix travaux, moins ce qu’il tenait juste avant, tous deux dits par le système (`VmHWM`, remis à zéro par `/proc/self/clear_refs` une fois tout chargé et le ramasse-miettes passé, et `VmRSS`). Il compte ce qu’aucun compteur du moteur ne compte, la mémoire de WebAssembly et celle du ramasse-miettes lui-même.
- **Déchets** : combien de fois le ramasse-miettes est passé, et sa plus longue pause, tels que `node:perf_hooks` les donne, sur les dix travaux.
- **Processeur** : le temps pendant lequel un cœur est occupé, tous les fils du processus compris, par le système et par le programme (`process.cpuUsage`), comme le compte la décision 0012 : un ramasse-miettes qui travaille sur un autre cœur est compté.
- **Temps** : celui de l’horloge, pour `first` et `warm`.

Vingt et un tours par série, trois séries. Dans un tour, chaque version passe une fois, leur ordre avancé d’un cran à chaque tour ; `owned` passe deux fois, sous deux noms, et c’est le témoin : le rapport des deux vaut un, ou la mesure n’est pas à croire. Rien d’autre ne tourne pendant ce temps. Pour chaque grandeur, le rapport de chaque version à `owned` dans le même tour ; la médiane des rapports et son intervalle à 95 % par dix mille rééchantillonnages. Le plus petit effet qu’on puisse dire est le plus grand écart à 1 de l’intervalle du témoin dans les trois séries.

Puis tout recommence sur les machines de GitHub, à la main, avec un autre processeur (ligne G10).

## Ce qui sera dit

Ce qui est trouvé est écrit, quoi que ce soit, ici et dans la page.

- **C1, mémoire** : « Peras tient moins de mémoire » pour un travail et une version seulement si l’intervalle du rapport, la version sur `owned`, dépasse 1 de plus que le plus petit effet, dans les trois séries et sur les deux machines ; « plus » s’il est en dessous ; sinon « non montré ».
- **C2, déchets** : « aucun passage » seulement si aucun tour de `owned` n’en a pendant ses dix travaux.
- **C3, processeur** : comme C1, sur le temps du processeur de `first` et de `warm`, chacun dit.
- **C4, la page** : seul ce que C1 à C3 montrent sur les deux machines est écrit dans « Mesurer Peras », avec la date, la machine et un lien vers ici ; le temps reste celui mesuré sur l’appareil du lecteur. Un travail que Peras perd y est montré à côté de ceux qu’il gagne.

## Écarté

- **Mesurer la mémoire dans la page**, sur l’appareil du lecteur : `performance.measureUserAgentSpecificMemory()` demande une page isolée de toute autre origine, ce que GitHub Pages ne sert pas, et n’existe que dans Chromium ; la mémoire de WebAssembly peut se lire, les déchets de JavaScript non.
- **Les octets qu’une version demande en tout** : seules les traces du moteur les disent, dans leurs mots, et elles ne comptent rien de ce que fait un module possédé. Le nombre de passages dit ce qu’un lecteur ressent.
- **La carte graphique** : Peras n’y dessine rien lui-même et n’y gagne rien ; rien n’est mesuré, et la page n’en dit rien.

## Compte rendu

### La première machine, le 24 décembre 2026

Lancé au commit `ff51bf7`, soixante-trois tours par version : le tableau est dans [`bench/scene/RESULTS.md`](../../../bench/scene/RESULTS.md), chaque tour dans [`bench/scene/results.json`](../../../bench/scene/results.json). Le témoin vaut 1,00 pour la mémoire des trois travaux et entre 0,99 et 1,01 pour le processeur. Le plus petit effet qu’on puisse dire est de 0,001 pour la mémoire du sol, 0,062 pour celle de la gravité, 0,002 pour celle du tunnel, et entre 0,031 et 0,119 pour le processeur.

Ce que prend chaque version, `owned` valant 1 :

| Travail, version  | Mémoire            | Processeur, `first` | Processeur, `warm`    |
| ----------------- | ------------------ | ------------------- | --------------------- |
| sol, `speed`      | 1,63 (1,62 à 1,64) | 1,92 (1,85 à 2,00)  | 1,59 (1,54 à 1,67)    |
| sol, `usual`      | 5,53 (5,53 à 5,55) | 6,04 (5,81 à 6,16)  | 10,22 (10,04 à 10,57) |
| sol, `managed`    | 8,21 (8,15 à 8,43) | 4,36 (4,28 à 4,54)  | 5,77 (5,68 à 5,98)    |
| gravité, `speed`  | 2,95 (2,90 à 2,99) | 2,02 (1,91 à 2,08)  | 1,49 (1,47 à 1,51)    |
| tunnel, `managed` | 4,25 (4,25 à 4,26) | 4,61 (4,51 à 4,70)  | 6,48 (6,30 à 6,77)    |

- **C1, mémoire : montré sur cette machine**, pour chaque travail et chaque version, dans les trois séries. Le sol prend 59 Mo en Peras, 96 en JavaScript écrit pour la vitesse, 327 écrit comme d’habitude ; un pas de gravité, 6 et 18.
- **C2, déchets : aucun passage pour la gravité**, dans aucun tour de `owned`. Pour le sol il y en a un, et pour le tunnel treize ou quatorze en dix travaux : ce sont les copies de la page elle-même, les listes qu’elle sort de la mémoire du module pour les envoyer, car le module ne donne rien au ramasse-miettes de JavaScript. Le JavaScript écrit pour la vitesse en a 181 pour le sol, et 25 pour la gravité.
- **C3, processeur : montré sur cette machine**, la première fois comme à chaud, pour chaque travail et chaque version, dans les trois séries.
- **C4, la page : rien n’y est encore écrit.** La seconde machine est celle de GitHub, par le workflow `Measure`, que seul le propriétaire peut lancer.
- À côté de la question : le mode géré est le plus lourd de tous, car ses listes de nombres sont celles de JavaScript (constat F397).

| Ligne | Remplie par                                                                                                                                                                                                                        |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1    | ce protocole, enregistré au commit `6dc5b15`, avant toute mesure                                                                                                                                                                   |
| G2    | [`scripts/bench-scene.mjs`](../../../scripts/bench-scene.mjs) et [`scripts/scene-runner.mjs`](../../../scripts/scene-runner.mjs), au commit `ff51bf7` ; chaque tour gardé dans [`results.json`](../../../bench/scene/results.json) |
| G3    | les constructions nommées plus haut, chacune faite par le script                                                                                                                                                                   |
| G4    | Intel Xeon à 2,10 GHz, 4 cœurs, 16,9 Go ; Node 24.22.3, V8 13.6.233.17 ; perasc 0.6.0                                                                                                                                              |
| G5    | `owned again`, à chaque tour de trois séries                                                                                                                                                                                       |
| G6    | les intervalles ci-dessus, et ceux de chaque série dans le JSON                                                                                                                                                                    |
| G7    | l’ordre avancé d’un cran à chaque tour ; `first` et `warm` distingués ; rien d’autre ne tournait                                                                                                                                   |
| G8    | les mêmes octets pour le sol et le tunnel, un millième pour la gravité, vérifiés au début du passage                                                                                                                               |
| G9    | [`bench/scene/`](../../../bench/scene/), et [`plain.ts`](../../../examples/infinities/src/plain.ts) pour la gravité                                                                                                                |
| G10   | pas encore : le propriétaire lance `Measure` sur GitHub                                                                                                                                                                            |

**Après la première machine, le 24 décembre 2026.** `universe()` de `cosmos.ts`, dont le dernier état est le départ du travail de gravité, fait désormais 42 pas de gravité, et non 40 (constat M093) : les masses partent de places un peu différentes. Le nombre de masses, le code chronométré et le protocole ne changent pas, et les chiffres ci‑dessus restent ceux du commit `ff51bf7`. `bench-scene.mjs --check` passe avec ce changement ; une seconde machine part du nouvel état.
