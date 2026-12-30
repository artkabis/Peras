# 0054 : La méthode des bancs

_Original anglais : [../../en/decisions/0054-method-of-the-benchmarks.md](../../en/decisions/0054-method-of-the-benchmarks.md)._

_Statut : **ouverte** : C1 à C3 sont construits, C4 à C8 ne le sont pas, la grille de C8 étant appliquée à la main. Choisie par le propriétaire le 2026-11-30, ses sept choix écrits avec leurs preuves, et un huitième, C8, la règle du propriétaire du 2026-11-30 selon laquelle seule compte une mesure qui remplit la grille, pour qu’ils puissent être étudiés et jugés plus tard ; à construire avant les mesures des décisions 0052 et 0053. Une décision sur la façon dont le projet mesure, non sur le compilateur : rien de ceci ne change un module._

## Pourquoi cette décision existe

Les décisions 0049 à 0053 ont montré que les méthodes du projet sont solides et que ce qui les entoure ne l’est pas : un chiffre ne peut pas toujours être retrouvé, refait, ni montré faux. Le propriétaire, le 2026-11-30 : une décision repose sur l’honnêteté des mesures qui la quantifieront plus tard, et ce n’était pas le cas. Chaque choix ci-dessous répond à un fait du dépôt, compté le 2026-11-30 à `8fb8119`, pour que celui qui jugera cette décision puisse compter de nouveau.

## Ce que le dépôt a montré, compté

| Fait                                                                                                      | Compte au 2026-11-30                                                                                                                                                                 | Comment le recompter                               |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Scripts de banc, `scripts/bench-*.mjs`                                                                    | 36                                                                                                                                                                                   | `ls scripts/bench-*.mjs`                           |
| Parmi eux, exécutés par la CI, même en `--check`                                                          | 26 ; non exécutés : `bench-bugs`, `bench-canvas`, `bench-closures`, `bench-frame`, `bench-history`, `bench-long-run`, `bench-narrow`, `bench-next`, `bench-options`, `bench-putback` | chaque nom cherché dans `.github/workflows/*.yml`  |
| Pages de résultats, `bench/*/RESULTS.md`                                                                  | 47                                                                                                                                                                                   | `git ls-files 'bench/*/RESULTS.md'`                |
| Parmi elles, sans aucun commit nommé                                                                      | 15                                                                                                                                                                                   | une page sans empreinte de 7 chiffres hexadécimaux |
| Parmi elles, avec un contrôle A/A                                                                         | 21                                                                                                                                                                                   | une page qui nomme `again` ou `A/A`                |
| Commits sur `crates/` depuis le 2026-11-10, quand la plupart des pages datent du 2026-11-10 au 2026-11-17 | 56                                                                                                                                                                                   | `git log --since=2026-11-10 -- crates`             |
| Mesures dont le script n’a pas été gardé                                                                  | décisions 0049 et 0051, le plancher de F229                                                                                                                                          | leurs enregistrements (constat M048)               |
| Processeurs rencontrés par les sessions                                                                   | deux, Xeon à 2,10 et 2,30 GHz, 4 cœurs, machines virtuelles partagées                                                                                                                | les lignes `Machine:`                              |
| Moteurs                                                                                                   | V8 sous Node et dans Chromium ; WebKit dans un job de CI ; aucun Firefox                                                                                                             | `.github/workflows/ci.yml`                         |
| Dispersion des tours d’un programme                                                                       | P2, décision 0051 : ratios de 0,71 à 1,32 autour d’une médiane d’environ 1                                                                                                           | les tableaux de la décision 0051                   |
| Dépendances contraires à la règle « Rust seulement, pas même dans un banc »                               | `assemblyscript` 0.28.20 (avec une `binaryen` nightly), `binaryen` 132.0.0 : environ 206 Mo sur 540 dans `node_modules`                                                              | `package.json` ; constat M049                      |
| Une affirmation publique plus large que ses mesures                                                       | `README.md` : « Peras runs at the speed of Rust », d’après huit noyaux du 2026-11-10, là où l’étang est à 0,89 de la vitesse de Rust, P2 à 0,79 et le jardin à 1,11                  | constat M050                                       |

## Les choix

Chaque choix dit ce qu’il est, le fait auquel il répond, ce qui a été pesé contre lui, comment il est appliqué, et comment il sera jugé.

### C1. Chaque mesure peut être refaite

