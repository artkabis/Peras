# vite-plugin-peras

_English version: [README.md](README.md)._

Importe des modules [Peras](https://github.com/artkabis/Peras) dans un projet [Vite](https://vite.dev) : un fichier `.peras` est compilé en WebAssembly, un fichier `.apeiron` en JavaScript.

<!-- not published -->

_Pas encore publié sur npm : d’ici là, [compilez le compilateur depuis le dépôt](../../docs/fr/guide/getting-started.md)._

<!-- /not published -->

## Installer

```sh
npm install --save-dev vite-plugin-peras perasc
```

```ts
// vite.config.ts
import { defineConfig } from "vite";
import peras from "vite-plugin-peras";

export default defineConfig({
  plugins: [peras()],
});
```

Un nouveau projet où tout est en place : `npm create peras mon-app`.

## Utiliser

```peras
// hello.peras
export fn square(n: i32): i32 {
  return n * n;
}
```

```ts
// main.ts
import { square } from "./hello.peras";

document.body.textContent = String(square(12));
```

- **Pendant le travail**, un module est recompilé quand vous l’enregistrez, lui ou un module qu’il importe. Une erreur s’affiche dans la fenêtre de Vite, avec son extrait, sa cause et sa correction.
- **`vite build`** échoue à la moindre erreur, et écrit chaque module dans son propre fichier `.wasm`, que le navigateur compile pendant qu’il le télécharge.
- **TypeScript** lit les types d’un module dans `hello.d.peras.ts`, que le greffon écrit à côté quand il le compile : lancez `vite build` avant `tsc`. Mettez `"allowArbitraryExtensions": true` dans `tsconfig.json`.
- **Une page qui a une Content Security Policy** doit autoriser WebAssembly : `script-src 'self' 'wasm-unsafe-eval'`. `'unsafe-eval'` n’est pas nécessaire.

## Options

| Option      | Par défaut                                            | Ce qu’elle fait                                                                                                                                      |
| ----------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `perasc`    | le paquet `perasc` du projet                          | le chemin du compilateur ; la variable d’environnement `PERASC` en nomme un aussi                                                                    |
| `lang`      | celle du système                                      | la langue des erreurs, `"en"` ou `"fr"`                                                                                                              |
| `dts`       | `true`                                                | écrit les fichiers `.d.peras.ts`                                                                                                                     |
| `allocator` | `"debug"` en développement, `"tlsf"` à la compilation | `"debug"` attrape chaque erreur de mémoire et chaque débordement d’entier ; `"tlsf"` alloue en un temps borné                                        |
| `simd`      | `true`                                                | utilise le SIMD de WebAssembly ; `false` pour les moteurs qui ne l’ont pas, comme Safari avant la version 16.4                                       |
| `threads`   | `false`                                               | exécute les boucles `parallel for` sur plusieurs fils quand la page est isolée des autres origines ; une fonction choisit selon le chemin du fichier |

Sous MIT ou Apache-2.0, à votre choix.
