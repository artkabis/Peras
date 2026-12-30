# La commande `perasc`

```text
perasc <commande> [options]
```

## Commandes

| Commande                           | Fait                                                                                                                                                                                               |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `perasc check <fichiers…>`         | vérifie chaque fichier et signale chaque erreur, sans compiler                                                                                                                                     |
| `perasc build <fichier>`           | vérifie, puis compile un fichier `.peras` en WebAssembly, ou un fichier `.apeiron` en JavaScript avec les modules owned et managed qu’il importe ([modules managed](../guide/managed.md#compiler)) |
| `perasc fmt [--check] <fichiers…>` | formate chaque fichier sur place, à une largeur de 100 ; `--check` n’en change aucun et nomme ceux qu’il changerait ([formatage](../guide/formatting.md))                                          |
| `perasc serve`                     | répond aux requêtes d’un éditeur ou d’un outil, en JSON sur ses flux standard ([son protocole](serve.md))                                                                                          |
| `perasc explain <code>`            | affiche la page d’un code d’erreur, comme `E0006`                                                                                                                                                  |
| `perasc --version`, `-V`           | affiche la version                                                                                                                                                                                 |
| `perasc --help`, `-h`              | affiche l’aide, dans votre langue                                                                                                                                                                  |

## Options

| Option                        | S’applique à     | Sens                                                                                                                                                                                                                                                                                            |
| ----------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--lang en\|fr`               | toutes           | la langue des messages ; par défaut : la variable `PERAS_LANG`, puis la langue du système                                                                                                                                                                                                       |
| `--json`                      | `check`, `build` | les diagnostics en JSON sur la sortie standard                                                                                                                                                                                                                                                  |
| `--color auto\|always\|never` | `check`, `build` | les couleurs des diagnostics ; `auto` (par défaut) colore un terminal, et la variable `NO_COLOR` les désactive                                                                                                                                                                                  |
| `--out <dossier>`             | `build`          | où écrire les fichiers ; par défaut : `dist`                                                                                                                                                                                                                                                    |
| `--backend direct\|rust`      | `build`          | le générateur de code ; `rust` demande une toolchain Rust et sert aux tests du projet. Il ne compile aucune valeur du tas : les valeurs fonctions qui ne capturent rien compilent, les fermetures qui capturent non ([décision 0026](../decisions/0026-closures.md))                            |
| `--no-optimize`               | `build`          | saute les optimisations de l’IR                                                                                                                                                                                                                                                                 |
| `--allocator debug\|tlsf`     | `build`          | l’allocateur d’un module qui utilise le tas : `debug`, par défaut, détecte chaque bug mémoire et, dans les deux modes, chaque valeur que JavaScript donne et que son type ne peut pas contenir ; `tlsf` alloue en temps borné, pour la production ([0002](../decisions/0002-tlsf-allocator.md)) |
| `--simd on\|off`              | `build`          | le SIMD de WebAssembly dans les boucles et le runtime : `on`, par défaut, est plus rapide ; `off` se charge sans lui, comme sur Safari avant 16.4 ([0004](../decisions/0004-strings-without-allocation.md))                                                                                     |
| `--threads on\|off`           | `build`          | les boucles `parallel for` sur tous les cœurs d’une page isolée entre origines, sur un fil ailleurs ; `off` par défaut ([0007](../decisions/0007-threads-over-shared-memory.md))                                                                                                                |
| `--link on\|off`              | `build`          | le runtime lié dans le `.wasm` du module, pour que ses appels soient internes à un seul module, que le moteur intègre ; `on` par défaut, jamais avec les threads ([0016](../decisions/0016-faster-from-the-literature.md))                                                                      |
| `--imports built\|source`     | `build`          | les imports de fichiers `.peras` et `.apeiron` d’un module `.apeiron` : `built`, par défaut, compile chacun à côté et importe son `.js` ; `source` les garde pour un bundler, comme le plugin de Vite                                                                                           |
| `--tests`                     | `build`          | un build des blocs `test` du fichier, que [`vitest-peras`](../guide/tests.md) exécute ([0040](../decisions/0040-tests.md))                                                                                                                                                                      |

## Codes de sortie

| Code | Signifie                                     |
| ---- | -------------------------------------------- |
| `0`  | succès                                       |
| `1`  | la source contient des erreurs               |
| `2`  | un problème d’usage, de fichier ou d’outil   |
| `3`  | un bug du compilateur : merci de le signaler |

## Exemples

```sh
perasc check src/*.peras --lang fr
perasc build src/physics.peras --out public/wasm
perasc check src/app.peras --json > diagnostics.json
perasc explain E0108
```
