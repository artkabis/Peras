# Éditeurs

_Version anglaise : [../../en/guide/editors.md](../../en/guide/editors.md)._

Le support d’éditeur de Peras fait partie du langage ([décision 0060](../decisions/0060-a-permissive-licence.md)) : une extension VS Code dans ce dépôt, sous sa licence, `packages/vscode-peras`, qui interroge elle-même [`perasc serve`](../reference/serve.md) ([décision 0061](../decisions/0061-an-open-editor-extension.md)).

## Ce qu’elle donne

Dans un fichier `.peras` ou `.apeiron` :

| Fonction                                                                                         | État |
| ------------------------------------------------------------------------------------------------ | ---- |
| la coloration, la grammaire vérifiée face au lexer de `perasc` sur chaque fichier de ce dépôt    | fait |
| les erreurs à la frappe, avec leur cause et leur correction, comme `perasc check`                | fait |
| expliquer une erreur : l’ampoule dessus, ou _Peras: Explain an Error_                            | fait |
| le survol : ce qu’est un nom, et son type                                                        | fait |
| aller à la définition, dans le fichier ou dans un fichier qu’il importe                          | fait |
| trouver chaque référence                                                                         | fait |
| le renommage, dans le fichier ; entre fichiers et pour un champ, pas encore (F313)               | fait |
| le plan d’un fichier : fonctions, structures, énumérations, variables de module                  | fait |
| la complétion : les champs et méthodes après un `.`, les noms visibles                           | fait |
| formater le document, comme `perasc fmt` ([formatage](formatting.md))                            | fait |
| à l’enregistrement, les octets du module et les fonctions qui utilisent le SIMD de WebAssembly   | fait |
| les commandes du projet : créer un projet, compiler le fichier, lancer les tests                 | fait |
| une page d’accueil et d’aide : ce qu’est Peras, ses forces mesurées, chaque commande, la licence | fait |

Réglages : `peras.perasc` nomme `perasc` quand il n’est pas dans le `PATH` ; `peras.delay`, les millisecondes après la dernière frappe avant de redemander les erreurs (100) ; `peras.optimize`, la taille du module et le SIMD à l’enregistrement ; `peras.showWelcome`, la page d’accueil au premier démarrage.

Pour l’essayer depuis ce dépôt : `pnpm --filter vscode-peras build` écrit `packages/vscode-peras/dist/vscode-peras-<version>.vsix`, que _Extensions: Install from VSIX…_ installe. Elle n’est pas sur la Marketplace : publier est au propriétaire.

## Comment elle atteint Peras

```mermaid
flowchart LR
  E["Extension VS Code<br/>packages/vscode-peras"] -- "une requête JSON par ligne" --> P["perasc serve"]
```

L’extension lance `perasc serve` comme processus enfant et l’interroge, une ligne JSON par requête ([décision 0042](../decisions/0042-queries.md)) ; elle traduit les positions (VS Code compte des unités UTF-16 depuis 0, `perasc` des caractères depuis 1). Elle est écrite sur la seule API de VS Code et celle de Node, sans paquet à l’exécution.

## Comment elle a été choisie

La décision 0061 a construit trois options et les a mesurées dans un VS Code lancé par `scripts/bench-vscode.mjs` : A, l’extension qui interroge `perasc serve` ; B, un serveur de langage en Rust à côté de `perasc`, l’extension son client, que tout éditeur pourrait utiliser ; C, la grammaire seule. Ses chiffres et son verdict sont dans la [décision](../decisions/0061-an-open-editor-extension.md).

Avant elle, un serveur de langage et une extension ont été construits dans le dépôt privé du propriétaire, sous la [décision 0006](../decisions/0006-licensing.md) ; ils ne sont pas distribués et ne sont pas le support d’éditeur de Peras.

## Ensuite

- Le renommage entre fichiers, et d’un champ quand `perasc serve` résoudra les lectures d’un champ ([constat F313](../findings.md)).
- Pourquoi une boucle n’est pas vectorisée, et pas seulement si elle l’est (P2b de la décision 0061), un changement du compilateur pour une décision à lui.
- Les fuites sur une frise en temps réel (idée I032).
- La distribution de l’extension, quand le propriétaire le décidera.
