# Les deux infinis

_English version: [README.md](README.md)._

Un voyage le long d’une seule frise, du premier instant de l’univers à un amas de galaxies d’aujourd’hui, parcouru par un curseur sur ordinateur ou sur téléphone (idée I077). C’est la première de deux moitiés : les galaxies, les trous noirs et la descente jusqu’aux particules viennent ensuite. La page est en français.

`pnpm --filter peras-example-infinities dev`, ou `build`, qui écrit un seul fichier, `dist/index.html`, environ 30 Ko compressés, le WebAssembly dedans.

## Ce qui est calculé

`src/universe.peras`, un module possédé, sur l’appareil du lecteur :

- **Les frissons** : un champ gaussien tiré d’une graine, au spectre d’Eisenstein et Hu (1998), avec la pente et la hauteur mesurées par Planck en 2018.
- **La gravité** : 262 144 masses dans un cube de 150 Mpc, déplacées par l’approximation de Zel’dovich jusqu’au 65e million d’années, puis par un code particules-grille en 40 pas : les masses réparties sur une grille de 64³, l’équation de Poisson résolue par deux transformées de Fourier, chaque masse attirée et déplacée. Les plus grandes vagues croissent comme le dit la théorie des petites ondulations, à 1 % près lors d’un coup d’œil.
- **Les dates** : l’âge par l’équation de Friedmann, le poids de la lumière compté : 13,79 milliards d’années aujourd’hui, 372 000 ans à la première lumière, tenus par un test.
- **Les cordes** : des solutions exactes de l’équation d’une corde relativiste fermée (Turok, 1984).

Les couleurs du gaz chaud sont la loi de Planck vue par un œil. Les mêmes frissons sont montrés d’un bout à l’autre : ce qui est une tache claire dans la première lumière devient un amas.

## Ce qui ne l’est pas

Chaque chapitre dit s’il est **observé**, un **modèle** ou une **hypothèse**. La taille des cordes à l’écran est inventée, et aucune expérience n’en a montré une. Les contrastes de la première lumière sont amplifiés, cent mille fois plus faibles dans le ciel. Les couleurs de la toile suivent sa densité, pas sa lumière. Une masse pèse 500 milliards de soleils : une galaxie est ici un point.

« Mesurer Peras » chronomètre un pas de gravité en Peras et en JavaScript écrit pour la vitesse, sur les mêmes nombres, et vérifie que les deux s’accordent. C’est un coup d’œil sur un appareil, pas une mesure enregistrée.
