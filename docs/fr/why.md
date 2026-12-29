# Pourquoi Peras

_Original anglais : [../en/why.md](../en/why.md)._

Peras, c’est la syntaxe de TypeScript compilée avec une rigueur que TypeScript n’a pas : des modules qui tournent en WebAssembly avec une mémoire exacte, ou en JavaScript vérifié plus strictement. Cette page dit où c’est meilleur, chaque chiffre mesuré du 10 au 30 novembre 2026, et à mesurer de nouveau ([constat M110](findings.md)), sous un protocole enregistré avant la mesure, lu dans son fichier de résultats, et montré avec le rival face auquel il a été mesuré et sa limite. Là où Peras n’est pas encore meilleur est traité de même, dans l’[observatoire](observatory.md) et les [constats](findings.md).

## Là où il gagne, mesuré

<!-- why:start: generated from the results files by `node examples/observatory/why.mts`; do not edit by hand -->

<!-- prettier-ignore-start -->

_Mesuré le 29 décembre 2026, la médiane de 3 passages ; entre parenthèses, leur étendue là où elle dépasse 10 %, et la même mesure en novembre 2026, gardée à côté de chaque fichier de résultats._

- **Calcule avec moins de temps processeur** : le zoom du jardin, **6,7 fois moins** de temps processeur (6,0 à 6,9 selon le passage ; 8,5 en novembre).  
  _Face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, 1,19 fois son temps_ ([résultats](../../bench/candle/RESULTS.md)).
- **Bat le JavaScript écrit par un expert** : un hachage **5,5 fois plus rapide**, une image en gris **1,5 fois** (5,4 à 5,5 et 1,4 à 2,0 selon le passage ; 5,4 et 3,9 en novembre).  
  _Sous Chromium, face au JavaScript le plus rapide mesuré ; sur des appels brefs, 1,39 fois son temps_ ([résultats](../../bench/browser/RESULTS.md)).
- **Lit un flux et anime plus vite** : un flux CSV **4,0 fois plus rapide**, 1 500 000 particules **5,6 fois** (4,0 à 4,2 et 5,4 à 7,1 selon le passage ; 4,0 et 6,0 en novembre).  
  _Face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, 2,3 et 1,5 (1,4 à 2,8) fois_ ([résultats](../../bench/stream/RESULTS.md), [résultats](../../bench/demo/RESULTS.md)).
- **Tient moins de mémoire sur les données** : un tableau de bord sur 4 000 000 lignes, **0,23 de la mémoire** à son pic, **2,64 fois la vitesse** (0,23 et 2,52 en novembre).  
  _Face au TypeScript écrit simplement ; le TypeScript optimisé à la main est 3,4 (3,4 à 4,0) fois plus rapide, et Peras livre 14,3 fois les octets_ ([résultats](../../bench/data/RESULTS.md)).
- **Utilise tous les cœurs en deux lignes** : une image pleine sur quatre cœurs, **1,3 fois plus rapide** que TypeScript, avec `parallel for` (1,3 à 1,8 selon le passage ; 1,5 en novembre).  
  _Face à TypeScript sur un fil ; face à TypeScript réparti à la main entre des Web Workers, environ 25 lignes, 0,97 de son temps (0,90 à 1,06)_ ([résultats](../../bench/frame/PARALLEL.md)).
- **Arrête les bogues que TypeScript laisse passer** : sur 17 bogues d’applications web, **1 silencieux** là où TypeScript en laisse 8 ; écouteurs et minuteurs oubliés arrêtés à la compilation (de même en novembre).  
  _Face à TypeScript à son plus strict avec typescript-eslint ; arrêtés à la compilation 9 contre 7, à l’exécution 6 contre 1_ ([résultats](../../bench/web-bugs/RESULTS.md)).

<!-- prettier-ignore-end -->

<!-- why:end -->

Le tableau est écrit à partir des fichiers de résultats par `node examples/observatory/why.mts`, et un test échoue quand il ne dit plus ce qu’ils disent : quand une décision change un résultat, cette page change avec lui.

## Les bogues qu’il arrête et que TypeScript laisse passer

Un écouteur que rien ne retire continue d’écouter après que sa vue a disparu : en TypeScript, il compile, tourne, et compte chaque clic deux fois à partir de la deuxième vue. En Peras, un écouteur est une ressource, possédée par une variable et libérée avec elle, et une ressource que rien ne possède est une erreur avant que le programme ne tourne :

```text
error[E0245]: this resource is released as soon as it is made
   --> bench/web-bugs/w02-listener-not-removed.apeiron:10:3
    |
 10 |   button.on("click", (e) => clicked(e));
    |   ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ made here, kept by nothing
    |
    = fix: keep it in a variable, `const listener = …`, add it to a `Group`, or return it
```

Un temps n’est pas un nombre nu. `Instant.now() - started > timeout`, avec `timeout` un nombre, compile en TypeScript quelle que soit l’unité voulue pour `timeout` ; en Peras, c’est une erreur qui nomme la correction :

```text
error[E0210]: a number is not a `Duration`: it says no unit
  --> time.apeiron:2:36
   |
 2 |   return Instant.now() - started > timeout;
   |                                    ^^^^^^^ a number, in no unit
   |
   = fix: say its unit: `Duration.ms(timeout)`, or `Duration.seconds`, `Duration.minutes`, `Duration.hours`
```

Ce qui vient de JavaScript est vérifié là où il passe : une bibliothèque qui rend la chaîne `"42"` là où un nombre est déclaré, un identifiant au-delà de 2⁵³ qui a perdu son dernier chiffre, un objet JSON auquel il manque un champ. TypeScript fait confiance à ses déclarations et donne un résultat faux en silence ; Peras s’arrête à la frontière et dit quel appel a rendu quoi ([les dix-sept bogues](../../bench/web-bugs/RESULTS.md), [décision 0011](decisions/0011-what-to-build-next.md)).

## Pour qui Peras est fait aujourd’hui

- **Le code où le calcul est critique** : les images et les pixels, la simulation et la physique, les flux et les tables de données, et le travail de tous les cœurs avec `parallel for`. C’est de là que vient le tableau ci-dessus.
- **Les applications où une fuite ou une valeur du mauvais type coûte cher** : les pages qui vivent longtemps, les tableaux de bord, les outils qui tournent des heures, le code qui parle à des bibliothèques qu’il ne contrôle pas.
- **Pas encore, pour une interface ordinaire sur un fil** : de quatre applications traduites du TypeScript tel qu’on l’écrit ([décision 0046](decisions/0046-what-to-build-next-again.md)), mesurées le 29 décembre 2026, un calculateur d’itinéraires prend 0,64 de son temps, une liste de notes 1,05 (5,80 en novembre), un registre 1,53 et une scène de particules 2,42 ; [ce que le compilateur a gagné](../../README.fr.md#ce-que-le-compilateur-a-gagné-version-par-version) dit où il reste de la vitesse à gagner. Un module Peras livre plus d’octets que le même TypeScript.

L’énergie n’est pas mesurée directement : le temps qu’un cœur est tenu occupé l’est, sa mesure la plus proche ici ([décision 0012](decisions/0012-cost-on-the-machine.md)).
