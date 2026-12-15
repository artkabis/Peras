# Le Bouclier d’Achille

_Version anglaise : [README.md](README.md)._

Une démonstration de l’idée I050 ([idées](../../docs/fr/ideas.md)) : le cosmos qu’Héphaïstos forgea sur le bouclier d’Achille, enfermé par l’anneau du fleuve Océan, exploré à travers une fenêtre. `shield.peras` le dessine tuile par tuile, la Terre d’Anaximandre et ses roues de feu au centre, le tourbillon de l’apeiron vers l’extérieur, plus riche vers le bord ; `app.js` garde un budget fixe de 96 tuiles dans la mémoire du module, calcule celles que le regard va voir et rend celles de derrière. `shield.ts` est la même scène en TypeScript, pixel pour pixel, dont la page garde les tuiles dans une `Map` sans limite, pour la comparaison.

C’est une démonstration, pas une mesure : les chiffres qu’elle montre viennent de la machine de qui la regarde, sous aucun protocole. La scène de l’étude de la mémoire chargée par proximité de la phase 6 serait mesurée sous un protocole enregistré d’abord (décision 0054).

Construction : `perasc build examples/shield/shield.peras --allocator tlsf --out <dossier>`, le TypeScript transpilé à côté sous le nom `shield-ts.js`, puis `index.html` et `app.js` dans le même dossier. `index.html` ne contient que le contenu de la page : l’artefact qui la publie ajoute le squelette du document.
