# Éditeurs

_Version anglaise : [../../en/guide/editors.md](../../en/guide/editors.md)._

Le support d’éditeur de Peras fait partie du langage ([décision 0060](../decisions/0060-a-permissive-licence.md)) : une extension VS Code doit être construite dans ce dépôt, sous sa licence, en interrogeant directement [`perasc serve`](../reference/serve.md), avec la coloration, les erreurs à la frappe, l’aide à l’optimisation et les commandes du projet. Son protocole est enregistré dans la [décision 0061](../decisions/0061-an-open-editor-extension.md) ; rien n’en est construit.

Avant cette décision, un serveur de langage et une extension ont été construits dans le dépôt privé du propriétaire, sous la [décision 0006](../decisions/0006-licensing.md), qui les rendait alors propriétaires. Ils ne sont pas distribués et ne sont plus le support d’éditeur de Peras ; cette page dit ce que cette première version faisait et a mesuré, comme référence pour la version ouverte.

## Ce que donne la première version

Dans un fichier `.peras` ou `.apeiron` :

| Fonction                                                                                 | État |
| ---------------------------------------------------------------------------------------- | ---- |
| les erreurs à la frappe, avec leurs codes, comme `perasc check`                          | fait |
| le survol : ce qu’est un nom, et son type                                                | fait |
| aller à la définition, dans le fichier ou dans un fichier qu’il importe                  | fait |
| trouver chaque référence                                                                 | fait |
| le plan d’un fichier : fonctions, structures, énumérations, variables de module          | fait |
| la complétion : les champs et méthodes après un `.`, les noms visibles                   | fait |
| formater le document, comme `perasc fmt` ([formatage](formatting.md))                    | fait |
| les commentaires et crochets des deux langages                                           | fait |
| le renommage, dans tous les fichiers de l’espace de travail ; pas encore un champ (F313) | fait |

Deux réglages, `peras.serverPath` et `peras.perascPath`, nomment le serveur de langage et `perasc` quand ils ne sont pas dans le `PATH`.

## Comment il atteint Peras

La première version n’utilise Peras qu’à travers ce que Peras publie, jamais son code, comme le fera la version ouverte :

```mermaid
flowchart LR
  E["Extension VS Code<br/>(propriétaire)"] -- "Language Server Protocol" --> S["peras-ls<br/>(propriétaire)"]
  S -- "une requête JSON par ligne" --> P["perasc serve<br/>(ce dépôt, MIT OR Apache-2.0)"]
```

- **`perasc serve`**, dans ce dépôt ([décision 0042](../decisions/0042-queries.md), son protocole dans [`perasc serve`](../reference/serve.md)), garde chaque fichier ouvert avec son analyse, et répond diagnostics, survol, définition, références, symboles, complétion et formatage, en un dixième de milliseconde environ. Tout outil peut s’en servir.
- **`peras-ls`**, le serveur de langage, écrit en Rust avec une seule dépendance, traduit le Language Server Protocol de l’éditeur vers `perasc serve` et retour, positions comprises (l’éditeur compte des unités UTF-16 depuis 0, `perasc` des caractères depuis 1).
- **L’extension** est un client de ce protocole écrit sur la seule API de VS Code, sans paquet à l’exécution.

Ce dont un outil a besoin et que Peras ne publie pas est d’abord ajouté à Peras, par une décision à lui, en public.

## Où ils en sont, mesurés

Chacun a été choisi par une décision à lui, ses options construites et mesurées, comme dans ce dépôt. Les chiffres, sur la machine de ces mesures :

- **Les cinquante réponses** du banc de requêtes de Peras (`bench/query`), demandées par LSP puis par les commandes de VS Code lui-même : toutes les cinquante justes, vérifiées par la CI du dépôt privé contre un commit fixé de Peras.
- **Les premières erreurs** apparaissent environ 0,2 s après l’ouverture d’un fichier, l’extension pas encore démarrée ; une requête sur le plus grand fichier Peras de ce dépôt répond en 0,2 à 0,4 ms.
- **Ce qu’ils pèsent** : le binaire du serveur de langage, environ 0,76 Mo, 2,6 Mo de mémoire avec six fichiers ouverts ; l’extension, un paquet d’environ 5 Ko.

## Ensuite

- L’extension ouverte, construite et mesurée comme l’enregistre la [décision 0061](../decisions/0061-an-open-editor-extension.md), contre ce qu’a un utilisateur sans elle, `perasc check` dans un terminal.
- Le renommage d’un champ, quand `perasc serve` résoudra les lectures d’un champ ([constat F313](../findings.md)).
- L’analyseur de fuites mémoire, un outil propriétaire que prévoit la [feuille de route](../reference/roadmap.md), bâti sur les contrôles de l’allocateur de débogage, qui restent dans le langage.
- La distribution de l’extension, quand le propriétaire le décidera.