- **Quoi** : chaque script qui produit un chiffre qu’utilise une décision ou une page est commité dans `scripts/`, jamais laissé dans un bloc-notes ; chaque série écrit, à côté de sa page, un fichier JSON avec le commit, la machine, les versions de Node, de Chromium et de Rust, les options, et les temps bruts de chaque tour, pas seulement les médianes.
- **Répond à** : 15 pages sans commit ; trois mesures dont le script est perdu (M048).
- **Pesé contre** : ne garder que les pages, comme aujourd’hui, ce qui ne coûte rien et laisse un chiffre devenir invérifiable.
- **Appliqué par** : `scripts/check-results.mjs`, dans `pnpm run check`, qui échoue sur une page de résultats sans son JSON, ou un JSON sans commit, machine et tours. Les 47 pages déjà là y sont listées comme exceptions, chacune avec sa date ; une exception est retirée quand son banc est relancé.
- **Jugé par** : la part des pages avec leur JSON, 100 % pour chaque page écrite après cette décision ; les exceptions restantes, en baisse.

### C2. Un verdict dit ce que sa méthode peut détecter

- **Quoi** : chaque ratio sur lequel une décision tranche est donné avec un intervalle à 95 % de sa médiane, par rééchantillonnage de ses tours (un bootstrap de 10 000 tirages, écrit dans le script, sans paquet) ; chaque protocole dit, d’après au moins trois séries A/A à son nombre de tours, le plus petit effet qu’elles peuvent distinguer du bruit, la plus grande de leurs demi-largeurs, et prend assez de tours pour qu’il vaille au plus la moitié de la distance de 1 à son seuil (mesuré plus bas : une série ne suffit pas). Un verdict tient ou est réfuté seulement quand l’intervalle est d’un seul côté du seuil ; sinon il est indéterminé (constat M001).
- **Répond à** : des médianes et des extrêmes seulement ; un seuil de 0,95 dans la dispersion de P2 ; 26 pages sur 47 sans contrôle A/A.
- **Pesé contre** : plus de tours seulement, qui resserrent la dispersion mais ne disent rien de ce qui reste ; un test de significativité, qui dit si, non combien.
- **Appliqué par** : un module partagé, `scripts/stats.mjs`, utilisé par chaque script qui compare ; un protocole sans son plus petit effet détectable n’est pas enregistré.
- **Jugé par** : les décisions 0052 et 0053 tranchées avec des intervalles ; la part des nouveaux protocoles qui disent leur plus petit effet détectable, 100 %.

### C3. Un chiffre public reste vrai, ou il est corrigé

- **Quoi** : un registre, `bench/CLAIMS.md` et son jumeau français, liste chaque chiffre qu’affirment les README et le site, avec le fichier de résultats et le commit dont il vient. Un job de la CI, chaque semaine, relance les bancs que nomme le registre, sur les machines de la CI, toutes les versions dans une seule série, et ouvre une issue quand un ratio a bougé de plus de 10 % par rapport au chiffre affirmé ou quand un chiffre a plus de 30 jours. Une affirmation trouvée fausse est corrigée le jour où elle est trouvée, comme un bug (la règle du propriétaire du 2026-11-25).
- **Répond à** : l’affirmation du README sur Rust et AssemblyScript (M050) ; des chiffres du 2026-11-10 encore affirmés après 56 commits.
- **Pesé contre** : relancer chaque banc à chaque commit, ce que le temps de la CI ne permet pas ; compter sur les auteurs pour le remarquer, ce qui a échoué.
- **Appliqué par** : `scripts/check-claims.mjs`, dans `pnpm run check`, qui échoue sur un chiffre des README absent du registre.
- **Jugé par** : chaque chiffre des README dans le registre ; les issues qu’ouvre le job hebdomadaire, et combien de temps chacune reste ouverte.

### C4. Chaque script de banc tourne dans la CI

- **Quoi** : les dix scripts absents de la CI gagnent un `--check`, petites tailles, résultats comparés, et y tournent ; `bench-long-run` avec quelques tranches.
- **Répond à** : 10 scripts sur 36, parmi eux ceux des décisions 0047 à 0051, qui peuvent casser sans être vus.
- **Pesé contre** : ne les lancer qu’avant une décision, comme aujourd’hui.
- **Appliqué par** : `scripts/check-readme.mjs` étendu pour échouer sur un `scripts/bench-*.mjs` qu’aucun workflow n’exécute.
- **Jugé par** : 36 sur 36, et le temps de la CI, rapporté avant et après.

