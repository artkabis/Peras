# 0068 : Les leçons au moment où elles servent

_Version anglaise : [../../en/decisions/0068-lessons-at-the-moment.md](../../en/decisions/0068-lessons-at-the-moment.md)._

_Statut : protocole enregistré le 2026-12-08, avant tout prototype ou mesure, comme la règle du projet le demande. Demandée par le propriétaire le 2026-12-08 : mieux gérer les hooks et les skills, en tenant compte des idées I021 et I027, avec la meilleure technique selon ses compromis : les tokens dépensés, un contexte qui n’est pas alourdi en permanence, l’information atteinte au moment où elle est la plus utile, l’efficacité d’abord. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien ne change._

## Contexte

Ce que porte aujourd’hui une session de Peras, lu avant d’écrire ceci (constat M064) :

- **Toujours chargé** : `CLAUDE.md`, 10 385 octets, et la ligne du hook de démarrage (`.claude/hooks/session-start.sh`), à chaque démarrage et après chaque résumé.
- **Chargé à la demande** : cinq skills du dépôt, de 2 648 à 8 189 octets chacune, 23 765 en tout, lues quand la session juge que leur travail commence.
- **Interrogé à la demande** : `decisions.mjs`, `findings.mjs`, `ideas.mjs`, `map.mjs` ; la page des constats seule fait 301 440 octets, 64 erreurs de méthode et 103 bugs.
- **Ce qui pèse sur le contexte**, lu dans le journal de cette session même (2 534 appels du modèle, du 2026-12-03 au 2026-12-08) : environ 243 000 tokens de contexte par appel en moyenne, dont `CLAUDE.md` fait environ 1 % ; les résultats des outils font 1,55 Mo sur la session, dont 84 % sont la sortie du shell.
- **Ce qui a échoué** : M064 a répété M019 alors que sa règle se trouvait dans une skill chargée (I027). La leçon était dans le contexte ; elle n’a pas été rappelée au moment où elle a frappé.

Ce qu’offre Claude Code, lu dans sa documentation le 2026-12-08 : un hook à chaque prompt (`UserPromptSubmit`) dont la sortie rejoint le contexte, au plus 10 000 caractères ; un hook avant un outil (`PreToolUse`), filtré par le nom de l’outil et par un `if` sur la commande (`Bash(git commit *)`), qui peut ajouter du contexte ou refuser l’appel avec une raison que Claude lit ; un hook après un outil (`PostToolUse`), et après un résumé (`SessionStart`, source `compact`).

## Les options

- **k0. Comme aujourd’hui**, la référence.
- **k1, un `CLAUDE.md` plus léger** : les règles du propriétaire gardées, chaque procédure et chaque piège qu’une skill ou un hook tient déjà sortis du fichier, pour que moins soit porté à chaque appel.
- **k2, un hook à chaque prompt** : les constats dont le prompt contient les mots, une ligne chacun (identifiant et première phrase), trois au plus, rien quand aucun ne correspond (la première voie d’I027).
- **k3, des hooks aux moments** : avant un commit, un push, le lancement d’un benchmark, l’écriture d’une décision ou d’un protocole, et une estimation donnée au propriétaire là où un outil la marque, les leçons étiquetées pour ce moment, une ligne chacune ; et un refus là où une règle peut être vérifiée par du code (un commit dont le journal des vérifications ne finit pas par `all checks pass` et `exit 0`). Alimenté par un moment donné à chaque erreur de méthode dans `findings.md`, que lit `findings.mjs --moment <nom>` (la troisième voie d’I027).
- **k4, une skill lue avant une estimation, un plan ou une promesse au propriétaire** (la deuxième voie d’I027) : son chargement est le choix du modèle, qu’un rejeu ne peut pas montrer ; mesurée en phase 2 seulement.
- **k5, un plafond sur ce que rend une commande** (idée I028, ajoutée par le propriétaire le 2026-12-08, avant toute mesure) : un hook avant chaque commande du shell garde sa sortie entière dans un fichier et rend ses premières et dernières lignes au-delà d’un budget d’octets, avec le chemin du fichier. Son coût est la deuxième lecture qu’impose une sortie coupée ; le rejeu compte les sorties qu’il couperait et la commande suivante de la session qui relit la même chose.
- Chaque combinaison gardée est mesurée comme une option, et chaque partie seule (constat M043).

## Phase 1, le rejeu (des minutes, rien d’autre que le dépôt)

