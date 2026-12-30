# 0096 : Ce qu’une version peut changer

_Version anglaise, qui fait foi : [../../en/decisions/0096-what-a-version-may-change.md](../../en/decisions/0096-what-a-version-may-change.md)._

_Statut : décidée le 2026-12-30, sur la parole du propriétaire pour la phase 8 (« Go ») ; en vigueur à partir de la 0.8.0, la première version à être publiée. Elle amende la [décision 0063](0063-versions.md), dont le point 5 laissait cette politique à la 1.0._

## Contexte

La [feuille de route](../reference/roadmap.md#avant-dutiliser-peras-en-production) demande une politique « disant ce qui peut changer entre deux versions » avant tout utilisateur extérieur, et une première publication sur npm amène ces utilisateurs. Le propriétaire a demandé le 2026-12-30 s’il ne manquait pas encore quelque chose avant elle ([idée I140](../ideas.md)). Deux choses ont été trouvées en répondant :

- La décision 0063 ne laisse qu’au nombre du milieu le droit de casser un programme, et lui fait compter les phases faites de la feuille de route. Les sept l’étaient : aucune version après la 0.7 n’aurait pu porter un changement qui en casse un.
- Ce qu’une version suivante ne pourrait changer qu’en cassant des programmes a été cherché dans le compilateur ce jour-là. Un programme peut nommer sa propre structure `Duration` ou `Map`, ou sa propre fonction `print` : la sienne passe avant celle du langage, un nouveau nom du langage ne casse donc rien. Les types du langage ne reçoivent aucune méthode d’un programme (`E0234`), une nouvelle méthode ne casse donc rien non plus. Mais `yield`, `switch` ou `new` pouvaient nommer une variable, et un mot ajouté plus tard au langage aurait cassé ce programme.

Ce que d’autres promettent, tel que les résultats d’une recherche l’ont donné le 2026-12-30 : Go garde compilable tout programme de Go 1, sauf pour la sécurité, les bugs et ce que sa spécification laisse indéfini, et ne promet rien sur la vitesse ([Go 1 and the Future of Go Programs](https://go.dev/doc/go1compat)) ; Rust ne laisse une version mineure casser un programme que pour corriger un bug du compilateur ou un trou de ses types ([RFC 1122](https://rust-lang.github.io/rfcs/1122-language-semver.html)).

Une politique est au propriétaire de choisir, comme les décisions 0060 et 0063 : rien ici n’a été mesuré, sinon ce que le compilateur accepte.

## Décision

1. **Ce qui est tenu.** De la `0.8.0` à la dernière `0.8.x`, et dans chaque nombre du milieu après elle, un programme qui compile continue de compiler et donne les mêmes résultats. Cela couvre :
   - le code source, `.peras` et `.apeiron`, tel que la [référence](../reference/types.md) et le [guide](../guide/getting-started.md) décrivent le langage ;
   - ce qu’un module construit montre à JavaScript : les noms qu’il exporte, leurs types dans le `.d.ts`, la façon dont chaque valeur traverse ;
   - la commande : les noms de ses commandes et de ses options, ses codes de sortie, les champs de `--json` ;
   - le code de chaque erreur, jamais repris pour une autre ;
   - les options de `vite-plugin-peras` et de `vitest-peras`, et les moteurs et versions que chaque paquet dit accepter.
2. **Ce qui n’est pas tenu** : les octets d’un module, sa vitesse et sa mémoire ; les mots d’un message et l’ordre de deux d’entre eux ; les noms qui commencent par `__peras` ou `PERAS_` ; le backend `rust` ; un `.wasm` et un `.js` pris de deux constructions différentes.
3. **Ce que le dernier nombre peut encore changer**, chaque fois écrit dans le changelog sous « Résultats qui changent » :
   - un résultat qui n’est pas ce que dit la référence : c’est un bug, corrigé aussitôt ;
   - un programme accepté qui pourrait abîmer sa mémoire, fuir ou arrêter le compilateur : il peut être refusé ;
   - une faille de sécurité.
4. **Une rupture est prévue.** Un changement qui casse un programme est un élément d’une phase de la feuille de route, et vient avec la version qui marque cette phase faite. Le nombre du milieu compte toujours les phases, et `scripts/check-version.mjs` l’y tient toujours.
5. **Une rupture n’est jamais silencieuse.** Ce qui change de sens est d’abord refusé, par une erreur qui dit quoi écrire à la place : aucune version ne donne un autre résultat pour le même texte sans un mot, le point 3 mis à part. Le changelog donne chaque rupture sous « Ce qui casse », le programme d’avant et le programme d’après.
6. **Ce que le langage peut ajouter à tout moment** : un nom, un type, une méthode, une forme qui était refusée. Un mot qu’il garderait pour lui est une rupture, sauf si JavaScript le réserve déjà : depuis la 0.8, ces mots ne nomment plus ni variable, ni fonction, ni type en Peras non plus.
7. **Ce qui est demandé avant une version** : `node scripts/check-regression.mjs <la dernière version>`, qui construit chaque programme des benchmarks et des exemples avec les deux compilateurs. Un programme qui ne compile plus arrête la version, ou est une rupture qu’une phase a prévue.
8. **La 1.0** reste au propriétaire. Elle demande au moins que cette politique ait tenu pour une version que d’autres utilisent, et que les cibles de la [décision 0055](0055-method-of-the-tests.md), sur ce que valent les tests, soient atteintes.

## Ce que ceci ne dit pas

Elle ne promet rien sur la durée pendant laquelle une ancienne version est réparée : seule la dernière publiée l’est. Elle ne couvre pas les outils de Peras qui étudient une application, qui ne sont pas dans ce dépôt ([décision 0060](0060-a-permissive-licence.md)).
