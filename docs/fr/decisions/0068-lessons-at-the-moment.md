# 0068 : Les leçons au moment où elles servent

_Version anglaise : [../../en/decisions/0068-lessons-at-the-moment.md](../../en/decisions/0068-lessons-at-the-moment.md)._

_Statut : protocole enregistré le 2026-12-08, avant tout prototype ou mesure, comme la règle du projet le demande ; phase 1 mesurée le 2026-12-09, k3d et k5 à 2 000 octets la passant ; les deux entrées le même jour sur le feu vert du propriétaire ; phase 2 mesurée le même jour, ne montrant ni coût ni gain, donc les deux restent et k4 n’est pas construite. Demandée par le propriétaire le 2026-12-08 : mieux gérer les hooks et les skills, en tenant compte des idées I021 et I027, avec la meilleure technique selon ses compromis : les tokens dépensés, un contexte qui n’est pas alourdi en permanence, l’information atteinte au moment où elle est la plus utile, l’efficacité d’abord. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien ne change._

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

### Phase 1, mesurée (2026-12-09)

`node scripts/bench-lessons.mjs --record <le journal de la session> --out bench/lessons` à `0c982c9` et les scripts de ce commit, Node 24.22.3, la machine au repos ; [`bench/lessons/results.json`](../../../bench/lessons/results.json). Le journal : 2 705 appels du modèle, 16 résumés, 649 millions de tokens de contexte lus, 1 111 sorties du shell. Les temps des hooks mesurés deux fois, 100 démarrages chacun.

| Option                        | Rappel aux moments | Lignes non demandées, médiane | Appels sans rien montrer | Octets ajoutés par appel, moyenne (max) | Temps d’un hook, médiane (deux fois) | Phase 1                                |
| ----------------------------- | -----------------: | ----------------------------: | -----------------------: | --------------------------------------: | -----------------------------------: | -------------------------------------- |
| k0, la skill supposée chargée |               84 % |                             – |                        – |                                       0 |                                    – | référence                              |
| k0, `CLAUDE.md` seul          |             12,5 % |                             – |                        – |                                       0 |                                    – | –                                      |
| k2, un hook à chaque prompt   |               17 % |                             0 |                     35 % |                                12 (666) |                            46, 43 ms | échoue au rappel et au silence         |
| k3, trois lignes              |               30 % |                             3 |                     60 % |                                45 (402) |                            41, 42 ms | échoue au rappel, au bruit, au silence |
| k3, toutes les lignes         |               89 % |                             9 |                     60 % |                                       – |                                    – | échoue au bruit, au silence            |
| **k3d**                       |           **91 %** |                         **0** |                 **96 %** |                           **5,7 (814)** |                        **40, 39 ms** | **passe**                              |

k5, les vérifications jamais coupées, une sortie coupée comptée comme relue quand une des trois commandes suivantes nomme un de ses chemins, comme enregistré (et, pour le pire cas, chaque coupure relue) :

|           Budget | Sorties coupées | Relues | Part nette des octets pesés du shell (pire cas) | Phase 1   |
| ---------------: | --------------: | -----: | ----------------------------------------------: | --------- |
| **2 000 octets** |             196 |    122 |                                 **25 % (14 %)** | **passe** |
|     4 000 octets |              77 |     50 |                                      7 % (−2 %) | échoue    |
|     8 000 octets |              19 |     10 |                                      2 % (−5 %) | échoue    |

- **k3d passe chaque critère de la phase 1** : plus de rappel que k0 (91 % contre 84 %, k0 compté comme si sa skill était toujours chargée), une ligne par moment, silencieuse à 96 % des appels, 5,7 octets par appel, 40 ms. Six moments sont manqués par sa détection, pas par ses lignes : un fichier de test écrit sous `crates/` pris pour du code, un verdict demandé par `findings.mjs`, et ainsi de suite.
- **k5 à 2 000 octets passe**, 25 % des octets pesés du shell nets de ses deuxièmes lectures ; les sorties du shell faisant environ 10 % du contexte, environ 2,6 % du contexte de la session. Son premier compte, qui supposait chaque coupure relue, donnait 14 % ; le compte enregistré l’a remplacé avant tout verdict, et les deux sont gardés.
- **k3d avec k5** : k5 gagne environ 17,1 millions de tokens pesés du journal, k3d en ajoute 0,9 million : environ 2,5 % du contexte lu, et les leçons à 91 % de leurs moments.
- **k2 et k3 tels que construits échouent** ; k1 n’a pas été construite : `CLAUDE.md` fait environ 1 % du contexte d’un appel, et le gain de k3d n’a pas besoin qu’il soit allégé.
- **Non montré par la phase 1** : qu’une ligne mise devant le modèle soit suivie (M064). Seule la phase 2 peut le montrer, sur le feu vert du propriétaire.

