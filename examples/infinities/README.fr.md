# Les deux infinis

_English version: [README.md](README.md)._

Un voyage à travers toutes les tailles et tous les âges, sur un anneau sans fin (idées I077 à I081). À son pied, des cordes, le plus petit et le premier ; en remontant à gauche, le temps, jusqu’à un amas de galaxies, puis une seule chute, sans coupure, par la Voie lactée et le Système solaire du jour, jusqu’à la Terre, au pays de Genève, au tunnel du grand collisionneur de hadrons et à l’un de ses détecteurs ; à son sommet, le lecteur, une cellule humaine, à mi-chemin des deux infinis ; en redescendant à droite, ce qui est de plus en plus petit, une collision de protons, le champ de Higgs, jusqu’aux cordes. La page est en français.

- **L’anneau** tourne sous le pouce, ou avec les flèches du clavier. Un fil, sur le petit anneau, relie une petite chose à l’âge où l’univers était aussi chaud que la lumière qu’il faut pour la voir.
- **Le cône de lumière** s’ouvre tant que l’anneau est tenu : loin d’un côté, c’est le passé, chaque point de matière dessiné à l’instant où sa lumière est partie ; de l’autre, ce qui est en nous, par taille.
- **Une seule matière** fait toutes les formes : les mêmes points, 262 144 sur un téléphone et un million sur un ordinateur, sont des cordes, puis l’univers, une galaxie, une cellule, un atome, et coulent de l’une à l’autre. Ce qui est solide, la Terre, le tunnel, le détecteur, se rassemble à partir d’eux.
- **Les mots** viennent quand on les demande : un titre passe, une étiquette reste, un toucher ouvre l’explication et la scène s’écarte.

`pnpm --filter peras-example-infinities dev`, ou `build`, qui écrit un seul fichier, `dist/index.html`, environ 130 Ko compressés, le WebAssembly dedans, et ses photographies à côté, 3,9 Mo, chacune demandée quand l’anneau approche de sa scène. Un navigateur refuse son worker quand le fichier est ouvert depuis le disque : il faut le servir.

## Ce qui est calculé

`src/universe.peras`, un module possédé, sur l’appareil du lecteur :

- **Les frissons** : un champ gaussien tiré d’une graine, au spectre d’Eisenstein et Hu (1998), avec la pente et la hauteur mesurées par Planck en 2018.
- **La gravité** : 262 144 masses dans un cube de 150 Mpc, déplacées par l’approximation de Zel’dovich jusqu’au 65e million d’années, puis par un code particules-grille en 40 pas : les masses réparties sur une grille de 64³, l’équation de Poisson résolue par deux transformées de Fourier, chaque masse attirée et déplacée. Les plus grandes vagues croissent comme le dit la théorie des petites ondulations, à 1 % près lors d’un coup d’œil.
- **Les dates** : l’âge par l’équation de Friedmann, le poids de la lumière compté : 13,79 milliards d’années aujourd’hui, 372 000 ans à la première lumière, tenus par un test.
- **Les choses d’aujourd’hui**, `src/matter.peras` : la Voie lactée, chaque point né là où son image est lumineuse ; les planètes là où l’équation de Kepler les place ce jour-là, tenues par un test aux transits de Mercure et de Vénus et à cinq oppositions ; les lignes du champ magnétique terrestre ; des traces courbées comme un aimant de 2 teslas les courbe ; un ovule humain et ce qui vient à lui ; l’ADN dans sa forme B ; l’électron 3d de l’hydrogène, tiré exactement selon le carré de son onde ; un proton selon l’étalement mesuré de sa charge ; l’énergie du champ de Higgs.
- **Le collisionneur**, `src/machine.peras` : le tunnel, ses aimants de 14,3 m tous les 15,66 m, l’un d’eux ouvert, et le détecteur ATLAS tel qu’il était en 2005, ouvert, en 38 000 faces.
- **Les cordes** : des solutions exactes de l’équation d’une corde relativiste fermée (Turok, 1984).

Les couleurs du gaz chaud sont la loi de Planck vue par un œil. Les mêmes frissons sont montrés d’un bout à l’autre : ce qui est une tache claire dans la première lumière devient un amas.

## Comment c’est fait

