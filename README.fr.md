<p align="center"><img src="packages/vscode-peras/media/logo.svg" width="200" height="200" alt="Le logo de Peras, animé : la lettre Π au centre, et à son bord Mercure, Vénus, la Terre et Mars qui tournent au rapport de leurs vraies périodes"></p>

# Peras

_English version: [README.md](README.md), qui fait foi._

> **Peras** (πέρας), en grec ancien : _la limite_, la borne qui donne sa forme à une chose.
>
> **Apeiron** (ἄπειρον) : _l’illimité_, l’infini, qu’Anaximandre nommait l’origine de toutes choses.
>
> Pour les pythagoriciens, tout ce qui est bon naît de la limite imposée à l'illimité (_apeiron_).

Peras est un langage web à la syntaxe TypeScript et à la rigueur de Rust, en deux modes qui portent ces deux noms :

- **Les modules `.peras`, la limite** : ils sont compilés en WebAssembly avec une mémoire exacte, sans ramasse-miettes, chaque bloc libéré là où le compilateur prouve qu’il peut l’être.
- **Les modules `.apeiron`, l’illimité** : ils sont compilés en JavaScript, disciplinés par le compilateur, et atteignent une partie typée du navigateur : le DOM, les événements, `fetch`, les minuteurs, le stockage et le JSON.