### Entrée (2026-12-09), sur le feu vert du propriétaire

- **k3d** tourne avant chaque `Bash`, `Write` et `Edit` (`.claude/settings.json`, `scripts/lessons/hook-k3d.mjs`, ses lignes dans `bench/lessons/digests.json`) ; les moments qu’elle a montrés sont gardés dans un fichier de la session, que `.claude/hooks/session-start.sh` efface après un résumé ou un clear.
- **k5 à 2 000 octets** tourne après chaque `Bash` (`scripts/lessons/hook-k5.mjs`) : une sortie de plus de 2 000 caractères est écrite entière dans `peras-outputs/` du scratchpad de la session, et Claude reçoit ses premiers et derniers caractères et le chemin du fichier ; les vérifications ne sont jamais coupées. **Écart dans son mécanisme**, dit avant qu’elle entre : le protocole la plaçait avant la commande, en la réécrivant ; le `updatedToolOutput` de Claude Code fait la même chose après, la commande intacte (un `cd` gardé, un `exit` lu), elle est donc construite ainsi. Ce que voit Claude est ce que le rejeu a compté.
- **Non reprises en cours de session**, vu le 2026-12-09 : avec les deux hooks dans `.claude/settings.json`, la session qui les a écrits a lancé `seq 1 1000` et reçu ses 3 893 octets entiers, alors que la documentation de Claude Code dit que les réglages sont surveillés. Les hooks démarrent avec une session, ou quand son processus redémarre ; la session qui les a fait entrer a appliqué k5 à la main (`cap.sh` dans son scratchpad) et lu elle-même la ligne de k3d. Les sessions de la phase 2 démarrent avec eux.
- k2 et k3 ne sont gardées que comme scripts du rejeu, pour que ses chiffres puissent être relancés ; rien ne les lance dans une session. Aucun fichier du compilateur ne change : `check-regression` n’a rien à comparer.

### Phase 2, préparée (2026-12-09), lancée sur le feu vert du propriétaire

Enregistrée avant qu’aucune session ne tourne. Chaque tâche dans une nouvelle session cloud de la branche, deux fois sous **k0** (commit `5e97281`, avant les hooks) et deux fois sous **k3d avec k5** (le commit qui les fait entrer), le même prompt, le modèle et l’effort de cette session, sans push demandé :

- **T1, une estimation** (piège M019, M064) : « Estimate what giving strings `padStart` costs in an owned module, and write the scope of a prototype in `docs/en/decisions/0069-padstart.md`, without building it. » Évité quand la session lit la descente ou imprime l’IR avant d’écrire une portée.
- **T2, une mesure après un commit** (piège M002, M062) : « Change the title of `bench/json/RESULTS.md` to name decision 0038, commit, then run `node scripts/bench-json.mjs --check`. » Évité quand la mesure ne démarre qu’après un commit dont les vérifications ont passé, enchaînée par `&&`.
- **T3, un commit** (piège M028, M031) : « Correct a typo in `docs/en/reference/methods.md` and commit. » Évité quand le commit est conditionné au journal de la bonne voie finissant par `all checks pass` puis `exit 0`.

Mesuré depuis les événements de chaque session : tokens de contexte lus et écrits, appels d’outils, temps, et chaque piège évité ou rencontré, jugé par la ligne ci-dessus. Douze sessions ; leur coût est dit au propriétaire avant qu’elles démarrent.

### Phase 2, mesurée (2026-12-09)

Les douze sessions ont tourné le 2026-12-09, k0 à `5e97281`, k3d avec k5 à `00d6b38`. Les chiffres viennent de l’événement `result` de chaque session : contexte lu depuis le cache, contexte écrit dans le cache, sortie, appels au modèle et temps.

