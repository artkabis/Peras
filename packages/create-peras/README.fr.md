# create-peras

_English version: [README.md](README.md)._

Commence un projet en [Peras](https://github.com/artkabis/Peras), un langage à la syntaxe de TypeScript qui se compile en WebAssembly :

<!-- not published -->

_Pas encore publié sur npm : d’ici là, `node packages/create-peras/index.mjs <dossier> --from .` dans le dépôt fait la même chose avec le compilateur construit sur place._

<!-- /not published -->

```sh
npm create peras mon-app
cd mon-app
npm install
npm run dev
```

ou, avec pnpm :

```sh
pnpm create peras mon-app
cd mon-app
pnpm install
pnpm dev
```

Le dossier contient une page faite avec [Vite](https://vite.dev) qui appelle une fonction écrite en Peras, `src/hello.peras`, et le test de cette fonction, exécuté par [Vitest](https://vitest.dev) :

| Commande        | Ce qu’elle fait                                             |
| --------------- | ----------------------------------------------------------- |
| `npm run dev`   | sert la page, recompilée à chaque enregistrement            |
| `npm test`      | exécute les blocs `test` de `src/*.peras`                   |
| `npm run build` | écrit la page dans `dist/` ; échoue à la moindre erreur     |
| `npm run check` | compile, vérifie les types du TypeScript, exécute les tests |

Ensuite : [le guide](../../docs/fr/guide/basics.md).

Sous MIT ou Apache-2.0, à votre choix.