### C5. Un second processeur et les autres moteurs

- **Quoi** : les comparaisons qui affirment un ratio tournent aussi sur un runner GitHub macOS, ARM, avec Chromium et WebKit, et dans Firefox par le Playwright épinglé, chaque série rapportant des ratios dans ses propres tours, jamais des millisecondes d’une machine à l’autre (constat M016).
- **Répond à** : une seule famille de processeur, des machines partagées, V8 seul.
- **Pesé contre** : une machine dédiée, que le projet n’a pas ; un seul moteur, qui ne dit rien des utilisateurs de Safari et de Firefox.
- **Appliqué par** : la matrice du job dans `ci.yml`.
- **Jugé par** : si un verdict sur x86 et V8 tient sur ARM et dans les autres moteurs ; un verdict qui ne tient pas est dit tel dans sa décision.

### C6. Des programmes que le projet n’a pas choisis

- **Quoi** : à côté des scènes du projet, des problèmes définis ailleurs et écrits par de nombreux langages : n-body, spectral-norm, fannkuch-redux, binary-trees et mandelbrot, comme les énonce le Computer Language Benchmarks Game, écrits en Peras, TypeScript et Rust, leurs tailles celles de leurs définitions.
- **Répond à** : des programmes tous choisis par le projet, qu’un lecteur ne peut mettre en regard de rien de connu.
- **Pesé contre** : les scènes du projet seules, qui montrent à quoi sert Peras, non comment il se compare.
- **Appliqué par** : leur script de banc, sous C1 à C4.
- **Jugé par** : les cinq écrits et mesurés ; leurs chiffres à côté de ceux des scènes, dans quelque sens qu’ils aillent.

### C7. Des dépendances que le build vérifie

- **Quoi** : la règle est écrite comme elle est voulue, et le build l’applique : le compilateur et son runtime ne dépendent que de Rust ; les outils JavaScript et TypeScript du dépôt sont permis par une liste fermée ; aucun concurrent ni aucune chaîne d’outils étrangère, sauf par une exception écrite avec la condition qui la termine. Le propriétaire écrit le texte de la règle.
- **Répond à** : AssemblyScript et `binaryen` installés contre la règle, sans être vus pendant 13 jours (M049).
- **Pesé contre** : la règle telle qu’elle est, que les propres outils du dépôt enfreignent à la lettre.
- **Appliqué par** : `scripts/check-dependencies.mjs`, dans `pnpm run check`, qui échoue sur une dépendance de `package.json`, des importeurs du fichier de verrouillage, ou un outil installé par un workflow, que la liste ne nomme pas.
- **Jugé par** : la vérification en place, et aucune dépendance trouvée plus tard qu’elle ait manquée.

### C8. Seule compte une mesure qui remplit la grille

- **Quoi** : le propriétaire, le 2026-11-30 : seules la qualité des bancs et une méthode scientifique au niveau des pairs et de l’état de l’art comptent pour les décisions du projet. Une mesure ne compte pour un verdict que si elle remplit chaque ligne de G1 à G8 ci-dessous ; une affirmation publique demande aussi G9 et G10. Une mesure qui manque une ligne est rapportée, avec la ligne qu’elle manque, et son verdict est « non montré », jamais « tient » ni « réfuté » (constat M001).

