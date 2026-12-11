# 0061 : Une extension VS Code ouverte pour Peras

_Original anglais : [../../en/decisions/0061-an-open-editor-extension.md](../../en/decisions/0061-an-open-editor-extension.md)._

_Statut : protocole enregistré le 2026-12-02 ; prototypes A, B et C construits le 2026-12-11 (`packages/vscode-peras`, `crates/perasc-lsp`, `scripts/bench-vscode.mjs`), pas encore mesurés. Ordonnée par la [décision 0060](0060-a-permissive-licence.md), point 4._

## Ce qui est demandé

Le propriétaire, 2026-12-02 : la coloration, les erreurs et l’aide à l’écriture (`perasc explain`), l’aide à l’optimisation (taille du module, E0900 non compilé, boucles vectorisées ou parallèles, `checkLeaks`), les commandes du projet (build, fmt, tests par `vitest-peras`, `create-peras`). Dans ce dépôt, sous sa licence, rien n’est déplacé depuis `peras-tools`.

## La référence (M053)

Ce qu’a un utilisateur sans elle : VS Code avec `.peras` en texte brut, et un terminal qui lance `perasc check`, `perasc build`, `perasc fmt`, `perasc explain`. Chaque critère compare avec cela, dans l’unité que l’utilisateur rencontre (millisecondes pour voir une erreur, frappes, octets installés).

## Options, chacune construite quand elle peut l’être

- **A. L’extension interroge [`perasc serve`](../reference/serve.md) elle-même** (le choix du propriétaire) : TypeScript sur l’API de VS Code, un processus enfant, une ligne JSON par requête, aucun paquet à l’exécution.
- **B. Un serveur de langage en Rust, un binaire à lui à côté de `perasc`** (P3b plus bas) : l’extension un client mince. Tout éditeur (Neovim, Helix, Zed) en profiterait aussi. Construit comme prototype pour que A lui soit comparée, pas choisie par raisonnement.
- **C. Pas d’extension, une grammaire seule** : le plancher d’octets et de processeur, pour montrer ce que coûte le reste.

## Critères, enregistrés avant toute mesure

1. **Vitesse** : d’une frappe à l’erreur dessinée, A et B contre le `perasc check` de la référence, A/B alternés dans un processus, 21 tours, A/A à côté, sur les trois plus grands fichiers `.peras`.
2. **Charge processeur** : temps de cœur de l’hôte d’extensions et de `perasc` pendant une minute de frappe scriptée et au repos ; au repos, au plus le bruit de l’A/A.
3. **Mémoire et octets** : la mémoire résidente de l’hôte d’extensions et de `perasc` avec six fichiers ouverts ; la taille du `.vsix`. Au plus 1,10 fois ou 64 Kio de plus que la plus petite option (M037).
4. **Facilité** : les mêmes tâches faites avec chaque option et avec la référence (voir une erreur, lire sa correction, trouver pourquoi une boucle n’est pas vectorisée, lancer les tests) : frappes, notions, erreurs rencontrées.
5. **La coloration est juste** : sur chaque `.peras` et `.apeiron` du dépôt, la classe que la grammaire donne à chaque mot égale celle que lui donne le lexer de `perasc` (mot-clé, type, nombre, chaîne, commentaire, opérateur) ; chaque écart listé, zéro exigé.
6. **Les réponses sont justes** : les cinquante réponses de `bench/query` à travers l’extension, toutes les cinquante.

## Friction avec le compilateur : des bornes fermes, puis la meilleure parade mesurée

Le propriétaire, 2026-12-02 : le moins de friction possible avec le compilateur, rien d’alourdi dans le langage ; la parade retenue est la meilleure mesurée. Trois bornes valent pour chaque option, vérifiées avant tout autre critère ; une option qui en manque une est écartée, quoi qu’elle apporte :

- **B1, modules identiques** : chaque module des bancs et des exemples, octet pour octet, avec l’option et sans (`check-regression`).
- **B2, le compilateur pas plus lent** : ratio médian de `perasc build` dans le bruit de l’A/A, mesuré dans les mêmes tours (M042).
- **B3, rien payé par qui ne demande rien** : le binaire de `perasc` grossit au plus de ce que la mesure de l’option enregistre, et de rien pour les options qui n’ont pas à le changer ; les réponses de `perasc serve` aux requêtes d’aujourd’hui pas plus lentes. Toute croissance acceptée est un constat ouvert (la règle de F231).

Parmi les options qui tiennent B1 à B3, celle qui change le moins le compilateur est retenue, sauf si elle manque ce que le propriétaire a demandé (les critères plus haut) ; à égalité, la plus petite.

### Parades, par point, chacune construite ou son plancher mesuré (M041)

**Tester la coloration**

- P1a : un script de ce dépôt, sans dépendance, la grammaire (celle du site, `website/src/peras.tmLanguage.json`, comme départ) écrite dans les expressions régulières communes à Oniguruma et à JavaScript, comparée au lexer de `perasc`. Ne change rien au compilateur.
- P1b : la grammaire vérifiée dans un VS Code téléchargé par la CI. Aucune dépendance dans le dépôt ; un job plus lourd et lié au réseau (F107).
- P1c : la même grammaire lue par `shiki`, déjà dépendance de développement du site, avec son moteur écrit en JavaScript (`shiki/engine/javascript`), qui ne demande pas Oniguruma.
- Corrigé le 2026-12-07 ([constat M057](../findings.md)) : ce point disait que le moteur TextMate de VS Code ne serait pas construit, parce qu’il demande Oniguruma, du C compilé en WebAssembly. Le site colore chaque page depuis le 2026-11-06 avec `shiki`, qui charge Oniguruma par défaut, et avec une grammaire de Peras, `website/src/peras.tmLanguage.json`, dont partent P1a et P1c. Si ce défaut tient sous la règle d’aucun autre langage que Rust revient au propriétaire.

**Dire pourquoi une boucle n’est pas vectorisée** (lu : le `plan` de `simd.rs` refuse par `return None` à une douzaine d’endroits, sans garder de raison, et tourne à la génération du code, que `perasc serve` ne lance pas)

- P2a, le plancher, aucun changement du compilateur : l’extension construit à l’enregistrement et lit dans le module quelles fonctions exportées utilisent les instructions de 128 bits ; dit si, jamais pourquoi.
- P2b : `plan` donne sa raison (une petite énumération à la place de `None`), lue seulement sur demande (`perasc build --explain` ou une requête à l’enregistrement, jamais à chaque frappe) ; ses textes dans les fichiers de messages, déclarés non stables, comme le texte d’une erreur.
- Les raisons ne sont pas un contrat : l’extension les montre telles qu’elles sont données ; un optimiseur qui les change ne casse aucun test de l’extension, seulement les siens.

**Parler LSP**

- P3a : l’extension parle à `perasc serve` (option A) : `perasc` inchangé.
- P3b : un binaire à part de l’espace de travail (`perasc-lsp`), `perasc` inchangé ; retiré du dépôt s’il n’est pas retenu, ses chiffres gardés ici.

## Laissé au propriétaire

- La distribution (Marketplace, Open VSX) : rien n’est publié sans le propriétaire.

## Bruit de mesure et bornes (M042, M054, M055)

Un A/A dans chaque série ; chaque borne essayée deux fois sur le même code avant d’être enregistrée ; chaque appel borné dans le temps, la série dit où elle en est.
