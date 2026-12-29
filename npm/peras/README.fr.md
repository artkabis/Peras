# Peras

_English version: [README.md](README.md)._

Un langage pour le web à la syntaxe de TypeScript, en deux modes :

- un module `.peras` se compile en WebAssembly, sa mémoire libérée là où le compilateur prouve qu’elle peut l’être, sans ramasse-miettes ;
- un module `.apeiron` se compile en JavaScript, pour ce qui parle à la page.

```peras
export fn mean(xs: Array<f64>): f64 {
  let sum = 0.0;
  for (const x of xs) {
    sum += x;
  }
  return sum / xs.length.toF64();
}
```

<!-- not published -->

_Pas encore publié sur npm : d’ici là, [compilez le compilateur depuis le dépôt](../../docs/fr/guide/getting-started.md)._

<!-- /not published -->

## Commencer

```sh
npm create peras mon-app
```

écrit un projet avec [Vite](https://vite.dev), un premier module et son test. Dans un projet que vous avez déjà, prenez ce qu’il lui faut :

| Paquet                                                               | Ce qu’il fait                                            |
| -------------------------------------------------------------------- | -------------------------------------------------------- |
| [`vite-plugin-peras`](../../packages/vite-plugin-peras/README.fr.md) | importe les fichiers `.peras` et `.apeiron` dans Vite    |
| [`vitest-peras`](../../packages/vitest-peras/README.fr.md)           | exécute leurs blocs `test` avec Vitest                   |
| [`perasc`](../perasc/README.fr.md)                                   | le compilateur ; les greffons le trouvent dans le projet |

Ce paquet, `peras`, installe le compilateur seul et donne sa commande : `npx perasc --help`.

## Apprendre

- [Le guide](../../docs/fr/guide/getting-started.md), et [le langage dans le navigateur](https://artkabis.github.io/Peras/), sans rien installer.
- [Pourquoi Peras](../../docs/fr/why.md) : ce qu’il fait mieux, mesuré, et ce qu’il ne fait pas encore.
- [Ce qui marche aujourd’hui](../../docs/fr/reference/status.md) : Peras est jeune.

Sous MIT ou Apache-2.0, à votre choix.