| Ligne | La mesure…                                                                                                                              | Repose sur                                                                                                                                                             |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1    | a un protocole enregistré avant elle, à un commit nommé, ses critères et ses seuils écrits alors                                        | le préenregistrement (Nosek, Ebersole, DeHaven et Mellor, _The Preregistration Revolution_, PNAS 115(11), 2018) ; constat M003                                         |
| G2    | a été faite par un script commité, dont les entrées sont commitées, à un commit nommé, le temps brut de chaque tour gardé               | C1 ; Collberg et Proebsting, 2016                                                                                                                                      |
| G3    | nomme la construction de chaque version et la passe explicitement                                                                       | constat M029                                                                                                                                                           |
| G4    | consigne la machine, les moteurs et leurs versions, les compilateurs et leurs options                                                   | Hoefler et Belli, 2015                                                                                                                                                 |
| G5    | a un contrôle A/A dans ses propres tours, et son plus petit effet détectable d’après au moins trois séries A/A                          | C2 ; Georges, Buytaert et Eeckhout, 2007 ; Kalibera et Jones, 2013 ; constat M042                                                                                      |
| G6    | donne chaque ratio sur lequel elle tranche avec son intervalle à 95 %, et ne tranche que quand l’intervalle est d’un seul côté du seuil | C2 ; Hoefler et Belli, 2015 ; Efron, 1979                                                                                                                              |
| G7    | alterne l’ordre de ses versions, dit comment elles sont chauffées, et ne fait rien tourner d’autre pendant ce temps                     | Mytkowicz, Diwan, Hauswirth et Sweeney, 2009 ; Barrett, Bolz-Tereick, Killick, Mount et Tratt, _Virtual Machine Warmup Blows Hot and Cold_, OOPSLA 2017 ; constat M032 |
| G8    | vérifie que chaque version donne le même résultat avant que tout temps soit pris                                                        | la pratique du projet depuis la décision 0013                                                                                                                          |
| G9    | montre en entier la version de chaque concurrent, telle qu’on l’écrit d’habitude et, là où il en existe une, écrite pour la vitesse     | Hoefler et Belli, 2015 ; constat M050                                                                                                                                  |
| G10   | a été refaite, au moins une fois sur un autre processeur ou moteur (C5), et son verdict y tient ou il est dit qu’il n’y tient pas       | la reproduction que demande l’évaluation des artefacts (ACM, _Artifact Review and Badging_) ; constat M048                                                             |

- **Répond à** : des verdicts rendus sur des médianes sans intervalles (décision 0051), sur des tours non gardés (0049, 0051), sur un plancher d’une autre session (M048), et une affirmation publique tirée de huit noyaux (M050).
- **Pesé contre** : juger chaque mesure sur la lecture des auteurs, comme avant, ce qui a laissé passer chaque défaut ci-dessus.
- **Appliqué par** : `scripts/check-protocols.mjs`, dans `pnpm run check`, qui échoue sur une décision dont l’enregistrement rend un verdict sans une ligne de la grille remplie pour sa mesure : chaque ligne un lien, vers le commit du protocole, le script, le JSON, les séries A/A, l’intervalle ; la grille est un tableau que remplit l’enregistrement de chaque décision.
- **Appliqué au passé** : chaque décision du dépôt qui rend un verdict mesuré est notée selon G1 à G8, dans un tableau de l’enregistrement de cette décision ; un verdict dont la mesure manque une ligne y est dit « non montré », l’enregistrement de la décision elle-même inchangé, et une affirmation des README qui repose sur lui est corrigée (C3).
- **Jugé par** : chaque verdict rendu après cette décision avec sa grille remplie ; la notation du passé faite, et combien de verdicts elle a fait passer à « non montré ».

## Sur quoi repose chaque choix

Trois sortes d’appuis, dits à part : ce que montrent des travaux publiés ; ce que le dépôt fait déjà ; ce qui a été mesuré pour cette décision. Les références ci-dessous n’ont pas été vérifiées auprès de leurs éditeurs dans cette session, dont le réseau ne pouvait les atteindre : chacune est à vérifier avant d’être citée ailleurs, comme le demande [la page de la recherche](../research.md), et à y déplacer une fois vérifiée.

### Travaux publiés

