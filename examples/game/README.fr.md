# Manhattan au jet pack

**[Y jouer dans le navigateur](https://artkabis.github.io/Peras/game/)** : une ville en 2,5D la nuit, faite par le code : avenues, tours aux fenêtres éclairées, un parc, un fleuve, la circulation, des passants, la pluie, la neige, la brume, des feux d’artifice et une bande son. Marcher, courir, taguer PERAS sur les murs, puis allumer le jet pack et voler jusqu’aux couronnes des tours. Au clavier et à la souris, ou des deux pouces sur un téléphone. La page est en français.

`src/game.peras` calcule ce qui bouge en nombres à chaque image : les étincelles des feux d’artifice (`sparks`), les pigeons (`flock`), la circulation (`traffic`), la pluie et la neige (`rain`), la brume (`mist`), la poussière (`dust`), les blocs de la ville sans fin (`city`) et la musique (`music`). `vite-plugin-peras` le compile avec `perasc` quand la page est construite (`--allocator tlsf`), et la page importe ses fonctions comme un module JavaScript. Le reste, le dessin en WebGL et le jeu lui-même, est le JavaScript d’`index.html`. Le moteur de chaque simulation se change dans le labo de la page (L) : objets, tableaux typés, ou Peras.

C’est une démo, pas une mesure : les chiffres que montre le labo viennent de la machine du joueur, sans protocole (décision 0054).

Construire : `cargo build --release -p perasc`, puis `pnpm --filter peras-example-game build` ; `pnpm --filter peras-example-game dev` pour y jouer en local.

## Crédits

- Les personnages et leurs animations : [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) de Kay Lousberg, CC0.
- Les camions : [Kenney](https://kenney.nl), CC0.
- `public/data/*.js` gardent ces modèles tels que le jeu les lit, leurs sommets et animations en base64, un fichier chacun pour rester sous la limite du dépôt d’1 Mio par fichier.
- Les polices : Big Shoulders Display, Barlow et Bangers, de Google Fonts (SIL Open Font License), chargées par la page.
