# Peras pour VS Code

_English version: [README.md](README.md)_

![Peras](media/icon.png)

**Peras est la limite qui donne au web sa forme** : un langage du web à la syntaxe de TypeScript et à la rigueur de Rust. Les modules `.peras` se compilent en WebAssembly, avec une mémoire exacte et sans ramasse-miettes ; les modules `.apeiron` en JavaScript, disciplinés par le compilateur. Cette extension l’amène dans VS Code : chaque erreur pendant la frappe, expliquée, avant que le code ne tourne.

## Ce qu’elle fait

- **Les erreurs pendant la frappe**, chacune avec son extrait, sa cause et sa correction, comme `perasc check` les donne.
- **Expliquer une erreur** : l’ampoule sur une erreur, ou _Peras: Explain an Error_, ouvre la page de son code.
- **Survol** pour le type d’un nom, **aller à la définition** (F12) et **trouver les références** (Maj+F12) à travers les fichiers importés, la **structure** d’un fichier, la **complétion** des noms et des champs, le **formatage** (Maj+Alt+F) comme `perasc fmt` l’écrit.
- **Aide à optimiser** : à l’enregistrement, la taille du module et les fonctions qui utilisent le SIMD de WebAssembly, dans la barre d’état.
- **Les commandes du projet** : créer un projet (Vite, Vitest et un premier module), compiler un fichier, lancer les tests.
- **La coloration** de `.peras` et `.apeiron`, la grammaire du site de Peras, vérifiée face au lexer du compilateur.
- **Une page d’accueil et d’aide** (_Peras: Welcome and Help_) : ce qu’est Peras, ses forces mesurées, comment commencer, chaque commande et chaque réglage.

## Pourquoi Peras

Mesuré, chaque chiffre avec son rival et sa limite, dans le [README](https://github.com/artkabis/Peras/blob/main/README.fr.md#pourquoi-peras) du dépôt : du calcul avec moins de temps processeur, plus rapide que le JavaScript d’un expert sur le hachage et les images, des bugs d’applications web arrêtés à la compilation que TypeScript laisse passer. Là où Peras n’est pas encore meilleur, l’[observatoire](https://artkabis.github.io/Peras/observatory/) le montre aussi.

## Ce qu’il faut

`perasc` dans le `PATH`, ou son chemin dans le réglage `peras.perasc`. L’extension n’a besoin de rien d’autre à l’exécution : aucun paquet, VS Code et Node seulement.

## Réglages

| Réglage             | Ce qu’il fait                                                                 |
| ------------------- | ----------------------------------------------------------------------------- |
| `peras.perasc`      | Le `perasc` à lancer.                                                         |
| `peras.delay`       | Millisecondes après la dernière frappe avant de redemander les erreurs (100). |
| `peras.optimize`    | La taille du module et le SIMD à l’enregistrement.                            |
| `peras.showWelcome` | La page d’accueil au premier démarrage de l’extension.                        |

## Licence

Logiciel libre sous licence [MIT](https://github.com/artkabis/Peras/blob/main/LICENSE-MIT) ou [Apache 2.0](https://github.com/artkabis/Peras/blob/main/LICENSE-APACHE), au choix, comme Peras. Copyright © 2026 Artkabis et les contributeurs de Peras.
