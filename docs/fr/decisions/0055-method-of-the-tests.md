# 0055 : La méthode des tests

_Original anglais : [../../en/decisions/0055-method-of-the-tests.md](../../en/decisions/0055-method-of-the-tests.md)._

_Statut : **ouverte** : la première partie de sa référence est mesurée (`bench/tests-method`), le reste et les cibles sont à venir. Protocole de la référence enregistré le 2026-11-30, avant toute mesure ; ses définitions essayées sur une première version (constat M003). Demandée par le propriétaire le 2026-11-30 : les tests et leur rigueur peuvent-ils atteindre un niveau mesuré de stabilité et de sûreté. Comme la décision 0054 pour les bancs : d’abord ce que valent les tests, mesuré ; puis des cibles, enregistrées avant tout changement ; puis chaque changement, mesuré face à la référence._

## Contexte

Ce qu’a le dépôt, compté le 2026-11-30 à `f0e4de3` :

- environ 354 tests Rust dans les crates et 30 fichiers de tests ; 131 fichiers de tests de diagnostics ; 46 fichiers de tests JavaScript ; 151 tests de bout en bout dans 38 fichiers, 34 s ici ;
- le test différentiel (`crates/perasc-driver/tests/differential.rs`), à quatre voies, 150 graines dans la CI, 2 000 à la main ; son générateur assemble 66 formes d’instruction écrites à la main ;
- trois cibles de fuzzing (`fuzz/fuzz_targets` : `lex`, `parse`, `pipeline`), 60 minutes chaque nuit ;
- le vérificateur de l’IR en release, l’allocateur de débogage ;
- des mutations faites à la main, trois à cinq pour chaque optimisation (constat M015), deux fois trouvées passantes là où les tests avaient un trou (constat M027, et les deux de la décision 0051).

Ce qui n’est pas mesuré : combien de fautes les tests attraperaient ; quel code aucun test n’exécute ; ce que coûte chaque étape des vérifications (environ 30 minutes par commit dans cette session, commits de documentation compris) ; combien de fois un test échoue sans faute (les constats F106 et F226 ont trouvé deux courses) ; ce que le générateur peut atteindre.

## La référence, enregistrée maintenant

Chaque mesure par un script ou une commande commités, sa sortie gardée dans `bench/tests-method/` avec le commit et la machine (décision 0054, C1).

1. **La force, par mutation** (Just, Jalali, Inozemtseva, Ernst, Holmes et Fraser, _Are Mutants a Valid Substitute for Real Faults in Software Testing?_, FSE 2014 : le score de mutation d’une suite de tests est corrélé aux fautes réelles qu’elle détecte). `cargo mutants` 27.1.0, installé dans le conteneur depuis crates.io, un outil Rust que la règle permet et aucune dépendance du dépôt. Pour `perasc-syntax`, `perasc-check`, `perasc-ir`, `perasc-codegen-wasm` et `perasc-codegen-js`, un échantillon systématique d’un mutant sur dix (`--shard 0/10`), 756 des 7 533 qu’elles contiennent : échantillonner au hasard garde le sens du score pour une fraction de son coût (Zhang, Gligoric, Marinov et Khurshid, _Operator-Based and Random Mutant Selection: Better Together_, ASE 2013). Chaque mutant testé par les tests de sa propre crate ; les mutants de `perasc-ir` et de `perasc-codegen-wasm` qui survivent, testés de nouveau par les tests de tout l’espace de travail (`--test-workspace=true --iterate`), puisque le test différentiel vit dans `perasc-driver`. Le score est attrapés sur attrapés et manqués, avec son intervalle de Wilson à 95 % ; les mutants non viables et les délais dépassés rapportés à part. Chaque mutant qui survit est listé : c’est un endroit qu’aucun test n’atteint.
2. **La couverture** : `cargo llvm-cov` 0.9.2, avec le composant `llvm-tools`, `--workspace`, les lignes et régions qu’exécutent les tests de chaque crate. La couverture dit ce qui s’exécute, non ce qui est vérifié : elle est rapportée à côté du score de mutation, jamais à sa place.
3. **Le coût** : `scripts/time-checks.mjs`, chaque étape des vérifications qu’exécute un commit, dans l’ordre, le cache chaud, deux fois ; le temps écoulé de chaque étape.
4. **La stabilité** : la suite de bout en bout exécutée 20 fois d’affilée, le compilateur release construit une fois avant ; chaque échec gardé avec son journal. Un test qui échoue une fois est une course jusqu’à preuve du contraire (`CLAUDE.md`), consigné comme constat ; aucun n’est sauté ni mis en quarantaine.
5. **La portée du générateur** : `generator_reach`, un test ignoré de `differential.rs` lancé à la demande, compte les sortes d’IR (chaque instruction, expression et opérateur, les nombres lus comme une seule sorte) que produisent 2 000 graines, écrites et optimisées, face à celles que produisent les modules du dépôt ; les sortes manquées sont listées.

Rien qui utilise le processeur ne tourne pendant la mesure 3 (constat M032) ; les mesures 1, 2, 4 et 5 ne chronomètrent rien sur quoi repose un verdict, et tournent l’une après l’autre.

## Ce qui suit la référence, dit maintenant

D’après la référence, avant tout changement, un amendement enregistre les cibles et la date à laquelle elles sont jugées : un score de mutation pour chaque crate, les sortes que le générateur doit atteindre, la part de séries de bout en bout permises en échec (zéro, tout échec étant un constat), et le temps que peuvent prendre les vérifications. Puis chaque changement, chacun mesuré face à la référence par les mêmes scripts :

- **un générateur tiré de la grammaire et des types de Peras**, à côté des 66 formes : des programmes typés aléatoires, comme Csmith le fait pour C (Yang, Chen, Eide et Regehr, _Finding and Understanding Bugs in C Compilers_, PLDI 2011), et des programmes équivalents modulo leurs entrées (Le, Afshari et Su, _Compiler Validation via Equivalence Modulo Inputs_, PLDI 2014) ;
- **un second oracle pour l’abaissement** : les mêmes programmes générés construits comme module managed et comme module owned, deux compilations d’un même source, leurs résultats comparés (constat M026) ;
- **des graines qui avancent** : une série nocturne du test différentiel dont les graines partent de la date, sur un budget de temps, chaque graine qui échoue gardée comme test ;
- **la stabilité suivie** : la suite de bout en bout exécutée plusieurs fois chaque nuit, ses échecs comptés ;
- **le coût des vérifications**, si la référence montre une étape qui domine : un changement proposé au propriétaire, qui décide, les vérifications de la CI jamais réduites.

Non proposé, dit maintenant : la validation de traduction des optimisations (Necula, _Translation Validation for an Optimizing Compiler_, PLDI 2000 ; Lopes, Lee, Hur, Liu et Regehr, _Alive2_, PLDI 2021), l’état de l’art, demande un solveur SMT ; ceux qui sont mûrs sont écrits en C++, ce que la règle des dépendances interdit.

## Ce que ceci ne peut pas montrer, dit maintenant

Un score de mutation mesure les tests face aux fautes qu’injecte un outil, non face à celles que fait une personne ; un échantillon d’un sur dix donne le score dans son intervalle, non chaque mutant. La couverture compte ce qui s’exécute. Vingt séries trouvent une course qui échoue souvent, non une qui échoue une fois sur mille. Les références n’ont pas été vérifiées auprès de leurs éditeurs dans cette session, dont le réseau ne pouvait les atteindre : elles le sont avant d’être citées ailleurs.

## Enregistrement

_À venir : la référence, puis les cibles._