- **C1, des mesures qui peuvent être refaites.** Collberg et Proebsting, _Repeatability in Computer Systems Research_, Communications of the ACM 59(3), 2016 : des articles qu’ils ont examinés, une large part venait sans code qui puisse être construit, et donc avec des résultats que personne ne pouvait vérifier. Vitek et Kalibera, _Repeatability, Reproducibility, and Rigor in Systems Research_, EMSOFT 2011 : ils soutiennent que les résultats de la recherche en systèmes sont rarement refaits, et qu’un résultat qui ne peut l’être ne devrait pas être cru.
- **C2, des intervalles.** Georges, Buytaert et Eeckhout, _Statistically Rigorous Java Performance Evaluation_, OOPSLA 2007 : une moyenne ou une meilleure série sans intervalle menait à des conclusions qui changeaient avec la méthode ; ils donnent des intervalles à la place. Kalibera et Jones, _Rigorous Benchmarking in Reasonable Time_, ISMM 2013 (déjà sur la page de la recherche) : combien de répétitions demande un intervalle. Hoefler et Belli, _Scientific Benchmarking of Parallel Computing Systems_, SC 2015 : des règles pour rapporter, parmi elles les médianes et les intervalles non paramétriques. Efron, _Bootstrap Methods: Another Look at the Jackknife_, Annals of Statistics 7(1), 1979 : le bootstrap lui-même.
- **C5, d’autres processeurs et moteurs.** Mytkowicz, Diwan, Hauswirth et Sweeney, ASPLOS 2009 (déjà sur la page de la recherche) : un changement d’installation d’apparence anodine biaise les résultats, et le biais diffère d’une machine à l’autre. Jangda, Powers, Berger et Guha, _Not So Fast: Analyzing the Performance of WebAssembly vs. Native Code_, USENIX ATC 2019 : le coût de WebAssembly face au code natif différait entre Chrome et Firefox.
- **C6, des programmes que le projet n’a pas choisis.** Le Computer Language Benchmarks Game publie la définition et la taille de chaque problème, et des programmes dans de nombreux langages : un lecteur peut mettre un chiffre en regard de quelque chose de connu. Ses programmes sont natifs, non WebAssembly : seules ses définitions sont reprises, non ses temps.
- **C3 et C7** ne reposent sur aucun article : sur les constats M049 et M050 de ce dépôt.

### Ce que le dépôt fait déjà

- **Les 95 % et les 10 000 tirages de C2** sont ceux de la décision 0015 : `scripts/bench-stream.mjs` donne des intervalles à 95 % par un bootstrap hiérarchique de 10 000 tirages, graine 15. C2 étend à chaque comparaison ce qu’une décision a fait.
- **Le contrôle A/A de C2** est celui du constat M042, présent dans 21 pages sur 47.
- **Le `--check` de C4** est ce que 26 scripts exécutent déjà dans la CI.

### Mesuré pour cette décision

`scripts/aa-control.mjs`, commité avant la série (constat M002), construit P2 (`plasma-f3`) et le jardin deux fois chacun, même compilateur et même source, et les chronomètre face à eux-mêmes ; les tours bruts dans [`bench/method/aa-21.json`](../../../bench/method/aa-21.json) et [`bench/method/aa-63.json`](../../../bench/method/aa-63.json).

| Série          | Commit    | Tours | P2 : médiane (étendue), intervalle à 95 %, demi-largeur | Le jardin : médiane (étendue), intervalle à 95 %, demi-largeur |
| -------------- | --------- | ----: | ------------------------------------------------------- | -------------------------------------------------------------- |
| préliminaire 1 | `e848b5e` |    21 | 1,004 (0,856 à 1,239), 0,967 à 1,033, **0,033**         | 1,002 (0,929 à 1,062), 0,983 à 1,009, 0,013                    |
| préliminaire 2 | `e848b5e` |    63 | 0,997 (0,883 à 1,119), 0,987 à 1,002, 0,007             | 1,004 (0,933 à 1,064), 0,997 à 1,009, 0,006                    |
| 1              | `c326c41` |    21 | 1,001 (0,864 à 1,149), 0,993 à 1,004, **0,006**         | 0,995 (0,962 à 1,086), 0,982 à 1,013, 0,015                    |
| 2              | `c326c41` |    63 | 1,000 (0,833 à 1,154), 0,991 à 1,010, 0,009             | 0,998 (0,953 à 1,064), 0,991 à 1,000, 0,004                    |

Les deux séries préliminaires ont été faites par une première version du script, gardée telle qu’elle était dans [`bench/method/preliminary/`](../../../bench/method/preliminary/), avant qu’il soit commité : les mêmes constructions, tours et bootstrap ; elles sont gardées avec ce défaut, faites avant un commit (constat M002), et les deux séries d’après sont la mesure. Intel Xeon à 2,10 GHz, 4 cœurs, Node 24.22.3.

Ce que cela montre :