- `universe.peras` et `matter.peras` tournent dans un worker (`forge.ts`), qui suit la gravité état par état et fait les nuages entre deux. Une fenêtre glisse avec le lecteur : la chose vue, la précédente et les deux suivantes sont gardées, un grand saut reçoit d’abord un nuage léger, et les photographies des autres sont rendues. La progression montrée est l’âge même de l’univers.
- `journey.apeiron` et `path.apeiron`, des modules gérés, contiennent les arrêts, les lieux de l’anneau, les chiffres, et la chute de l’œil de 26 000 km à un mètre : un test tient qu’elle ne saute jamais.
- `arrange`, dans `matter.peras`, trie chaque forme le long d’une ligne qui remplit l’espace (Morton), puis distribue ses points par un pas doré : un point a les mêmes voisins dans deux formes, si bien que l’une coule dans l’autre, et toute première partie des points est encore le tout, plus léger.
- Les 22 états de l’univers forment une seule texture, si bien que chaque point peut être lu à un instant à lui : c’est le cône de lumière.

## Les photographies

Elles sont de la NASA, réduites ou découpées, dans `public/` ; aucune n’est présentée pour autre chose que ce qu’elle est, et chaque scène nomme les siennes.

| Fichiers                                                          | Ce qu’ils sont                                                                                                                                                           | Crédit                                                                                                    |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `earth-day`, `earth-night`, `europe`, `alps`                      | Blue Marble et Black Marble, par [GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api)                           | NASA EOSDIS GIBS                                                                                          |
| `earth-clouds`                                                    | Les nuages du 22 septembre 2026, tirés des vraies couleurs de VIIRS sur NOAA‑20                                                                                          | NASA EOSDIS GIBS                                                                                          |
| `geneva`, `geneva-wide`                                           | La médiane des jours clairs de l’été 2026, HLS (Landsat 8 et 9, Sentinel‑2)                                                                                              | NASA EOSDIS GIBS, HLS                                                                                     |
| `geneva-shape`, `earth-shape`                                     | Les altitudes, d’ASTER GDEM ; l’eau                                                                                                                                      | NASA et METI                                                                                              |
| `milkyway`                                                        | [PIA10748](https://images.nasa.gov/details/PIA10748), dessinée d’après ce que Spitzer a compté                                                                           | NASA/JPL‑Caltech, R. Hurt (SSC)                                                                           |
| `sun`                                                             | [Le 29 mars 2014](https://images.nasa.gov/details/GSFC_20171208_Archive_e001163), dans l’ultraviolet lointain                                                            | NASA/SDO                                                                                                  |
| `planet-moon`                                                     | [PIA00302](https://images.nasa.gov/details/PIA00302), Clementine ; sa face cachée, jamais vue ici, répète l’autre                                                        | NASA/JPL/USGS                                                                                             |
| `planet-venus`, `planet-uranus`                                   | [PIA23791](https://images.nasa.gov/details/PIA23791), Mariner 10 ; [PIA18182](https://images.nasa.gov/details/PIA18182), Voyager 2                                       | NASA/JPL‑Caltech                                                                                          |
| `planet-mars`, `-jupiter`, `-saturn`, `-neptune` ; `sky`, `stars` | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources), les cartes des étoiles Tycho et Hipparcos, les 12 000 plus brillantes                                    | NASA                                                                                                      |
| `galaxies`                                                        | NGC 1300, NGC 3982, M83, une galaxie vue par la tranche, IC 2560, NGC 2500, IC 5201, NGC 3610, NGC 3923, IC 335, NGC 4639, NGC 3455, leurs étoiles de premier plan ôtées | NASA, ESA, l’équipe Hubble Heritage (STScI/AURA) ; ESA/Hubble et NASA ; R. de Jong ; J. Schmidt ; N. Rose |

## Ce qui ne l’est pas

Chaque chapitre dit s’il est **observé**, un **modèle** ou une **hypothèse**. La taille des cordes à l’écran est inventée, et aucune expérience n’en a montré une. Les contrastes de la première lumière sont amplifiés, cent mille fois plus faibles dans le ciel. Les couleurs de la toile suivent sa densité, pas sa lumière. Une masse pèse 500 milliards de soleils : une galaxie est ici un point, et les photographies posées sur les plus denses sont celles de galaxies qui sont ailleurs, dessinées une quinzaine de fois trop grandes. Les distances des planètes sont resserrées et leurs tailles bien trop grandes ; la Lune est rapprochée ; le relief de Genève est grossi une fois et demie ; la lumière de l’anneau et les lignes du champ magnétique sont invisibles en vrai ; le détecteur est simplifié, et ses protons vont cent millions de fois trop lentement. L’image de la Voie lactée est celle d’un artiste, d’après des mesures : personne ne l’a vue de dehors.

« Mesurer Peras » chronomètre un pas de gravité en Peras et en JavaScript écrit pour la vitesse, sur les mêmes nombres, et vérifie que les deux s’accordent. C’est un coup d’œil sur un appareil, pas une mesure enregistrée.
