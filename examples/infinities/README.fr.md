# Les deux infinis

_English version: [README.md](README.md)._

Un voyage à travers toutes les tailles et tous les âges, sur un anneau sans fin (idées I077 et I078). À son pied, des cordes, le plus petit et le premier ; en remontant à gauche, le temps, jusqu’à un amas de galaxies ; à son sommet, le lecteur, une cellule humaine, à mi-chemin des deux infinis ; en redescendant à droite, ce qui est de plus en plus petit, jusqu’aux cordes. La page est en français.

- **L’anneau** tourne sous le pouce, ou avec les flèches du clavier. Un fil, sur le petit anneau, relie une petite chose à l’âge où l’univers était aussi chaud que la lumière qu’il faut pour la voir.
- **Le cône de lumière** s’ouvre tant que l’anneau est tenu : loin d’un côté, c’est le passé, chaque point de matière dessiné à l’instant où sa lumière est partie ; de l’autre, ce qui est en nous, par taille.
- **Les mots** viennent quand on les demande : un titre passe, une étiquette reste, un toucher ouvre l’explication et la scène s’écarte.

`pnpm --filter peras-example-infinities dev`, ou `build`, qui écrit un seul fichier, `dist/index.html`, environ 60 Ko compressés, le WebAssembly dedans. Un navigateur refuse son worker quand le fichier est ouvert depuis le disque : il faut le servir.

## Ce qui est calculé

`src/universe.peras`, un module possédé, sur l’appareil du lecteur :

- **Les frissons** : un champ gaussien tiré d’une graine, au spectre d’Eisenstein et Hu (1998), avec la pente et la hauteur mesurées par Planck en 2018.
- **La gravité** : 262 144 masses dans un cube de 150 Mpc, déplacées par l’approximation de Zel’dovich jusqu’au 65e million d’années, puis par un code particules-grille en 40 pas : les masses réparties sur une grille de 64³, l’équation de Poisson résolue par deux transformées de Fourier, chaque masse attirée et déplacée. Les plus grandes vagues croissent comme le dit la théorie des petites ondulations, à 1 % près lors d’un coup d’œil.
- **Les dates** : l’âge par l’équation de Friedmann, le poids de la lumière compté : 13,79 milliards d’années aujourd’hui, 372 000 ans à la première lumière, tenus par un test.
- **Les choses d’aujourd’hui**, `src/matter.peras` : une spirale barrée dont les bras sont là où les orbites de ses étoiles se resserrent ; un ovule humain ; l’ADN dans sa forme B ; l’électron 3d de l’hydrogène, tiré exactement selon le carré de son onde ; un proton selon l’étalement mesuré de sa charge ; l’énergie du champ de Higgs.
- **Les cordes** : des solutions exactes de l’équation d’une corde relativiste fermée (Turok, 1984).

Les couleurs du gaz chaud sont la loi de Planck vue par un œil. Les mêmes frissons sont montrés d’un bout à l’autre : ce qui est une tache claire dans la première lumière devient un amas.

## Comment c’est fait

- `universe.peras` et `matter.peras` tournent dans un worker (`forge.ts`), qui suit la gravité état par état et fait les nuages entre deux. Une fenêtre glisse avec le lecteur : la chose vue, la précédente et les deux suivantes sont gardées, un grand saut reçoit d’abord un nuage léger. La progression montrée est l’âge même de l’univers.
- `journey.apeiron`, un module géré, contient les arrêts, les lieux de l’anneau et les chiffres.
- Les 22 états de l’univers forment une seule texture, si bien que chaque point peut être lu à un instant à lui : c’est le cône de lumière.

## Ce qui ne l’est pas

Chaque chapitre dit s’il est **observé**, un **modèle** ou une **hypothèse**. La taille des cordes à l’écran est inventée, et aucune expérience n’en a montré une. Les contrastes de la première lumière sont amplifiés, cent mille fois plus faibles dans le ciel. Les couleurs de la toile suivent sa densité, pas sa lumière. Une masse pèse 500 milliards de soleils : une galaxie est ici un point.

« Mesurer Peras » chronomètre un pas de gravité en Peras et en JavaScript écrit pour la vitesse, sur les mêmes nombres, et vérifie que les deux s’accordent. C’est un coup d’œil sur un appareil, pas une mesure enregistrée.
