# vitest-peras

_English version: [README.md](README.md)._

Exécute les blocs `test` des fichiers [Peras](https://github.com/artkabis/Peras), `.peras` et `.apeiron`, avec [Vitest](https://vitest.dev).

<!-- not published -->

_Pas encore publié sur npm : d’ici là, [compilez le compilateur depuis le dépôt](../../docs/fr/guide/getting-started.md)._

<!-- /not published -->

## Installer

```sh
npm install --save-dev vitest vitest-peras perasc
```

```ts
// vitest.config.ts
import { defineConfig } from "vitest/config";
import perasTests from "vitest-peras";

export default defineConfig({
  plugins: [perasTests()],
  test: { include: ["src/**/*.{peras,apeiron}"] },
});
```

## Utiliser

Un test s’écrit dans le fichier qu’il teste, et atteint ses fonctions, exportées ou non :

```peras
// src/hello.peras
export fn square(n: i32): i32 {
  return n * n;
}

test "a square" {
  expect(square(12)).toBe(144);
}
```

`npx vitest run` donne un test par bloc. Un échec dit où, et les deux valeurs : `src/hello.peras:7: expected 143, got 144`. Les tests ne sont pas dans le module livré.

[Ce qu’un test peut dire](../../docs/fr/guide/tests.md) est dans le guide.

## Options

| Option    | Par défaut                               | Ce qu’elle fait                                                                   |
| --------- | ---------------------------------------- | --------------------------------------------------------------------------------- |
| `perasc`  | le paquet `perasc` du projet             | le chemin du compilateur ; la variable d’environnement `PERASC` en nomme un aussi |
| `include` | tous les fichiers `.peras` et `.apeiron` | une expression régulière : quels fichiers sont des fichiers de test               |

Sous MIT ou Apache-2.0, à votre choix.