- **Une seule série A/A ne mesure pas le plus petit effet détectable : sa propre largeur varie.** Sur P2 en 21 tours, la demi-largeur valait 0,033 dans une série et 0,006 dans la suivante, un facteur cinq ; en 63 tours, 0,007 et 0,009. Le jardin, en 21 tours, 0,013 et 0,015 ; en 63, 0,006 et 0,004. Plus de tours resserrent l’intervalle et, tout autant, stabilisent sa largeur.
- **D’où la règle de C2, telle que mesurée** : le plus petit effet détectable d’un protocole est la plus grande demi-largeur d’au moins trois séries A/A à son nombre de tours, non d’une seule ; et il prend assez de tours pour qu’elle vaille au plus la moitié de la distance de 1 à son seuil. Pour P2 à 0,95 (une distance de 0,05), 21 tours ont donné une fois 0,033, plus que 0,025 : pas assez pour promettre un verdict ; 63 tours ont donné au plus 0,009 deux fois : assez, une troisième série pour le confirmer. Le jardin à 0,95 pourrait rester à 21 tours, à 0,015.
- **Ce que cela dit de la décision 0051**, dit maintenant et sans changer son enregistrement : ses tours n’ont pas été gardés (C1), aussi leur intervalle ne peut-il être calculé. Avec une demi-largeur de P2 en 21 tours entre 0,006 et 0,033, le 0,966 de c2 avait un intervalle qui pouvait atteindre 0,95 ou non : son verdict a pu être indéterminé plutôt que réfuté. Aucune option n’aurait été gardée de toute façon, puisqu’en garder une demandait que son critère tienne ; mais l’enregistrement aurait dit « non montré » là où il dit « non ».

### Les paramètres qui sont provisoires

- **Les 10 % du job hebdomadaire (C3)** et **ses 30 jours** sont fixés avant toute série hebdomadaire : le bruit des machines de la CI n’est pas encore mesuré. Ses quatre premières séries portent un contrôle A/A ; le seuil devient le plus grand de 10 % et du double de leur demi-largeur, et l’enregistrement dit lequel. Les 30 jours valent environ deux décisions au rythme de novembre (56 commits sur `crates/` en 20 jours) ; ils sont jugés avec le reste le 2027-01-31.

## Dans quel ordre

1. **Tout de suite, avec cette décision** : l’affirmation du README corrigée à ce qui est mesuré (M050) ; les constats M049 et M050 consignés.
2. **Avant les mesures de 0052 et 0053** : C1, C2, C7 et la vérification de C8, et la notation du passé de C8, puisque ces décisions produiraient sinon des chiffres du genre que celle-ci corrige.
3. **Ensuite** : C4, C3, C5 et C6, dans cet ordre, chacun dans son propre commit, chacun sous les vérifications du projet.

## Comment cette décision sera jugée

Le 2027-01-31, ou dès que les décisions 0052 et 0053 ont leurs verdicts, au premier des deux, les comptes du tableau ci-dessus sont refaits par les commandes qu’il donne, et mis à côté de ceux-ci :

- pages de résultats écrites depuis, chacune avec son JSON : 100 % ;
- scripts de banc exécutés par la CI : 36 sur 36, ou chacun de ceux qui existent ;
- chiffres des README dans le registre : 100 %, aucun de plus de 30 jours sans une issue ouverte ;
- verdicts de 0052 et 0053 donnés avec leurs intervalles ;
- dépendances hors de la liste : aucune, ou chacune sous une exception écrite ;
- les cinq programmes extérieurs mesurés ;
- chaque verdict rendu depuis avec sa grille de G1 à G10 remplie, et les décisions passées notées.

Un compte qui n’est pas atteint est dit tel, avec pourquoi, dans l’enregistrement de cette décision ; un choix qui coûte plus qu’il ne donne est rouvert par une décision à lui.

## Ce que ceci ne peut pas faire, dit maintenant

Elle rend les chiffres traçables et leurs limites explicites ; elle ne fait pas d’une machine plusieurs, ni des auteurs du projet des juges neutres. Des intervalles de 21 tours sur une machine partagée restent larges : certains verdicts seront indéterminés qu’une meilleure machine trancherait. Une série hebdomadaire sur les machines de la CI est bruyante aussi : elle détecte une dérive de 10 % ou plus, non moins.

## Enregistrement