- **Les moments** : à chaque erreur de méthode (M001 à M064) sont donnés, avant que toute option soit construite, le moment où elle a frappé et une action qui le représente, un prompt du propriétaire ou une commande écrite comme elle le serait. Commités dans `bench/lessons/moments.json`.
- **Le journal** : les prompts et les commandes de cette session, lus là où ils sont et jamais commités, puisque ce sont les mots du propriétaire ; ce qui est commité, ce sont leurs comptes et les chiffres.
- **Pour chaque option**, en rejouant le journal et les moments à travers ses hooks :
  1. **rappel** : la part des moments où la leçon attendue est dans le contexte, montrée par un hook ou, pour k0, dans `CLAUDE.md` ou une skill chargée depuis le dernier résumé ;
  2. **bruit** : les lignes montrées que le moment ne demandait pas ;
  3. **tokens** : les octets portés à chaque appel, et ceux ajoutés sur le journal, en moyenne par appel et au plus ;
  4. **temps** : le temps de chaque hook par appel, médiane et 95e centile, mesuré deux fois (constat M054).

## Phase 2, les sessions (des heures, et des tokens du compte : sur le feu vert du propriétaire)

La voie d’I021 : trois tâches fixes, chacune avec un piège des constats sur son chemin (une portée à estimer, une mesure à lancer après un commit, une décision à faire entrer), lancées dans de nouvelles sessions sous k0 et sous l’option que garde la phase 1, deux passes chacune. Mesuré depuis les événements de chaque session : tokens, appels d’outils, temps, et si le piège a été évité. La phase 1 donne ce qui atteint le contexte ; seule la phase 2 montre si c’est suivi.

## Les critères, enregistrés maintenant

- **Rappel** : au moins 80 % des moments, et plus que k0.
- **Bruit** : au plus une ligne non demandée à un moment, médiane sur les moments, et rien de montré à neuf appels sur dix du journal.
- **Tokens** : ce qui est porté à chaque appel pas plus que k0 ; ce qu’ajoutent les hooks sur le journal au plus 300 octets par appel en moyenne, 2 000 au plus.
- **Temps** : un hook au plus 100 ms par appel en médiane, mesuré deux fois, la borne essayée deux fois sur le même code avant de compter.
- **k5** : au moins 15 % des octets pesés du shell gagnés une fois comptées les deuxièmes lectures qu’il impose, au budget que le rejeu trouve le meilleur parmi 2 000, 4 000 et 8 000 octets ; aucune sortie des vérifications, dont les dernières lignes décident d’un commit, coupée.
- **Rien de perdu** : chaque règle de `CLAUDE.md` aujourd’hui atteignable à son moment, par le fichier, une skill ou un hook.
- **Phase 2**, si elle est lancée : pas plus de tokens par tâche que k0, et chaque piège évité là où k0 l’a rencontré.

## Ce que ceci ne peut pas montrer, dit maintenant

- Le journal est celui d’une session, les moments étiquetés par la session qui a fait les erreurs : un biais vers ce dont elle se souvient.
- La phase 1 montre ce qui est mis devant le modèle, pas ce qu’il en fait ; M064 est cet écart.
- Les tokens sont comptés en octets ; le tokenizer du modèle n’est pas lancé ici.

## Registre

### Écart : k3d (2026-12-09, après le premier rejeu de la phase 1, avant que k3d soit mesurée)

Le premier rejeu a trouvé les leçons de k3 à 89 % des moments quand chaque ligne étiquetée est montrée, neuf lignes de trop en médiane ; 30 % à trois lignes. Ajoutée sur le feu vert du propriétaire, avant toute mesure : **k3d**, la détection de k3 avec une ligne par moment au lieu d’une ligne par leçon, chaque leçon étiquetée pour ce moment citée par son identifiant (`bench/lessons/digests.json`, écrit à la main), montrée une fois par moment jusqu’au résumé suivant. Mesurée comme enregistré, seule et avec k5 à 2 000 octets (constat M043) ; son rappel est la part des moments dont la ligne cite la leçon, son bruit zéro ligne par construction, si bien que ses octets disent ce qu’elle coûte.

### L’estimation derrière k5 (2026-12-08, avant qu’aucune option soit construite)

Lu dans le journal de cette session, 1 059 sorties du shell, 1,32 Mo, sur 16 résumés. Chaque octet pèse autant de fois que d’appels du modèle le suivent avant le résumé suivant : ainsi pesées, les sorties du shell font environ 66 millions de tokens sur les quelque 615 millions de contexte que lisent les appels de la session, environ 11 %. La lecture en fait l’essentiel (`grep` 36 %, `sed -n` 21 %, `cat` 3 % des octets), puis la sortie des benchmarks (22 %) ; les vérifications, déjà écrites dans un journal, font 2 %. Une sortie sur dix fait la moitié des octets. Un plafond à 2 000 octets retirerait 43 % des octets pesés, à 4 000 octets 24 %, à 8 000 octets 9 % : au plus 2,5 à 4,6 % du contexte de la session, avant les deuxièmes lectures qu’il impose. Une estimation, pas une mesure : les tokens comptés comme le quart des octets.
