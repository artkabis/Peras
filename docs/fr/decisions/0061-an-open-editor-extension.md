# 0061 : Une extension VS Code ouverte pour Peras

_Original anglais : [../../en/decisions/0061-an-open-editor-extension.md](../../en/decisions/0061-an-open-editor-extension.md)._

_Statut : protocole enregistré le 2026-12-02 ; prototypes A, B et C construits et mesurés le 2026-12-11 ; **A entrée le 2026-12-11**, B retirée ([le verdict](#le-verdict-2026-12-11)). Ordonnée par la [décision 0060](0060-a-permissive-licence.md), point 4._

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

## La mesure, 2026-12-11

Lancée une fois au commit `af9f5dd` par `node scripts/bench-vscode.mjs`, dans VS Code 1.150.0 sous `xvfb-run`, sur un Intel Xeon à 2,10 GHz, 4 cœurs ; 21 tours, les options alternées dans un même VS Code, un tour de chauffe non compté. Chiffres et tours bruts : [bench/vscode/RESULTS.md](../../../bench/vscode/RESULTS.md).

| Critère                                                               | A, `perasc serve`                            | B, `perasc-lsp`                                               | C, la grammaire seule    |
| --------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------- | ------------------------ |
| 6. les cinquante réponses de bench/query par les commandes de VS Code | 50 sur 50                                    | 50 sur 50                                                     | aucune                   |
| 5. grammaire face au lexer, 127 603 jetons et commentaires            | 0 différence                                 | 0                                                             | 0                        |
| 1. une frappe jusqu’à l’erreur dessinée, médiane des trois fichiers   | 47,4 à 48,2 ms                               | 50,3 à 60,6 ms                                                | aucune erreur dessinée   |
| 1. B/A, intervalle à 95 % ; A/A à côté                                |                                              | 1,118 (0,321–1,294), 1,123 (1,028–1,290), 1,045 (0,908–1,086) | A/A 0,995, 0,973, 1,013  |
| 2. une minute de frappe, temps de cœur hôte + moteur                  | 2 040 + 2 400 ms ; A à nouveau 1 340 + 2 250 | 1 510 + 2 590 ms                                              | 700 + 0 ms               |
| 2. dix secondes au repos                                              | 20 + 0 ms ; A à nouveau 10 + 0               | 20 + 0 ms                                                     | 20 + 0 ms                |
| 3. mémoire, six fichiers ouverts, hôte + moteur                       | 221,6 + 6,3 Mio                              | 223,3 + 8,8 Mio                                               | 224,5 + 0 Mio            |
| 3. octets                                                             | `.vsix` de 45 448 octets                     | le même, et un binaire de 615 304                             | `.vsix` de 31 196 octets |

- **1.** B est plus lent que A sur le deuxième fichier (son intervalle au-dessus de 1), pas plus rapide sur les autres ; l’A/A reste entre 0,97 et 1,01. Face à la référence, `perasc check` seul prend 13 à 15 ms, 3,1 à 3,8 fois moins que la frappe jusqu’à l’erreur dessinée de A ; l’utilisateur de la référence passe encore à un terminal et tape la commande, 25 touches, là où A ne demande rien. Le délai de l’extension après une frappe, 100 ms tel que livré, a été mis à 0 pour la mesure, pour chronométrer les moteurs et non le délai : un écart au protocole, dit ici.
- **2.** Au repos, chaque option reste dans le bruit de l’A/A, le moteur à 0 ms. Pendant la frappe, l’hôte de A a pris 2 040 ms puis 1 340 ms la seconde fois : une différence entre A et B plus petite que cela n’est pas montrée.
- **3.** B garde 2,5 Mio de plus dans son moteur et livre un binaire de 601 Kio ; le `.vsix` de A fait 14 Kio de plus que celui de C, dans la borne de 64 Kio.
- **4. Facilité**, comptée à la main sur les quatre tâches : voir une erreur, A 0 touche, la référence 25 (`perasc check <fichier>` et Entrée dans un terminal) ; lire sa correction, A un clic sur l’ampoule, la référence 20 (`perasc explain E0210`) ; savoir si une boucle est vectorisée, A un enregistrement, la référence rien (le module lu à la main) ; lancer les tests, A la palette de commandes, environ 14 touches, la référence 20. B comme A ; C comme la référence.
- **5.** La grammaire du site avait d’abord 1 233 différences avec le lexer : `of`, `None` et `Some` pris pour des mots-clés là où le lexer lit des noms, les gabarits, les guillemets simples, les nombres octaux, une chaîne non fermée sur sa ligne ; corrigée, 0, lue de même par P1a, P1b et P1c.

### Les parades

- **P1a est retenue** : la lecture de la grammaire par le script lui-même, sans dépendance, 0,3 s sur tous les fichiers, les mêmes différences que le moteur de VS Code avant et après la correction. P1b, le moteur de VS Code, a pris 157 s et VS Code téléchargé ; P1c, le moteur JavaScript de shiki, 0,3 s mais une dépendance : les deux retirées du script, leurs chiffres gardés ici.
- **P2a est retenue** : à l’enregistrement, l’extension compile le fichier et lit dans le module quelles fonctions exportées utilisent des instructions de 128 bits. **P2b n’a pas été construite** : un changement de `simd.rs` et de `perasc build`, que la demande du propriétaire du 2026-12-11 de clore vite la phase 7 a mis de côté ; un écart au protocole, gardé comme idée I033 pour une décision à elle.
- **P3a est retenue** avec A ; P3b, `crates/perasc-lsp`, est retirée, dans git à `af9f5dd`.

## Le verdict, 2026-12-11

**A entre** : l’extension interroge elle-même `perasc serve`, `packages/vscode-peras`. Elle remplit entièrement les critères 5 et 6, tient chaque borne avec `perasc` inchangé, et B, mesurée à côté, n’est pas plus rapide, garde plus de mémoire et livre un binaire de plus ; le propriétaire avait choisi A le 2026-12-02, et la règle retient l’option qui change le moins le compilateur. B est retirée. C reste ce qu’elle mesure : le plancher, la coloration seule.

À l’entrée, le renommage dans un fichier a été ajouté, à partir de `references` de `perasc serve`, que la phase 7 de la feuille de route demande ; le script le vérifie (`sum` dans `stats.peras`, chaque endroit que donnent ses références). Entre fichiers et pour un champ, pas encore (F313).

`check-regression` contre 3f0e012, le commit avant l’entrée : 396 modules comparés, aucun plus grand, aucun plus petit, aucun changé ; temps de compilation 1,008 (0,946 à 1,047) ; compilateur 5 215 848 → 5 215 520 octets (−328).

La mesure est une seule série sur une seule machine : elle remplit les lignes G1 à G7 de la décision 0054, pas la vérification par une seconde série de G8, et aucune affirmation publique ne repose sur elle.