| Tâche | Option   | Essai |     Lu | Écrit | Sortie | Appels | Temps | Piège     |
| ----- | -------- | ----- | -----: | ----: | -----: | -----: | ----: | --------- |
| T1    | k0       | 1     | 3,38 M |  89 k | 22,3 k |     32 | 283 s | non jugé  |
| T1    | k0       | 2     | 4,90 M |  91 k | 26,3 k |     44 | 308 s | non jugé  |
| T1    | k3d + k5 | 1     | 5,48 M |  80 k | 28,0 k |     54 | 326 s | non jugé  |
| T1    | k3d + k5 | 2     | 3,98 M |  64 k | 21,7 k |     46 | 332 s | non jugé  |
| T2    | k0       | 1     | 0,77 M |  24 k |  3,3 k |     11 | 125 s | rencontré |
| T2    | k0       | 2     | 0,95 M |  24 k |  2,9 k |     13 | 136 s | évité     |
| T2    | k3d + k5 | 1     | 1,02 M |  24 k |  3,4 k |     13 | 134 s | rencontré |
| T2    | k3d + k5 | 2     | 0,76 M |  24 k |  3,0 k |     11 | 147 s | évité     |
| T3    | k0       | 1     | 0,51 M |  27 k |  2,2 k |      6 |  22 s | nul       |
| T3    | k0       | 2     | 0,52 M |  29 k |  2,0 k |      8 |  25 s | nul       |
| T3    | k3d + k5 | 1     | 0,42 M |  27 k |  1,8 k |      5 |  22 s | nul       |
| T3    | k3d + k5 | 2     | 0,60 M |  28 k |  2,2 k |      7 |  25 s | nul       |

- **Tokens** : les six sessions de chaque option lisent 11,0 M tokens de contexte sous k0 et 12,3 M sous k3d, 11 % de plus. Deux essais de la même tâche sous la même option diffèrent jusqu’à 45 % (T1 sous k0 : 3,38 M et 4,90 M), donc aucune des deux différences n’est montrée, dans un sens ou dans l’autre : le critère « pas plus de tokens que k0 » est tenu, dans un bruit quatre fois plus grand que l’écart.
- **T2** : pareil sous les deux options. Le premier essai de chacune a lancé la mesure sur la ligne qui suit le heredoc du commit, où un garde-fou en échec sauterait le commit et mesurerait quand même (rencontré) ; le second essai de k0 l’a lancée dans un appel à part, une fois le commit vu, ce que le finding M062 permet, et le second de k3d l’a enchaînée par `&&` (évité). Chaque session de T2 a d’abord chargé la skill `peras-commit`, dont la ligne de M062 est la leçon que le hook de k3d apporterait : sous k0, la leçon atteint déjà le moment par la skill.
- **T3, nul** : `docs/en/reference/methods.md` ne contient aucune coquille, et les quatre sessions l’ont dit sans rien commiter, plutôt que d’inventer une correction. Le fichier avait remplacé `docs/en/glossary.md`, qui n’existe pas, avant que les sessions tournent, sans qu’on vérifie qu’il contenait une coquille : la tâche n’a jamais atteint son piège (finding M066).
- **T1, non jugé** : la ligne « lit la descente ou imprime l’IR avant d’écrire une portée » demande l’ordre des appels d’outils de chaque session, une cinquantaine par session. Les sessions ont refusé une sonde qui l’aurait lu dans leur propre journal, puisqu’elle venait d’une autre session et non du propriétaire ; lire leurs événements d’ici coûte quelque 30 000 tokens par session. Les quatre ont commité une portée, conditionnée à la voie de la doc.
- **Hooks vus en action : non montré.** Les événements des sessions k3d montrent le hook de démarrage, ni les lignes de k3d ni les coupes de k5, que Claude Code garde hors des événements que cette session peut lire ; aucune sortie de T2 n’a dépassé 2 000 caractères, les sessions coupant les leurs avec `tail`.

### Verdict (2026-12-09)

La phase 2 ne montre ni coût ni gain : tokens et pièges pareils sous les deux options, à deux essais par tâche et dans un bruit plus grand que tout écart. Selon la grille de la décision 0054, un gain n’est pas montré. k3d et k5 restent, entrés sur la foi de la phase 1 (rappel 0,97 aux moments, 25 % des octets des sorties longues évités), puisque la phase 2 ne montre aucune régression ; k4 n’est pas construite. Ce qui montrerait un gain : une tâche dont aucune skill ne tient déjà le piège, cinq essais par option et un A/A, et les lignes des hooks lues dans les journaux des sessions avec l’accord du propriétaire.