- **2026-11-30, les preuves** : la section « Sur quoi repose chaque choix » ajoutée, ses séries A/A faites par `scripts/aa-control.mjs` à `c326c41` ; la règle de C2 précisée par elles.
- **2026-12-29, la première mesure de C3, enregistrée avant elle** (constat M110, idée I123, demandée par le propriétaire le même jour).
  - **Ce qui est mesuré de nouveau** : les dix résultats que les README, la page « Pourquoi Peras » et la carte de l’observatoire citent pour ce que Peras donne aujourd’hui, par leurs propres scripts, programmes et nombres de tours : `candle`, `bench-browser --contenders`, `bench-stream`, `demo`, `bench-data`, `bench-frame-par`, `bench-frame`, `bench-next`, `bench-garden`, `bench-web-bugs`. L’un après l’autre, dans une copie propre du commit qui contient ce texte, avec son perasc, rien d’autre sur le processeur. Ce qu’une décision a mesuré pour choisir entre des options (`bench/arena`, `bench/putback`) est son registre, pas une affirmation sur Peras aujourd’hui, et garde sa date.
  - **C1 pour ces dix** : chacun écrit désormais à côté de sa page un JSON avec le commit, la machine, Node, le navigateur, la date et chaque tour (`scripts/run-record.mjs`).
  - **Avant et après, deux questions tenues à part.** Ce que disent les pages : les résultats remplacés sont gardés dans `2026-11/` à côté des nouveaux, et un chiffre est montré avec celui qu’il remplace et les deux dates. Entre les deux mesures le compilateur a changé, et aussi Chromium, Node et peut-être le processeur : leur différence n’est jamais dite celle du compilateur. Ce que le compilateur a gagné : `scripts/bench-history.mjs`, les mêmes programmes tels qu’écrits aujourd’hui, compilés par des versions de perasc de la première à celle d’aujourd’hui, dans les mêmes tours d’une même page ; ses versions, ses programmes et ses tours sont enregistrés avec le script, avant sa mesure.
  - **Ce qui sera dit** : chaque chiffre, meilleur ou pire, à la place de l’ancien. Un rapport qui a bougé de moins de 10 %, le seuil de C3, est dit n’avoir pas bougé. Une phrase des README qui ne tient plus est récrite le même jour.
  - **Connu avant** : `bench-next`, mesuré le 16 décembre ; pour les autres rien n’a été regardé, seulement leur `--check`.
- **2026-12-29, après le premier passage à `3625fd2` et avant le deuxième : deux écarts.**
  - **Trois passages, pas un.** C2 dit qu’une série ne suffit pas, et le premier passage le montre : dans `bench-browser` le rival en Rust, à la source inchangée, prend 2,4 fois son temps de novembre sur `grayscale`. Les dix mesures sont faites trois fois, à trois moments, chaque passage gardé dans `2026-12/run-1` à `run-3` ; la page du haut est le dernier passage, et un chiffre des README est la médiane des trois, avec leur étendue là où elle dépasse 10 %.
  - **Un chiffre plus lent est demandé au compilateur avant d’être dit.** L’image du jardin prend 1 003 ms là où elle en prenait 769 en novembre, celles de TypeScript et de Rust comme alors. Dans une même page du Chromium d’aujourd’hui, le module du compilateur de novembre et celui d’aujourd’hui prennent le même temps, 1 070 et 1 070 ms (0,997) : le compilateur ne l’a pas ralentie ([constat F435](../findings.md)).
- **2026-12-29, `bench-history`, enregistré avant sa mesure** : douze versions de perasc, de la première qui a produit du WebAssembly (4 novembre) à celle d’aujourd’hui, environ une par semaine ; les dix modules derrière les pages ci-dessus, 17 programmes, tels qu’écrits aujourd’hui ; 3 séries de 21 tours après 2, dans Chromium, une page neuve par programme et par série, l’ordre tiré à chaque tour, le module d’aujourd’hui chargé deux fois pour l’A/A. La référence est `7bfd693`, 12 novembre, dont le compilateur a donné les chiffres du README. Un gain ou une perte est dit du compilateur quand son intervalle à 95 % exclut 1 et que son écart à 1 dépasse celui de l’A/A ; il est dit non montré sinon. Un programme qu’une version ancienne refuse, ou dont le résultat n’est pas celui de TypeScript, compte depuis la première version qui l’exécute.
- **2026-12-29, les résultats : trois passages** à `3625fd2` et `a62559f`, le même perasc et les mêmes mesures ; les pages de novembre dans `2026-11/`, les deux premiers passages dans `2026-12/`, à côté de chaque page. La vitesse de Peras rapportée à celle de son rival, médianes des passages :