**Sommaire :** [Pourquoi Peras](#pourquoi-peras) · [Essayer en direct](#essayer-en-direct) · [Résultats mesurés](#résultats-mesurés) · [État](#état) · [Piliers](#piliers) · [Documentation](#documentation) · [Organisation du dépôt](#organisation-du-dépôt) · [Démarrer](#démarrer) · [Contribuer](#contribuer) · [Licence](#licence)

## Pourquoi Peras

Là où il est meilleur aujourd’hui, mesuré, chaque chiffre lu dans son fichier de résultats et montré avec le rival face auquel il est mesuré et sa limite. Là où il ne l’est pas encore, l’[observatoire](docs/fr/observatory.md) le montre à côté, et la [page](docs/fr/why.md) dit pour qui Peras est fait aujourd’hui.

<!-- why:start: generated from the results files by `node examples/observatory/why.mts`; do not edit by hand -->

<!-- prettier-ignore-start -->

- **Calcule avec moins de temps processeur** : le zoom du jardin, **8,5 fois moins** de temps processeur.  
  _Face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, 0,95 de son temps_ ([résultats](bench/candle/RESULTS.md)).
- **Bat le JavaScript écrit par un expert** : un hachage **5,4 fois plus rapide**, une image en gris **3,9 fois**.  
  _Sous Chromium, face au JavaScript le plus rapide mesuré ; derrière lui sur les appels, 1,49 fois son temps_ ([résultats](bench/browser/RESULTS.md)).
- **Lit un flux et anime plus vite** : un flux CSV **4,0 fois plus rapide**, 1 500 000 particules **6,0 fois**.  
  _Face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, 2,3 et 1,4 fois_ ([résultats](bench/stream/RESULTS.md), [résultats](bench/demo/RESULTS.md)).
- **Tient moins de mémoire sur les données** : un tableau de bord sur 4 000 000 lignes, **0,23 de la mémoire** à son pic, **2,52 fois la vitesse**.  
  _Face au TypeScript écrit simplement ; le TypeScript optimisé à la main est 3,6 fois plus rapide, et Peras livre 12,9 fois les octets_ ([résultats](bench/data/RESULTS.md)).
- **Utilise tous les cœurs en deux lignes** : une image pleine sur quatre cœurs, **1,5 fois plus rapide** que TypeScript, avec `parallel for`.  
  _Face à TypeScript sur un fil ; TypeScript réparti à la main entre des Web Workers, environ 25 lignes, reste 1,17 fois plus rapide_ ([résultats](bench/frame/PARALLEL.md)).
- **Arrête les bogues que TypeScript laisse passer** : sur 17 bogues d’applications web, **1 silencieux** là où TypeScript en laisse 8 ; écouteurs et minuteurs oubliés arrêtés à la compilation.  
  _Face à TypeScript à son plus strict avec typescript-eslint ; arrêtés à la compilation 9 contre 7, à l’exécution 6 contre 1_ ([résultats](bench/web-bugs/RESULTS.md)).

<!-- prettier-ignore-end -->

<!-- why:end -->

En une phrase : Peras est aujourd’hui le choix pour le code où le calcul est critique, les images, la simulation, les données et tous les cœurs, et pour les applications où une fuite ou une valeur du mauvais type coûte cher ; pour une interface ordinaire, TypeScript est plus rapide pour l’instant.

## Essayer en direct

- **[Zoomez vous-même dans le playground](https://artkabis.github.io/Peras/playground/?lang=fr)** : l’image stockée et le programme côte à côte, jusqu’à 65 536 fois ([source](examples/garden)).
- **[Regardez un flux de données lu en direct](https://artkabis.github.io/Peras/stream/?lang=fr)** : des mesures de capteurs en texte CSV, lues par Peras dans un Web Worker à côté du même code en TypeScript simple, les mêmes nombres vérifiés à chaque lot, la vitesse, les centiles et les fuites mesurés pendant qu’il tourne, et exportés en JSON ou en CSV ([comment ça marche](docs/fr/stream.md), [source](examples/stream)).
- **[Ouvrez l’observatoire](https://artkabis.github.io/Peras/observatory/?lang=fr)** : TypeScript et Peras dessinant la même image côte à côte dans votre navigateur, les mêmes pixels vérifiés pendant qu’elle tourne, une mesure lancée sur votre propre machine avec son contrôle A/A, et chaque chiffre consigné par le dépôt sur un seul axe, là où Peras est plus rapide et là où il est plus lent, lu dans les fichiers de résultats quand la page est construite ([comment c’est mesuré](docs/fr/observatory.md), [source](examples/observatory)) ; servi à `/observatory/` sur le site de la documentation.
- **[Écoutez la source de Mnémosyne](https://artkabis.github.io/Peras/observatory/?lang=fr#mnemosyne)** : la troisième scène de l’observatoire, une longue conversation avec une IA ouverte de cinq façons dans Chromium, le tour médian de chacune rejoué depuis la mesure avec son son, ses verdicts calculés à partir des intervalles ([décision 0052](docs/fr/decisions/0052-beside-javascript.md), [source](examples/observatory/src/mnemosyne.ts)) : mesuré le 2026-12-01 à 5 000 messages, 18 tours, sur une machine, la fenêtre rend la parole en 0,13 du temps de tout tenir ; Peras ouvre dans le même temps que JavaScript, et son worker lit 1,8 fois plus lentement.
- **[Jouez à Manhattan au jet pack](https://artkabis.github.io/Peras/game/)** : une ville en 2,5D la nuit dans votre navigateur, ses feux d’artifice, pigeons, voitures, pluie, brume, blocs sans fin et musique calculés par Peras compilé en WebAssembly, chacun échangeable dans le labo du jeu contre des objets ou des tableaux typés ; une démo, pas une mesure ([source](examples/game)).

![Avant et après, zoomé 8 et 64 fois dans le même coin du jardin d’Apeiron. À gauche, l’image stockée, un AVIF de 9,5 Ko, agrandie : des pavés de couleur, puis un aplat vert. À droite, le programme Peras de 5,7 Ko, dessinant la même fenêtre à ce zoom : des fleurs nettes, leurs pétales et leurs cœurs, et de plus petites entre elles](docs/assets/garden-before-after.fr.webp)

_**Avant, après.** Le même coin du jardin d’Apeiron, zoomé 8 puis 64 fois. À gauche, ce que donne une image stockée : le plus petit AVIF de la scène entière qui paraît juste en pleine taille, 9,5 Ko, agrandi ; zoomé 64 fois, 16 de ses pixels remplissent le cadre, et il ne reste rien. À droite, ce que donne le programme Peras, 5,7 Ko : il dessine la fenêtre à ce zoom, et plus on regarde de près, plus il fait de fleurs. Même le PNG sans perte, 471 Ko, n’a que 16 pixels de large à ×64 ; pour égaler le programme là, une image stockée demanderait quelque 41,5 Mo ([décision 0013](docs/fr/decisions/0013-garden-of-apeiron.md), mesuré sous un protocole enregistré avant toute mesure ; `node scripts/garden-showcase.mjs` refait cette image, ses nombres calculés à partir des fichiers)._

## Résultats mesurés

Chaque chiffre ci-dessous a été mesuré sous un protocole enregistré avant la mesure, et renvoie à son fichier de résultats et à sa décision. Là où Peras est derrière est dit à côté de là où il est devant.

### Là où Peras est plus rapide, et là où il ne l’est pas encore

Chaque point est le temps de Peras sur celui de TypeScript pour un programme, à une échelle logarithmique : à gauche de 1, Peras est plus rapide ; à droite, plus lent ; en gris, égal dans les 0,95 à 1,05 qu’un contrôle A/A mesure comme du bruit. Le groupe du haut est face au TypeScript tel qu’on l’écrit d’habitude, celui du bas face au TypeScript optimisé à la main ou écrit par un expert, deux rivaux différents. Sur le calcul, Peras est 4 à 8 fois plus rapide que le TypeScript habituel (un flux de CSV, le zoom du jardin, 1 500 000 particules), et devant le TypeScript optimisé dans 7 comparaisons sur 11, à égalité dans 3, derrière dans 1 (`calls`, 1,49). Sur des applications ordinaires traduites du TypeScript tel qu’on l’écrit (décision 0046), il est devant dans une sur quatre (un calculateur d’itinéraires) et derrière dans trois ; les causes sont mesurées, des copies là où TypeScript partage et un arrondi écrit avec des branches, et ce sont les décisions en cours : les pointillés de la décision 0047 montrent d’où venaient la scène de particules et une image pleine. Sur quatre cœurs, la même image pleine écrite avec `parallel for` sur ses lignes, deux lignes changées, prend 0,65 du temps du TypeScript habituel sur un fil, et 1,17 de TypeScript réparti à la main entre des Web Workers, le rival optimisé ([résultats](bench/frame/PARALLEL.md), constat F228). L’image est tirée de la page de l’[observatoire](docs/fr/observatory.md), qui lit les fichiers de résultats, et `node scripts/observatory-map.mjs --check` échoue quand elle ne dit plus ce qu’ils disent.

![Le temps de Peras sur celui de TypeScript, à une échelle logarithmique, pour chaque programme mesuré : face au TypeScript habituel, un flux 0,25, le zoom du jardin 0,12, 1 500 000 particules 0,17, un calculateur d’itinéraires 0,66, un registre 1,59, une image pleine 1,80, une scène de particules 2,14, une liste de notes 5,80, une image pleine sur quatre cœurs 0,65 ; face au TypeScript optimisé, onze comparaisons de 0,18 à 1,49, et l’image pleine sur quatre cœurs face aux Web Workers 1,17](docs/assets/observatory-map.fr.svg)

### La vitesse face à JavaScript, Rust et AssemblyScript

Mesurée le 2026-11-10 dans Chromium, sur huit petits noyaux, face à du JavaScript écrit pour la vitesse ([banc d’essai](bench/README.fr.md#banc-dessai-dans-le-navigateur-benchbrowser)) : 5,4 fois plus rapide sur les entiers 64 bits, 1,6 à 2,4 fois sur les nombres en tableaux, le tri et le texte, la même vitesse sur les structures et l’arithmétique flottante seule, et plus lent sur les appels très courts à travers la frontière. Face à JavaScript tel qu’on l’écrit habituellement, les écarts sont plus grands ; les deux sont publiés. Sur les mêmes noyaux, face à Rust et AssemblyScript tels qu’on les écrit habituellement, Peras est à égalité avec Rust ou devant lui (Rust prend de 0,98 à 1,70 fois le temps de Peras) et à égalité avec AssemblyScript ou devant lui (de 1,00 à 7,39) ; les versions de leurs experts ne sont pas mesurées. Sur des programmes entiers, Peras va à 0,79 (P2, une image pleine, 2026-11-30), 0,89 (l’étang, 2026-11-17) et 1,11 (le jardin, 2026-11-11) fois la vitesse de Rust. Ces chiffres sont à mesurer de nouveau selon la [décision 0054](docs/fr/decisions/0054-method-of-the-benchmarks.md).

### Le calcul, en images

![La bougie et le jardin : le même zoom dans le jardin, du paysage entier jusqu’à une fleur, dessiné trois fois côte à côte, chacun au-dessus d’une bougie dont la cire fond à mesure que le processeur travaille. Le TypeScript tel qu’on l’écrit souvent brûle sa bougie presque entièrement ; le TypeScript écrit à la main et Peras en brûlent un dixième, à peu près autant](docs/assets/candle.fr.gif)

_**La bougie et le jardin.** Le même zoom, 40 images du jardin entier jusqu’à une fleur, dessiné par le TypeScript tel qu’on l’écrit souvent (un nouvel objet pour chaque couleur, cellule et pétale), par le TypeScript écrit à la main, et par Peras ; les trois donnent les mêmes pixels, vérifiés image par image. La cire de chaque bougie est le temps de calcul que sa version a dépensé, mesuré dans Chromium, médiane de 5 tours : 26,7 s, 3,3 s et 3,1 s. Peras brûle 8,5 fois moins que le TypeScript souvent écrit, et à peu près autant que le TypeScript écrit à la main. Cette machine compte le temps, pas l’énergie, que le temps entraîne ([résultats](bench/candle/RESULTS.md), `node scripts/candle.mjs` pour le mesurer à nouveau)._

![La même animation de 1 500 000 particules en trois versions, côte à côte : TypeScript avec des objets immuables à 8 images par seconde, sa mémoire montant au-delà de 1 Go puis retombant à chaque ramassage ; TypeScript avec des tableaux typés à la main à 47 images par seconde ; Peras à 58 images par seconde, sa mémoire plate](docs/assets/demo.gif)

_La même animation, 1,5 million de particules, dans Chromium sur 4 cœurs ([résultats](bench/demo/RESULTS.md), `node scripts/demo.mjs` pour la relancer). À gauche, TypeScript tel qu’on l’écrit souvent, un nouvel objet par particule à chaque image : 8 images par seconde, le tas montant au-delà de 1 Go et retombant à chaque ramassage. Au milieu, TypeScript écrit pour la vitesse à la main, des tableaux typés : 47 images par seconde, plat. À droite, Peras compilé en WebAssembly : 58 images par seconde, la même mémoire que celle de l’expert, plate. Les tableaux typés amènent TypeScript presque jusque-là ; Peras y arrive depuis du code écrit simplement, et va plus loin. Chaque panneau dessine sa propre cadence et sa mémoire, sur une même échelle._

![Le jardin d’Apeiron à trois zooms : le paysage entier, un ciel d’aube, trois chaînes de montagnes et une prairie ; la prairie zoomée 8 fois, pleine de fleurs ; zoomée 64 fois, des fleurs seules avec leurs pétales et leurs cœurs, et de plus petites entre elles](docs/assets/garden.webp)

_Le jardin d’Apeiron, zoomé 1, 8 et 64 fois : une scène dessinée pixel par pixel à partir de quelques règles, qui gagne des détails à mesure qu’on zoome ([décision 0013](docs/fr/decisions/0013-garden-of-apeiron.md)). Ses hypothèses ont été enregistrées avant toute mesure, et ses trois versions, TypeScript, Peras et Rust, donnent les mêmes pixels, bit pour bit. Quatre ont tenu : le programme de 6 Ko est plus petit que le plus petit AVIF de son image à SSIM 0,95, 10 Ko ; zoomée 64 fois, une image stockée demanderait 4 452 fois plus ; chaque format avec perte gagne vu de loin ; les vérifications de débordement coûtent 2 % d’une image. Une a été réfutée : Peras la rend 1,19 fois plus vite que TypeScript, et 1,11 fois plus vite que Rust, en deçà des 1,3 fois enregistrés. Et le même programme en TypeScript se livre cinq fois plus petit que celui de Peras, dont le runtime pèse ([résultats](bench/garden/RESULTS.md))._

![Combien de fois Peras lit le flux plus vite que TypeScript, exécution après exécution, à 100 000 lignes : sur le TypeScript tel qu’on l’écrit de 1,70 à 4,04, sur le TypeScript écrit pour la vitesse de 0,96 à 2,27, chacun avec son intervalle à 95 %](docs/assets/stream-history.svg)

_**Lire un flux, exécution après exécution.** Le calcul de l’application de flux, mesuré six fois sous un même protocole enregistré avant toute mesure : 10 processus de navigateur, l’ordre des versions croisé, un intervalle à 95 % par un bootstrap hiérarchique ([décision 0015](docs/fr/decisions/0015-stream-measured.md)). Les données, le TypeScript et les seuils sont restés les mêmes ; seul le compilateur a changé, d’après des techniques publiées sur quarante ans ([décision 0016](docs/fr/decisions/0016-faster-from-the-literature.md)). À la première exécution, Peras était 0,96 fois aussi rapide que le TypeScript écrit pour la vitesse à la main. À la sixième, il est 2,01 à 2,27 fois plus rapide, et 3,36 à 4,04 fois plus rapide que le TypeScript tel qu’on l’écrit : 182 ns par ligne, contre 439. Ses appels les plus lents s’écartent encore plus que le seuil enregistré ne le permet, 1,74 fois sa médiane pour 1,5 ([résultats](bench/stream/RESULTS.md), `node scripts/bench-stream.mjs` pour le mesurer à nouveau)._

[![La source de Mnémosyne, animée : une longue conversation avec une IA ouverte de cinq façons, chacune une piste d’eau noire jusqu’à ce que sa lampe s’allume, puis la remontée dans l’historique, où seule la version qui laisse le navigateur sauter ce qui est hors de vue perd des images ; dessous, les trois verdicts tels que la page les calcule.](docs/assets/mnemosyne.fr.webp)](https://artkabis.github.io/Peras/observatory/?lang=fr#mnemosyne)

_**La source de Mnémosyne.** Une conversation de 5 000 messages ouverte par cinq pages dans Chromium (décision 0052, mesurée le 2026-12-01, 18 tours sur une machine), chaque piste le tour dont l’ouverture est la médiane de ses tours, dessinée à partir de `bench/mnemosyne/scene.json` par `scripts/mnemosyne-showcase.mjs` : l’eau noire dure tant que la page ne peut rien recevoir, chaque pierre est une longue tâche, la lampe s’allume quand le champ accepte une touche. La fenêtre ouvre en 0,13 du temps de tout tenir ; le worker de Peras ouvre dans le même temps que celui de JavaScript et lit 1,8 fois plus lentement ; les images perdues de la remontée sont celles de B seul. L’ouverture est ralentie 5 fois et la remontée montrée 4 fois plus vite, comme l’image le dit ; une image n’a pas de son : [écoutez-la dans l’observatoire](https://artkabis.github.io/Peras/observatory/?lang=fr#mnemosyne)._

### Les filtres d’image et l’audio en temps réel, face à JavaScript écrit pour la vitesse

![La caverne de Platon, animée : les mêmes ombres de marcheurs dessinées deux fois côte à côte, TypeScript tel qu’on l’écrit à gauche et Peras à droite ; le rayon du flou grandit de chaque côté jusqu’à tenir 5 à gauche et 31 à droite, les ombres de droite bien plus douces](docs/assets/cave.fr.webp)

_**La caverne de Platon.** Un flou, un redimensionnement et une conversion de couleur, pixel par pixel, sur les ombres d’un feu ([décision 0076](docs/fr/decisions/0076-platos-cave.md), mesurée le 2026-12-15, 15 tours) : le rayon que chaque version tient à soixante images par seconde. Dans Chromium, Peras tient un rayon de 31, TypeScript écrit pour la vitesse 12 et TypeScript tel qu’on l’écrit 5 ; le rayon de Peras vaut 2,6 fois celui du JavaScript rapide (2,3 à 3,5). Mesuré à nouveau dans WebKit sur un autre processeur, 15 contre 4, 3,5 fois (3,0 à 3,75) : l’avance vient des vecteurs de WebAssembly, que JavaScript n’a pas. Les images sont dessinées par les versions elles-mêmes, chaque rayon porté à celui que ses tours ont mesuré, par `scripts/scenes-showcase.mjs` ; rien n’est chronométré dans l’image ([résultats](bench/cave/RESULTS.md), [dans WebKit](bench/cave/RESULTS-webkit.md))._

![L’harmonie des sphères, animée : deux ciels de nuit se remplissent de sphères colorées, chacune une voix ; celui de gauche s’arrête à 325 voix et sa dernière sphère s’éteint, un clic ; celui de droite va jusqu’à 703](docs/assets/spheres.fr.webp)

_**L’harmonie des sphères.** Des voix d’un `AudioWorklet` ajoutées jusqu’au premier décrochage en temps réel dans Chromium ([décision 0075](docs/fr/decisions/0075-harmony-of-the-spheres.md), trois passes de sept tours, les six versions donnant les mêmes échantillons) : TypeScript tel qu’on l’écrit tient 325 voix, TypeScript écrit pour la vitesse 704, Peras 703 et le plancher écrit à la main 750. Ici Peras va aussi vite que JavaScript écrit pour la vitesse, sans avance, et la décision le dit ([résultats](bench/spheres/RESULTS.md))._

### Les bogues arrêtés

Dix-sept bogues d’applications web, chacun écrit comme on l’écrit naturellement en TypeScript et dans un module Peras managed, et le premier moment où chaque chaîne d’outils l’arrête, TypeScript à son plus strict avec les règles strictes et typées de typescript-eslint face à `perasc check`, sous Chromium ([décision 0011](docs/fr/decisions/0011-what-to-build-next.md), [résultats](bench/web-bugs/RESULTS.md)) : à la compilation, TypeScript 7 et Peras 9 ; à l’exécution, par une erreur, 1 et 6 ; en silence, un résultat faux ou un écouteur laissé actif, 8 et 1. Celui que Peras laisse passer, un alias qui change son entrée, TypeScript le laisse passer aussi. Deux cas ne sont pas des bogues dans l’un des deux : une somme au-delà de 2³¹ est exacte dans le nombre de TypeScript et arrête un `i32` de Peras à l’exécution ; un écouteur retiré par la mauvaise référence fuit en TypeScript et donne le bon résultat en Peras.

### Des applications écrites comme on écrit TypeScript

Les chiffres ci-dessus sont ceux de programmes de calcul, là où Peras est le plus fort. La décision 0046 a écrit quatre applications ordinaires d’abord en TypeScript, puis traduit chacune en Peras comme le ferait un développeur venu de TypeScript ; chacune donne le résultat de son TypeScript, construite pour la production, chronométrée dans un seul processus sur 21 tours face à un contrôle A/A, le TypeScript chronométré face à lui-même, dont les médianes sont entre 1,02 et 1,14. Face au temps de TypeScript : un calculateur d’itinéraires 0,66, plus rapide ; un registre lu depuis un CSV 1,59 ; une scène de particules 3,08 ; une liste de notes, un module managed, 5,80, après qu’un bogue de perasc qui la rendait 186 fois plus lente a été trouvé par cette mesure et corrigé (constat F124). Écrire les quatre a rencontré 115 erreurs, et quatre résultats ont changé sans aucun diagnostic avant d’être corrigés. Les causes sont mesurées, une chose retirée à la fois en gardant le même résultat : des valeurs copiées là où TypeScript les partage, un quart du temps de la scène de particules (constat F125), et les étiquettes de chaque note copiées à chaque ajout dans les notes, dont la part n’est pas encore mesurée à part ; une image écrite un octet à la fois, et un arrondi écrit avec des branches (décision 0047). Le framebuffer de la décision 0047, son arrondi en une instruction, porte la scène de particules à 2,14 et une image pleine de pixels à 1,80, montrée dans un canvas sans copie ; les copies sont la décision suivante. Ce sont Node 24 et Chromium 153 sur une seule machine, face au TypeScript tel qu’on l’écrit d’habitude, pas tel qu’un expert l’ajusterait ([décision 0046](docs/fr/decisions/0046-what-to-build-next-again.md), [décision 0047](docs/fr/decisions/0047-framebuffer.md), [résultats](bench/next/RESULTS.md), [résultats de l’image](bench/frame/RESULTS.md)).

### La donnée à l’échelle, là où Peras n’a pas tenu

Sur l’ingestion de données, un tableau de bord commercial calculé à partir d’un CSV jusqu’à 4 millions de lignes, Peras écrit simplement était plus lent que TypeScript écrit simplement à la première exécution, 0,85 à 0,88 fois sa vitesse. Trois changements du compilateur, trouvés en le profilant, l’ont porté à 1,23 à 1,26 fois à la seconde, en deçà des 2 enregistrés ; il reste huit fois plus lent que TypeScript optimisé à la main, tient plus de mémoire et livre quinze fois plus de code. Cinq des sept hypothèses enregistrées avant la mesure sont réfutées aux deux exécutions ([décision 0014](docs/fr/decisions/0014-data-at-scale.md), [résultats](bench/data/RESULTS.md)) ; l’étude dit ce que le compilateur fait ensuite. Après les décisions [0016](docs/fr/decisions/0016-faster-from-the-literature.md), [0017](docs/fr/decisions/0017-aggregating-without-copies.md) et [0020](docs/fr/decisions/0020-text-as-bytes.md), une cinquième exécution trouve Peras simple 2,52 à 3,00 fois plus rapide que TypeScript simple, au-delà des 2 enregistrés, et son pic de mémoire à 0,23 fois celui de TypeScript simple, quand la moitié était enregistrée. Le TypeScript optimisé reste 2,8 à 3,6 fois plus rapide que lui, surtout grâce à ce qu’il sait des données ; quatre hypothèses sur sept restent réfutées. Chaque bogue, friction et erreur de méthode trouvé en chemin est consigné dans [les constats](docs/fr/findings.md).

### La mémoire : les arènes, mesurées et non retenues

![Les lucioles, animées : dix mille points de lumière qui dérivent sur un étang sombre, en grappes et seuls, sur une grille pâle de 64 par 64 cases ; une à la fois, vue à travers une loupe quatre fois plus grande, tisse des fils de lumière vers ses voisines, puis les lâche ; dessous, deux graphiques en barres. Le temps d’une image face à a0 : a1 0,938, a1b 0,929, a2 1,192, a3 1,078. La mémoire à la fin face à a0, plafond à 1,10 : a1 0,923, a1b 2,231, a2 1,154, a3 1,077.](docs/assets/fireflies.fr.webp)

_**Les lucioles.** Dix mille lucioles sur un étang, qui bougent comme la charge les fait bouger, chacune aussi brillante que les voisines qu’elle rassemble à cette image, de 2 à 43. À chaque image la grille est reconstruite, et chaque luciole rassemble les indices de ses voisines, les lit, puis les oublie ; une à la fois, vue à travers une loupe quatre fois plus grande, le fait en fils de lumière : dix mille courtes listes faites et rendues à chaque image, les valeurs temporaires qu’une arène doit rendre d’un coup ([décision 0043](docs/fr/decisions/0043-arenas.md)). Mesurées sous un protocole enregistré avant toute mesure, chaque option dans un seul processus, 21 tours : une arène écrite à la main, a1, dessine une image en 0,938 fois le temps d’aujourd’hui, et une qui grandit à la demande, a1b, en 0,929 ; mais a1b garde 2,23 fois la mémoire, au-dessus des 1,10 permis, a1 coûte à un petit programme cinq fois sa mémoire, et l’arène placée par le compilateur, a2, est 1,19 fois plus lente. Aucune option n’a tenu les critères, et l’allocateur d’aujourd’hui reste ([résultats](bench/arena/RESULTS.md) ; `node scripts/fireflies-showcase.mjs` la redessine, après avoir vérifié que ses lucioles donnent ce que donne la charge, au bit près ; seul leur scintillement est un ornement)._

### Les copies qu’aucune lecture ne voit : une valeur sortie d’une table et remise

`let list = grid.get(key).unwrapOr([]); list.push(i); grid.set(key, list);` copiait la liste au `get` et libérait l’ancienne au `set`, là où TypeScript la change sur place (constat F125). Là où rien ne nomme la table ni la clé entre les deux et où rien ne sort, le compilateur prend désormais la valeur et la remet, sans rien copier ni libérer, et ce qu’écrit un utilisateur ne change pas. Mesuré sous un protocole enregistré avant tout prototype, 21 tours dans un seul processus : la scène de particules de la décision 0047 en **0,705** de son temps d’avant, son contrôle A/A à 0,985, et ses autres versions en 0,72 à 0,78 ; le tableau de bord commercial en 0,940, dans son bruit. Une méthode `m.take(k)`, l’autre option, était plus lente, 1,21 et 1,13 fois, et n’a pas été retenue ([décision 0050](docs/fr/decisions/0050-taken-and-put-back.md), [résultats](bench/putback/RESULTS.md)).

## État

- Version 0.6.0, son chiffre du milieu les phases faites de la feuille de route ([décision 0063](docs/fr/decisions/0063-versions.md)), six des sept de la [feuille de route](docs/fr/reference/roadmap.md) ; celle qui reste ouverte est la phase 3, la bibliothèque standard ; la phase 6, le graphisme et la performance, faite ; la phase 5, modules et paquets, faite, un paquet installé depuis npm et importé par son nom ([décision 0073](docs/fr/decisions/0073-packages.md)) ; la phase 7, l’outillage, faite ([journal des modifications](CHANGELOG.fr.md), [ce qui est compilé aujourd’hui](docs/fr/reference/status.md)).
- `perasc` vérifie la syntaxe, les noms, les types et la possession d’une source, et la compile en WebAssembly sans toolchain Rust : tous les types entiers et flottants, écrits comme JavaScript les écrit, structures, énumérations et `match`, options rétrécies par un test comme en TypeScript, à travers `&&`, `||` et `!`, et résultats, génériques, méthodes et interfaces, tableaux et chaînes avec leurs méthodes, fonctions comme valeurs et fermetures, chaînes gabarits, `Map` et `Set`, variables de module, imports entre fichiers `.peras`, les méthodes d’un type et les structures et énumérations génériques passant avec lui, valeurs partagées par un compteur, `Rc<T>`, durées et instants, `Math` tel que JavaScript l’écrit, le JSON lu dans un type et écrit ([décision 0067](docs/fr/decisions/0067-json-in-owned-modules.md)), des vecteurs écrits à la main, `f32x4`, `i32x4`, `f64x2` ([décision 0078](docs/fr/decisions/0078-vectors-written-by-hand.md)), et des boucles `parallel for` sur tous les cœurs avec `--threads on`.
- Chaque bloc de mémoire est libéré par le compilateur, vérifié par un vérificateur, avec un allocateur de débogage en développement et TLSF en production.
- `vite-plugin-peras` exécute les modules dans le navigateur.
- Les modules `.apeiron` se compilent en JavaScript, avec `async` et `await`, et appellent les modules `.peras` ([modules managed](docs/fr/guide/managed.md)), avec une partie typée du navigateur : le DOM, les événements, `fetch`, les minuteurs et le stockage ([référence du navigateur](docs/fr/reference/browser.md)), et le JSON lu dans une valeur typée ou écrit depuis elle.
- Les tests s’écrivent en Peras, dans des blocs `test` exécutés par Vitest ; `perasc fmt` formate chaque fichier de la même façon ; `perasc serve` répond aux requêtes d’un éditeur, pour le serveur de langage et l’extension VS Code, qui sont à part ([éditeurs](docs/fr/guide/editors.md)).
- Les arènes et les pools ont été mesurés et pas gardés : leur sûreté coûte plus que les règles ne le permettent ([décisions 0043](docs/fr/decisions/0043-arenas.md) et [0044](docs/fr/decisions/0044-pools.md)).
- Une valeur lue dans une table puis remise à la même clé est prise plutôt que copiée ([décision 0050](docs/fr/decisions/0050-taken-and-put-back.md)).
- Une heure d’une scène, 216 000 images, laisse la mémoire et la vitesse de TLSF là où elles étaient après dix secondes ([l’exécution](bench/arena/LONG.md), constat M045).
- Ensuite : la décision en cours, les chaînes courtes tenues sans bloc ([0070](docs/fr/decisions/0070-short-strings-without-a-block.md)) ; puis ce qui reste de la phase 3, la bibliothèque standard : ses nombres sont faits ([0085](docs/fr/decisions/0085-constants-and-seeded-random.md)), le texte et ses octets aussi ([0086](docs/fr/decisions/0086-text-and-its-bytes.md)), lus sans copie dans les modules gérés depuis la [0087](docs/fr/decisions/0087-bytes-read-in-managed-modules.md), les tableaux se remplissent d’un coup et une flèche peut prendre l’indice ([0088](docs/fr/decisions/0088-ranges-filled-arrays-and-the-index.md)), un tableau est une file qui reste rapide ([0089](docs/fr/decisions/0089-a-queue.md)), les dates et les fuseaux sont un paquet ([0090](docs/fr/decisions/0090-dates-and-time-zones.md)), les itérateurs ensuite. Un module géré importe aussi un paquet par son nom ([0091](docs/fr/decisions/0091-packages-in-managed-modules.md)). La phase 6 est faite : les vecteurs écrits à la main ([guide](docs/fr/guide/vectors.md)), la règle `@frame` ([guide](docs/fr/guide/frame.md)), et les données envoyées à WebGPU sans rien ajouter ([0084](docs/fr/decisions/0084-a-bridge-to-webgpu.md), [guide](docs/fr/guide/webgpu.md)). Les appels dans les boucles chaudes ont été mesurés et rien n’a été gardé ([0051](docs/fr/decisions/0051-calls-in-hot-loops.md)) ; ce qui manque encore à un développeur venu de TypeScript est demandé au compilateur par `node scripts/gaps.mjs`.

## Piliers

1. **Rasterisation** : framebuffers typés partagés avec le Canvas sans copie.
2. **Mémoire** : propriété unique, libération déterministe, aucune allocation dans une boucle de rendu.
3. **Syntaxe accessible** : un développeur TypeScript est productif en une journée.

Chaque diagnostic bloque le build et explique la cause, l'historique de la valeur et la correction, en anglais ou en français.

## Documentation

Le site, avec recherche, en français et en anglais : **<https://artkabis.github.io/Peras/>**, construit depuis `docs/` à chaque push sur `main`. Pour une première décision : [Peras pour les décideurs](docs/fr/guide/overview.md).

- [Guide](docs/fr/guide/introduction.md), du premier programme à l’échange avec JavaScript
- [Référence](docs/fr/reference/status.md) : état, types, opérateurs, méthodes, mots-clés, CLI, [feuille de route](docs/fr/reference/roadmap.md)
- [Codes d’erreur](docs/fr/errors/index.md), chacun avec sa cause et sa correction
- Décisions, chacune avec son protocole, ses mesures et ce qui n’a pas été retenu :
  - Fondations : [0001 backend WebAssembly](docs/fr/decisions/0001-webassembly-backend.md), [0002 allocateur TLSF](docs/fr/decisions/0002-tlsf-allocator.md), [0003 un runtime prouvé à la compilation](docs/fr/decisions/0003-runtime-proved-at-compile-time.md), [0004 du texte sans allocation](docs/fr/decisions/0004-strings-without-allocation.md), [0005 tables et ensembles](docs/fr/decisions/0005-maps-and-sets.md), [0006 licences](docs/fr/decisions/0006-licensing.md), [0060 une licence permissive, `MIT OR Apache-2.0` (amende la 0006)](docs/fr/decisions/0060-a-permissive-licence.md), [0061 une extension VS Code ouverte, protocole](docs/fr/decisions/0061-an-open-editor-extension.md), [0062 distribuer `perasc` par npm, protocole](docs/fr/decisions/0062-perasc-through-npm.md), [0063 des versions qui suivent la feuille de route](docs/fr/decisions/0063-versions.md), [0073 les paquets, npm comme registre](docs/fr/decisions/0073-packages.md), [0007 threads sur mémoire partagée](docs/fr/decisions/0007-threads-over-shared-memory.md), [0008 le mode managed](docs/fr/decisions/0008-managed-mode.md), [0009 le navigateur et les ressources](docs/fr/decisions/0009-browser-and-resources.md), [0010 appeler JavaScript](docs/fr/decisions/0010-calling-javascript.md)
  - Scènes mesurées et que construire ensuite : [0011 que construire ensuite, décidé par la mesure](docs/fr/decisions/0011-what-to-build-next.md), [0012 le coût sur la machine, mesuré à chaque étape](docs/fr/decisions/0012-cost-on-the-machine.md), [0013 le jardin d’Apeiron, une scène procédurale mesurée](docs/fr/decisions/0013-garden-of-apeiron.md), [0014 la donnée à l’échelle, agrégée dans le navigateur (protocole)](docs/fr/decisions/0014-data-at-scale.md), [0015 l’application de flux, mesurée](docs/fr/decisions/0015-stream-measured.md), [0029 le bassin aux mille lanternes, une scène en 3D mesurée](docs/fr/decisions/0029-pond-of-lanterns.md), [0046 que construire ensuite, mesuré de nouveau](docs/fr/decisions/0046-what-to-build-next-again.md)
  - Un compilateur plus rapide : [0016 rendre le compilateur plus rapide, d’après ce qui a été mesuré et ce qui est publié](docs/fr/decisions/0016-faster-from-the-literature.md), [0017 agréger sans copies](docs/fr/decisions/0017-aggregating-without-copies.md), [0018 les grandes tables](docs/fr/decisions/0018-large-maps.md), [0019 lire les champs d’une ligne](docs/fr/decisions/0019-reading-fields.md), [0020 le texte donné en octets](docs/fr/decisions/0020-text-as-bytes.md), [0036 les petites fonctions insérées, les invariants sortis des branches](docs/fr/decisions/0036-inlining-and-invariants.md), [0037 comment un module managed vérifie ses indices](docs/fr/decisions/0037-index-checks-in-managed-modules.md), [0047 un framebuffer de pixels](docs/fr/decisions/0047-framebuffer.md), [0048 des choix sans branche, et les petites fonctions qui rendent une structure (rien de retenu)](docs/fr/decisions/0048-choices-and-small-structures.md), [0049 les vérifications hors des boucles chaudes (rien de retenu)](docs/fr/decisions/0049-checks-out-of-hot-loops.md), [0050 une valeur sortie d’une table et remise (t1 choisie)](docs/fr/decisions/0050-taken-and-put-back.md), [0051 les appels dans les boucles chaudes (rien de retenu)](docs/fr/decisions/0051-calls-in-hot-loops.md), [0064 les petites fonctions inlinées, dans des bornes (n0 reste)](docs/fr/decisions/0064-bounded-inlining.md), [0065 les chaînes à travers le mur entre JavaScript et WebAssembly (s3b choisie)](docs/fr/decisions/0065-strings-across-the-wall.md), [0066 les chaînes lues là où elles sont, par les fonctions intégrées du moteur (s3b reste)](docs/fr/decisions/0066-strings-read-in-place.md), [0067 le JSON dans les modules owned (protocole)](docs/fr/decisions/0067-json-in-owned-modules.md), [0068 les chaînes courtes rendues sans `TextDecoder` (s3b reste)](docs/fr/decisions/0068-short-strings-given-back.md), [0069 une valeur lue dans une table, prêtée plutôt que copiée (l2a entre)](docs/fr/decisions/0069-values-lent-from-a-map.md), [0070 les chaînes courtes tenues sans bloc du tas (planchers passés)](docs/fr/decisions/0070-short-strings-without-a-block.md)
  - À côté de JavaScript : [0052 latence, mémoire dans la durée, fils (protocole)](docs/fr/decisions/0052-beside-javascript.md), [0053 parmi les langages qui compilent vers WebAssembly (protocole)](docs/fr/decisions/0053-among-webassembly-languages.md), [0054 la méthode des bancs (choisie, à construire)](docs/fr/decisions/0054-method-of-the-benchmarks.md), [0055 la méthode des tests (protocole)](docs/fr/decisions/0055-method-of-the-tests.md), [0056 les caractères d’une chaîne (mesurée, aucune retenue)](docs/fr/decisions/0056-characters-of-a-string.md), [0058 un module dans un worker (choisie : chaque chargeur garde ses messages)](docs/fr/decisions/0058-a-module-in-a-worker.md), [0075 l’harmonie des sphères, l’audio en temps réel dans un AudioWorklet (mesurée : aussi rapide que le JavaScript écrit pour la vitesse, sans avance)](docs/fr/decisions/0075-harmony-of-the-spheres.md), [0076 la caverne de Platon, des filtres d’image à côté de JavaScript (mesurée dans Chromium et WebKit : un flou 2,6 et 3,5 fois plus large à soixante images par seconde que du JavaScript écrit pour la vitesse)](docs/fr/decisions/0076-platos-cave.md)
  - Le langage : [0021 les phases 4 et 5, et les lacunes du langage (plan)](docs/fr/decisions/0021-phases-4-and-5.md), [0022 des modules owned qui s’importent](docs/fr/decisions/0022-owned-modules.md), [0059 les génériques et les méthodes entre fichiers (étapes (a), b1 et b2 installées : méthodes, structures génériques, avec un type du fichier qui importe aussi)](docs/fr/decisions/0059-generics-and-methods-across-files.md), [0023 les variables de module dans les modules owned](docs/fr/decisions/0023-module-variables.md), [0024 tous les types entiers compilés dans les modules owned](docs/fr/decisions/0024-integer-types.md), [0025 champs déplacés et fonctions comme valeurs](docs/fr/decisions/0025-moved-fields-and-function-values.md), [0026 les fermetures](docs/fr/decisions/0026-closures.md), [0027 les fermetures sur le tas](docs/fr/decisions/0027-closures-over-the-heap.md), [0028 prendre une valeur ou partir, et quand un déplacement a lieu](docs/fr/decisions/0028-options-and-moves.md), [0030 des nombres écrits comme JavaScript les écrit](docs/fr/decisions/0030-numeric-literals.md), [0031 des boucles parallèles qui peuvent dessiner une image](docs/fr/decisions/0031-useful-parallel-loops.md), [0032 les valeurs partagées, `Rc<T>`](docs/fr/decisions/0032-shared-values.md), [0033 les valeurs partagées dans un module managed](docs/fr/decisions/0033-shared-values-in-managed-modules.md), [0034 la division entière, telle qu’un utilisateur venu de JavaScript la rencontre](docs/fr/decisions/0034-integer-division.md), [0035 `Math` tel que JavaScript l’écrit](docs/fr/decisions/0035-math-as-javascript-writes-it.md), [0038 JSON](docs/fr/decisions/0038-json.md), [0039 durées et instants](docs/fr/decisions/0039-durations-and-instants.md), [0045 restreindre une option à travers `&&`, `||` et `!`](docs/fr/decisions/0045-narrowing.md), [0074 `padStart` sur les chaînes (p3 atterrie, un complément écrit droit dans le gabarit, acceptée par le propriétaire)](docs/fr/decisions/0074-padstart.md), [0077 des structures partagées ou copiées dans un module géré : s2, un type jamais changé partagé, A1 à 1,08 fois TypeScript](docs/fr/decisions/0077-structures-shared-or-copied.md), [0078 des vecteurs écrits à la main : v1b atterrie, un produit scalaire à 0,345 de la boucle](docs/fr/decisions/0078-vectors-written-by-hand.md), [0079 `>>>`, le décalage non signé : u1, un `u32` comme TypeScript le lit](docs/fr/decisions/0079-unsigned-shift.md), [0080 des modules gérés qui s’importent entre eux : m1, chaque fichier son propre module ES, aussi rapide qu’un seul fichier](docs/fr/decisions/0080-managed-modules-that-import-each-other.md), [0081 la règle `@frame` : f2, prouvée sur l’IR, les noyaux du jeu acceptés](docs/fr/decisions/0081-the-frame-rule.md), [0082 les tableaux qu’un module garde : c2, une variable de module tient un tableau, 0,0015 du temps de la copie](docs/fr/decisions/0082-arrays-a-module-keeps.md), [0083 la mémoire en flux par proximité : la règle du jeu reste, un score de proximité échouant sur des marches au hasard](docs/fr/decisions/0083-memory-streamed-by-proximity.md), [0084 un pont vers WebGPU (protocole)](docs/fr/decisions/0084-a-bridge-to-webgpu.md)
  - Outils : [0040 des tests écrits en Peras](docs/fr/decisions/0040-tests.md), [0041 un formateur](docs/fr/decisions/0041-formatter.md), [0042 des requêtes pour les outils](docs/fr/decisions/0042-queries.md), [0057 les requêtes par MCP, pour les agents (mesurée, non retenue)](docs/fr/decisions/0057-mcp.md), [0071 `create-peras`, un projet en une commande (c1 entre)](docs/fr/decisions/0071-create-peras.md), [0072 un bac à sable, le compilateur dans la page (w2 entre)](docs/fr/decisions/0072-playground.md)
  - La mémoire, mesurée et non retenue : [0043 les arènes, mesurées et non retenues](docs/fr/decisions/0043-arenas.md), [0044 les pools, mesurés et pas gardés](docs/fr/decisions/0044-pools.md)
- [La recherche derrière Peras](docs/fr/research.md), chaque choix avec les travaux publiés sur lesquels il repose
- [Bancs d’essai](bench/README.fr.md), ce qu’ils mesurent et ce qu’ils ne mesurent pas
- [Spec du langage](docs/fr/spec.md), [architecture](docs/fr/architecture.md), [plan de démarrage du compilateur](docs/fr/kickoff-plan.md)

## Organisation du dépôt

| Chemin                       | Contenu                                              |
| ---------------------------- | ---------------------------------------------------- |
| `crates/perasc-syntax`       | Lexer, parser, AST                                   |
| `crates/perasc-diag`         | Diagnostics, codes d'erreur, messages EN/FR          |
| `crates/perasc-check`        | Noms, types, ownership, ressources, budget de pile   |
| `crates/perasc-ir`           | IR typée partagée par les deux backends              |
| `crates/perasc-codegen-rs`   | `.peras` → Rust → WASM                               |
| `crates/perasc-codegen-wasm` | `.peras` → WASM, en direct, sans toolchain Rust      |
| `crates/perasc-codegen-js`   | `.apeiron` → JavaScript                              |
| `crates/perasc-driver`       | Pipeline et orchestration du build                   |
| `crates/perasc-runtime`      | Runtime WebAssembly : allocateurs, chaînes, tableaux |
| `crates/perasc`              | Interface en ligne de commande                       |
| `packages/vite-plugin-peras` | Plugin Vite                                          |
| `packages/vitest-peras`      | Adaptateur Vitest                                    |
| `packages/create-peras`      | Création de projet                                   |
| `examples/fib`               | `fib` en Peras, exécuté dans le navigateur via Vite  |
| `std/`                       | Bibliothèque standard, écrite en Peras               |
| `tests/ui/`                  | Fichiers source et leurs diagnostics attendus        |
| `docs/en`, `docs/fr`         | Documentation, anglais d'abord                       |

## Démarrer

Prérequis : [rustup](https://rustup.rs), Node 26 LTS (26.13.0+), pnpm 12+.

```sh
# Rust : rustup installe le toolchain épinglé dans rust-toolchain.toml
cargo test --workspace
cargo run -p perasc -- --version

# Vérifier des sources : chaque erreur avec extrait, cause et correction (--lang en|fr, --json)
cargo run -p perasc -- check crates/perasc/tests/fixtures/demo.peras --lang fr
cargo run -p perasc -- explain E0007 --lang fr

# JS : une fois, installe les dernières dépendances de dev stables et mûres (publiées depuis plus de 24 h), les audite et lance tous les contrôles
pnpm run bootstrap
```

Avant le premier push, commite le `pnpm-lock.yaml` créé par le bootstrap : la CI l'installe en mode figé.

## Exécuter Peras dans le navigateur

```sh
cargo build --release -p perasc
pnpm --filter peras-example-fib dev
```

`examples/fib/src/main.ts` importe `fib` depuis `fib.peras` comme n’importe quel module. `vite-plugin-peras` le compile avec le backend direct de `perasc` : en développement, le WebAssembly est intégré au module, et `vite build` l’émet comme un fichier à empreinte, compilé pendant son téléchargement. Une erreur dans la source s’affiche dans l’overlay de Vite avec son extrait, sa cause et sa correction, et fait échouer `vite build`. Le plugin écrit aussi `fib.d.peras.ts` à côté de la source, pour que TypeScript connaisse les vraies signatures (avec `allowArbitraryExtensions`).

```ts
// vite.config.ts
import peras from "vite-plugin-peras";

export default { plugins: [peras({ perasc: "chemin/vers/perasc", lang: "fr" })] };
```

`pnpm run e2e` construit l’exemple, l’ouvre dans un Chromium sans interface sur le serveur de développement et sur le build de production, et vérifie que l’overlay affiche les erreurs. Il faut `target/release/perasc` et un Chromium : `pnpm exec playwright install chromium`, ou `PERAS_CHROMIUM` pointant vers un Chromium installé.

## Contribuer

Voir [CONTRIBUTING.fr.md](CONTRIBUTING.fr.md). En bref : anglais d'abord, puis français dans la même pull request ; aucun avertissement, aucun `unsafe`, aucune CVE connue.

## Licence

Peras est un logiciel libre sous licence [MIT](LICENSE-MIT) ou [Apache 2.0](LICENSE-APACHE), au choix, comme Rust : utilisez-le, modifiez-le et livrez-le, dans des produits ouverts ou fermés, en gardant la notice. Les programmes que vous compilez avec Peras vous appartiennent. Les exemples de code de la documentation et de `examples/` sont sous 0BSD. Les outils qui étudient une application, son usage des ressources et ses fuites, sont séparés et propriétaires. Pourquoi : [décision 0060](docs/fr/decisions/0060-a-permissive-licence.md), qui amende la [décision 0006](docs/fr/decisions/0006-licensing.md).

Copyright © 2026 Artkabis et les contributeurs de Peras.
