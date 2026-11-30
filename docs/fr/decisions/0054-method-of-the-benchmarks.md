# 0054 : La méthode des bancs

_Original anglais : [../../en/decisions/0054-method-of-the-benchmarks.md](../../en/decisions/0054-method-of-the-benchmarks.md)._

_Statut : choisie par le propriétaire le 2026-11-30, ses sept choix écrits avec leurs preuves pour qu’ils puissent être étudiés et jugés plus tard ; à construire avant les mesures des décisions 0052 et 0053. Une décision sur la façon dont le projet mesure, non sur le compilateur : rien de ceci ne change un module._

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

- **Quoi** : chaque ratio sur lequel une décision tranche est donné avec un intervalle à 95 % de sa médiane, par rééchantillonnage de ses tours (un bootstrap de 10 000 tirages, écrit dans le script, sans paquet) ; chaque protocole dit, d’après son contrôle A/A, le plus petit effet que ses tours peuvent distinguer du bruit. Un verdict tient ou est réfuté seulement quand l’intervalle est d’un seul côté du seuil ; sinon il est indéterminé (constat M001).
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

## Dans quel ordre

1. **Tout de suite, avec cette décision** : l’affirmation du README corrigée à ce qui est mesuré (M050) ; les constats M049 et M050 consignés.
2. **Avant les mesures de 0052 et 0053** : C1, C2 et C7, puisque ces décisions produiraient sinon des chiffres du genre que celle-ci corrige.
3. **Ensuite** : C4, C3, C5 et C6, dans cet ordre, chacun dans son propre commit, chacun sous les vérifications du projet.

## Comment cette décision sera jugée

Le 2027-01-31, ou dès que les décisions 0052 et 0053 ont leurs verdicts, au premier des deux, les comptes du tableau ci-dessus sont refaits par les commandes qu’il donne, et mis à côté de ceux-ci :

- pages de résultats écrites depuis, chacune avec son JSON : 100 % ;
- scripts de banc exécutés par la CI : 36 sur 36, ou chacun de ceux qui existent ;
- chiffres des README dans le registre : 100 %, aucun de plus de 30 jours sans une issue ouverte ;
- verdicts de 0052 et 0053 donnés avec leurs intervalles ;
- dépendances hors de la liste : aucune, ou chacune sous une exception écrite ;
- les cinq programmes extérieurs mesurés.

Un compte qui n’est pas atteint est dit tel, avec pourquoi, dans l’enregistrement de cette décision ; un choix qui coûte plus qu’il ne donne est rouvert par une décision à lui.

## Ce que ceci ne peut pas faire, dit maintenant

Elle rend les chiffres traçables et leurs limites explicites ; elle ne fait pas d’une machine plusieurs, ni des auteurs du projet des juges neutres. Des intervalles de 21 tours sur une machine partagée restent larges : certains verdicts seront indéterminés qu’une meilleure machine trancherait. Une série hebdomadaire sur les machines de la CI est bruyante aussi : elle détecte une dérive de 10 % ou plus, non moins.

## Enregistrement

_À venir : chaque choix à mesure qu’il est installé, avec son commit._
