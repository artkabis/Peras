# Manhattan au jet pack

**[Y jouer dans le navigateur](https://artkabis.github.io/Peras/game/)** : Midtown Manhattan la nuit, à son échelle réelle : 8 851 immeubles à leur place, de l’East River à l’Hudson et de la 22ᵉ à la 68ᵉ Rue, Times Square et ses écrans, des taxis jaunes, un parc, deux fleuves, des passants, la pluie, la neige, la brume, des feux d’artifice et une bande son. Marcher, courir, taguer PERAS sur les murs, puis allumer le jet pack et voler jusqu’aux couronnes des tours. Neuf lieux ont un spectacle qui se joue à l’approche du joueur, à une touche de distance (`1` à `9`, `0` pour le cimetière, ou `G` et le bouton « Lieux ») : la boule de Times Square, les portes du Rockefeller Center qui crachent des billets, notre Crabe géant sur l’Empire State Building, les lions de la bibliothèque publique, la foudre du Chrysler, Grand Central qui arrête le monde sauf le joueur, la rafale du Flatiron, les ballons de la 34ᵉ Rue et les drapeaux des Nations unies. On peut entrer dans chacun des neuf bâtiments (`E` devant une porte, ou « Entrer » dans la liste) : neuf salles et 76 choses à fouiller, gardées dans le navigateur. Dans la rue, un drone livre les licenciements, les bancs sont payants à la seconde et chacun a sa note citoyenne ; une ambulance par abonnement vient après une chute, et Central Park a un cimetière de 24 paquets abandonnés, aux noms inventés. L’humour est noir. Au clavier et à la souris, ou des deux pouces sur un téléphone. La page est en français.

`src/game.peras` calcule ce qui bouge en nombres à chaque image : les étincelles des feux d’artifice (`sparks`), les pigeons (`flock`), la circulation (`traffic`), la pluie et la neige (`rain`), la brume (`mist`), la poussière (`dust`), les blocs de la ville sans fin (`city`) et la musique (`music`). `vite-plugin-peras` le compile avec `perasc` quand la page est construite (`--allocator tlsf`), et la page importe ses fonctions comme un module JavaScript. Le reste, le dessin en WebGL et le jeu lui-même, est le JavaScript d’`index.html`. Le moteur de chaque simulation se change dans le labo de la page (L) : objets, tableaux typés, ou Peras.

C’est une démo, pas une mesure : les chiffres que montre le labo viennent de la machine du joueur, sans protocole (décision 0054).

Construire : `cargo build --release -p perasc`, puis `pnpm --filter peras-example-game build` ; `pnpm --filter peras-example-game dev` pour y jouer en local.

## Crédits

- Les personnages et leurs animations : [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) de Kay Lousberg, CC0.
- Les camions : [Kenney](https://kenney.nl), CC0.
- `public/data/*.js` gardent ces modèles tels que le jeu les lit, leurs sommets et animations en base64, un fichier chacun pour rester sous la limite du dépôt d’1 Mio par fichier.
- La ville : [NYC Open Data](https://opendata.cityofnewyork.us), « Building Footprints » (emprises, hauteurs des toits, années) et « Centerline » (les rues), mis dans `public/data/midtown.js` par `node scripts/game-manhattan.mjs`. Les retraits des tours, la forme de cinq tours célèbres, les façades, les boutiques et les enseignes sont dessinés par le code : ils ne sont pas relevés. Les intérieurs des bâtiments sont inventés. Les pâtés au nord, au sud et au-delà des fleuves sont inventés, et les fleuves sont plus étroits qu’en vrai.
- Les personnages costumés, les publicités et les billets (une parodie, sans valeur) sont faits ici, d’aucune marque réelle.
- Les polices : Big Shoulders Display, Barlow et Bangers, de Google Fonts (SIL Open Font License), chargées par la page.
