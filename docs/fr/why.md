# Pourquoi Peras

_Original anglais : [../en/why.md](../en/why.md)._

Peras, c’est la syntaxe de TypeScript compilée avec une rigueur que TypeScript n’a pas : des modules qui tournent en WebAssembly avec une mémoire exacte, ou en JavaScript vérifié plus strictement. Cette page dit où c’est meilleur, chaque chiffre mesuré du 10 au 30 novembre 2026, et à mesurer de nouveau ([constat M110](findings.md)), sous un protocole enregistré avant la mesure, lu dans son fichier de résultats, et montré avec le rival face auquel il a été mesuré et sa limite. Là où Peras n’est pas encore meilleur est traité de même, dans l’[observatoire](observatory.md) et les [constats](findings.md).

## Là où il gagne, mesuré

<!-- why:start: generated from the results files by `node examples/observatory/why.mts`; do not edit by hand -->

<!-- prettier-ignore-start -->

- **Calcule avec moins de temps processeur** : le zoom du jardin, **8,5 fois moins** de temps processeur.  
  _Face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, 0,95 de son temps_ ([résultats](../../bench/candle/RESULTS.md)).
- **Bat le JavaScript écrit par un expert** : un hachage **5,4 fois plus rapide**, une image en gris **3,9 fois**.  
  _Sous Chromium, face au JavaScript le plus rapide mesuré ; derrière lui sur les appels, 1,49 fois son temps_ ([résultats](../../bench/browser/RESULTS.md)).
- **Lit un flux et anime plus vite** : un flux CSV **4,0 fois plus rapide**, 1 500 000 particules **6,0 fois**.  
  _Face au TypeScript tel qu’on l’écrit ; face au TypeScript optimisé à la main, 2,3 et 1,4 fois_ ([résultats](../../bench/stream/RESULTS.md), [résultats](../../bench/demo/RESULTS.md)).
- **Tient moins de mémoire sur les données** : un tableau de bord sur 4 000 000 lignes, **0,23 de la mémoire** à son pic, **2,52 fois la vitesse**.  
  _Face au TypeScript écrit simplement ; le TypeScript optimisé à la main est 3,6 fois plus rapide, et Peras livre 12,9 fois les octets_ ([résultats](../../bench/data/RESULTS.md)).
- **Utilise tous les cœurs en deux lignes** : une image pleine sur quatre cœurs, **1,5 fois plus rapide** que TypeScript, avec `parallel for`.  
  _Face à TypeScript sur un fil ; TypeScript réparti à la main entre des Web Workers, environ 25 lignes, reste 1,17 fois plus rapide_ ([résultats](../../bench/frame/PARALLEL.md)).
- **Arrête les bogues que TypeScript laisse passer** : sur 17 bogues d’applications web, **1 silencieux** là où TypeScript en laisse 8 ; écouteurs et minuteurs oubliés arrêtés à la compilation.  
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
- **Pas encore, pour une interface ordinaire sur un fil** : les applications traduites du TypeScript tel qu’on l’écrit sont aujourd’hui derrière lui, de 1,59 à 5,80 fois son temps ([décision 0046](decisions/0046-what-to-build-next-again.md)) ; les causes sont mesurées, et ce sont les décisions en cours ([0049](decisions/0049-checks-out-of-hot-loops.md), puis les copies). Un module Peras livre plus d’octets que le même TypeScript.

L’énergie n’est pas mesurée directement : le temps qu’un cœur est tenu occupé l’est, sa mesure la plus proche ici ([décision 0012](decisions/0012-cost-on-the-machine.md)).
