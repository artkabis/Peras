# Décision 0091 : les paquets dans les modules gérés

[English version](../../en/decisions/0091-packages-in-managed-modules.md)

_Statut : atterrie le 2026-12-24, par sa règle : a1, chaque critère tenu. Protocole enregistré le 2026-12-24, après un squelette qui a donné son budget d’octets et avant toute mesure. Cinquième étape de la [décision 0073](0073-packages.md), et seconde des deux pièces demandées par le propriétaire après les dates (idée I076). Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression._

## Contexte

Un module possédé importe un paquet installé par son nom, `import { PlainDate } from "dates-peras"`. Un module géré, non : la même ligne donne E0244, et Vite lirait ce nom comme celui d’un paquet JavaScript. Les dates servent surtout dans une page, et une page est un module géré : aujourd’hui, le dossier `src` du paquet est copié à côté d’elle, à la main, et de nouveau à chaque version.

Un paquet qui sert aux deux modes a deux moitiés, puisque les méthodes d’une structure passent d’un fichier `.peras` à un module possédé, et d’un fichier `.apeiron` à un module géré, jamais du premier au second ([décision 0090](0090-dates-and-time-zones.md)).

## Les options

- **c0, aujourd’hui** : le dossier copié à côté de la page, `"./dates/index.apeiron"`.
- **a1, un seul nom, la moitié du mode** : le `package.json` du paquet nomme son entrée gérée à côté de l’autre, `"peras": "./src/index.peras"`, `"apeiron": "./src/index.apeiron"`. Un module géré prend la seconde, ou la première quand il n’y en a pas d’autre ; un module possédé, la première. Le compilateur remplace le nom par le chemin du fichier avant de vérifier le module, si bien que ni le vérificateur, ni le générateur, ni Vite ne connaissent les paquets.
- **a2, la moitié écrite dans l’import** : `"dates-peras/index.apeiron"`, listé dans la même table que les fichiers `.peras`. Aucun champ nouveau ; le nom seul donne la moitié possédée, dont un module géré ne voit pas les méthodes.
- **a3, Vite résout le nom** : une règle du plugin. `perasc check`, `perasc build` et l’éditeur ont besoin des types aussi, la règle serait donc écrite deux fois, dans deux langages. Pas construite.

`perasc build`, sans Vite, écrit les modules d’un paquet, et le JavaScript qu’ils appellent, sous `peras_modules/` dans le dossier de sortie.

## Les programmes

- **G1**, une page de dates : lit, ajoute, écrit, montre un fuseau, avec `dates-peras`.
- **G2**, un module géré qui tire de `random-peras`, dont la seule moitié est possédée : les fonctions passent, les méthodes non.
- **G3**, G1 encore, là où le paquet est un lien, comme pnpm l’installe, et là où un second paquet importe lui-même `dates-peras` et rend une date.

## Les critères

- **K1, juste.** G1 et G3 donnent ce que donne c0, par `perasc build`, par le serveur de développement de Vite, par `vite build` et sous Vitest, sur les deux allocateurs. Un paquet pas installé, et un fichier qu’il n’expose pas, donnent E0244 avec la commande à taper. Un chemin hors du dossier écrit à la main, `"./../x.apeiron"`, reste refusé.
- **K2, facile.** Le nombre de caractères qui changent quand un fichier de dates passe de `.peras` à `.apeiron`, son import seul ; et ce qu’il faut taper pour installer et mettre à jour le paquet, face à c0.
- **K3, petit et rapide.** Le paquet que Vite fait de G1 est celui de c0 à 16 octets compressés près, noms de fichiers à part ; le temps de construire G1 est au plus 1,10 de celui de c0, 21 tours, un A/A à côté.
- **K4, aucune régression.** Chaque module des benchmarks et des exemples identique ; le temps du compilateur au plus 1,05 ; sa taille au plus 10 Kio de plus. Le squelette de a1, la forme de a2 comprise, pesait 8 912 octets ; sa première version 24 000, une table ordonnée lue pour une seule entrée.
- **K5, rien d’écrit dans un paquet.** Le plugin ne laisse aucun fichier de déclarations dans `node_modules`.

**Le choix.** a1 si elle tient K1 à K5, la forme de a2 gardée pour les autres fichiers d’un paquet ; sinon a2 si elle les tient ; sinon c0 reste et le diagnostic dit de copier.

## La mesure, et l’atterrissage (2026-12-24)

[`bench/managed-packages/RESULTS.md`](../../../bench/managed-packages/RESULTS.md), 21 tours, un processeur ; `packages/vite-plugin-peras/e2e/managed-packages.test.ts` tient K1 et K5.

- **K1, juste : tenu.** G1 et G3 donnent les dates attendues par `perasc build` sur les deux allocateurs, par le serveur de développement de Vite, dans Chromium aussi, par `vite build` et sous Vitest ; G2 tire ses dés. Un paquet pas installé répond `pnpm add nowhere` ; un fichier pas exposé, `"../x.apeiron"` et `"./../x.apeiron"` donnent E0244.
- **K2, facile : tenu.** Aucun caractère ne change entre les deux modes avec a1 ; 14 avec a2 ; avec c0 le nom entier, et un dossier à recopier à chaque version, là où a1 a `pnpm add` et `pnpm update`.
- **K3, petit et rapide : tenu.** 2 880 octets des deux côtés ; `vite build` à 1,011 (0,975 à 1,027) du temps de c0, c0 face à lui-même 1,042 (0,976 à 1,073).
- **K4, aucune régression : tenu.** 513 modules identiques ; le temps du compilateur 0,989 (0,907 à 1,048), sa taille 9 160 octets de plus, dans les 10 Kio (F387).
- **K5 : tenu**, aucun fichier écrit dans le paquet.

**a1 atterrit, par la règle**, la forme de a2 gardée pour les autres fichiers d’un paquet, listés sous `"apeiron"`. `dates-peras` nomme sa moitié gérée ; `random-peras` n’en a pas encore, et un module géré qui veut ses méthodes écrit un petit fichier `.peras` de fonctions autour. Les requêtes de l’éditeur (`perasc serve`) lisent les paquets de la même façon.