| Vitesse rapportée à celle du rival                                 | Novembre | 29 décembre | Les passages |
| ------------------------------------------------------------------ | -------: | ----------: | -----------: |
| le zoom du jardin, temps du TypeScript habituel sur celui de Peras |     8,51 |        6,70 |  5,99 à 6,90 |
| le zoom du jardin, celui du TypeScript optimisé                    |     1,06 |        0,84 |  0,83 à 0,88 |
| le hachage, celui du JavaScript le plus rapide                     |     5,41 |        5,45 |  5,41 à 5,52 |
| une image en gris, celui du JavaScript le plus rapide              |     3,88 |        1,47 |  1,43 à 2,04 |
| des appels brefs, celui de JavaScript                              |     0,67 |        0,72 |  0,72 à 0,73 |
| un flux CSV, celui du TypeScript habituel                          |     4,04 |        4,03 |  4,00 à 4,18 |
| un flux CSV, celui du TypeScript optimisé                          |     2,27 |        2,27 |  2,21 à 2,36 |
| 1 500 000 particules, celui du TypeScript habituel                 |     5,99 |        5,60 |  5,41 à 7,11 |
| un tableau de bord, celui du TypeScript simple                     |     2,52 |        2,64 |  2,62 à 2,76 |
| une image pleine sur quatre cœurs, celui du TypeScript habituel    |     1,53 |        1,35 |  1,29 à 1,83 |
| une image pleine sur quatre cœurs, celui des Web Workers           |     0,86 |        1,03 |  0,94 à 1,11 |
| un calculateur d’itinéraires, celui du TypeScript habituel         |     1,53 |        1,56 |  1,49 à 1,57 |
| une liste de notes, celui du TypeScript habituel                   |     0,17 |        0,95 |  0,94 à 0,99 |
| un registre, celui du TypeScript habituel                          |     0,63 |        0,65 |  0,63 à 0,69 |
| une scène de particules, celui du TypeScript habituel              |     0,47 |        0,67 |  0,66 à 0,69 |
| une image pleine, celui du TypeScript habituel                     |     0,56 |        0,57 |  0,57 à 0,65 |
| l’image du jardin, celui de TypeScript                             |     1,19 |        0,93 |  0,89 à 1,06 |
| l’image du jardin, celui de Rust                                   |     1,11 |        0,84 |  0,83 à 0,85 |

De ces 18 chiffres, 3 sont meilleurs de plus de 10 %, 6 moins bons, 9 n’ont pas bougé. Les passages montrent ce qu’une seule mesure cache : l’image sur quatre cœurs prend 0,55 à 0,78 du temps de TypeScript, selon les cœurs que prête la machine partagée.

- **2026-12-29, ce que le compilateur a gagné**, `bench-history` à `35bd44d`, 12 versions, 17 programmes, 3 séries de 21 tours, son A/A à 2 % près, sauf pour les notes, un module managed dont le moteur ramasse les miettes quand il veut (41 %) : depuis le 12 novembre, ou la première version qui les exécute, une liste de notes 0,30 (0,27 à 0,31), une scène de particules 0,78 (0,78 à 0,79), un tableau de bord 0,95 (0,94 à 0,97) ; les autres sont à 3 % près là où ils étaient (l’ensemble de Mandelbrot, à 0,99, passe la règle dans cette série, et ne la passait pas dans la première, à `a62559f`, qui donne sinon les trois mêmes). L’essentiel de ce que le tableau dit meilleur ou moins bon vient donc du navigateur et de la machine. Des dix modules, 6 ne compilaient pas le 12 novembre. Un module owned pèse 5 à 18 % de plus ([constat F436](../findings.md)). [Chaque version](../../../bench/history/RESULTS.md).
- **2026-12-29, C1 et C3 tels que construits, et C4 qui reste.** `scripts/check-claims.mjs`, dans `pnpm run check`, lit les pages de résultats que lient les README, « Pourquoi Peras » et la page du jardin : chacune a à côté d’elle le relevé de sa mesure, ou est le registre d’une décision, listé avec son jour. Les pages sont le registre : `bench/CLAIMS.md` n’est donc pas écrit. Une tâche hebdomadaire (`claims.yml`) échoue quand l’une a plus de 30 jours, et GitHub le dit au propriétaire, à la place d’une issue ; elle ne refait pas les mesures, puisque le bruit d’une machine de la CI dirait un mouvement là où il n’y en a pas. C4 reste ouvert : `bench-history` est dans la CI, 38 scripts sur 73 ne sont dans aucune de ses tâches.

_À venir : chaque choix à mesure qu’il est installé, avec son commit._
