# perasc

_English version: [README.md](README.md)._

Le compilateur de [Peras](https://github.com/artkabis/Peras), un langage à la syntaxe de TypeScript pour les parties d’une page qui doivent aller vite.

- Un module `.peras` devient du WebAssembly, sa mémoire libérée par des règles de possession que le compilateur vérifie, sans ramasse-miettes.
- Un module `.apeiron` devient du JavaScript, pour ce qui parle à la page.

<!-- not published -->

_Pas encore publié sur npm : d’ici là, [compilez le compilateur depuis le dépôt](../../docs/fr/guide/getting-started.md)._

<!-- /not published -->

## Installer

```sh
npm install --save-dev perasc
npx perasc --version
```

Le binaire natif vient du paquet de votre système : Linux sur x64 et arm64 (glibc 2.34 ou plus récente), macOS sur Apple silicon et Intel, Windows sur x64. Aucun script d’installation ne s’exécute, et aucun outil Rust n’est nécessaire.

Avec Vite, [`vite-plugin-peras`](../../packages/vite-plugin-peras/README.fr.md) appelle le compilateur pour vous ; `npm create peras mon-app` crée un projet où tout est en place.

## Utiliser

Écrivez `hello.peras` :

```peras
export fn square(n: i32): i32 {
  return n * n;
}
```

Compilez-le :

```sh
npx perasc build hello.peras --out dist
```

`dist/` contient `hello.wasm`, `hello.js`, un module ES qui le charge, et `hello.d.ts`, ses types :

```js
import { square } from "./dist/hello.js";

console.log(square(12)); // 144
```

| Commande                | Ce qu’elle fait                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------- |
| `perasc check <file>…`  | signale toutes les erreurs des fichiers, sans compiler                                   |
| `perasc build <file>`   | compile un fichier ; à la moindre erreur, rien n’est écrit                               |
| `perasc fmt <file>…`    | formate chaque fichier sur place ; avec `--check`, nomme seulement ceux qu’il changerait |
| `perasc explain <code>` | explique un code d’erreur, par exemple `E0203`                                           |
| `perasc serve`          | répond à un éditeur ou à un outil, une ligne de JSON à la fois sur l’entrée standard     |

Une erreur dit où elle est, pourquoi, et comment la corriger, en français ou en anglais (`--lang en`). Toutes les options sont dans [la référence](../../docs/fr/reference/cli.md).

## Depuis Node

```js
import { binary } from "perasc";

console.log(binary()); // le chemin du binaire natif, à lancer sans redémarrer Node
```

## Ce qui marche aujourd’hui

Peras est jeune : [ce sur quoi un programme peut compter, et ce qui manque encore](../../docs/fr/reference/status.md). Ce qui casse, ou une erreur que vous n’avez pas comprise, mérite [un signalement](https://github.com/artkabis/Peras/issues).

Sous MIT ou Apache-2.0, à votre choix.
