# 0059 : Les génériques et les méthodes entre fichiers

_Original anglais : [../../en/decisions/0059-generics-and-methods-across-files.md](../../en/decisions/0059-generics-and-methods-across-files.md)._

_Statut : étape (a) installée le 2026-12-02 (enregistrement ci-dessous) ; (b) et (c) à venir. Protocole enregistré le 2026-12-02, avant tout prototype et toute mesure, sous la grille de la décision 0054 ; demandée par le propriétaire le 2026-12-02, le premier des grands chantiers que la feuille de route laisse ouverts (phase 5, « generics next »). Selon la règle du propriétaire du 2026-11-17, chaque étape doit être une amélioration, jamais une régression ; une qui ne l’est pas n’installe rien._

## Contexte

Ce qui existe, lu avant d’écrire ceci (constat M020) :

- **La décision 0022** compile chaque fichier `.peras` d’une compilation en un seul module WebAssembly. Un fichier importe les fonctions, structures et énumérations qu’un autre exporte, comme des signatures que donne le vérificateur de l’autre fichier (`perasc_check::ImportedFn`, `ExportedTypes`), et l’abaissement atteint une fonction importée par son nom dans la table des fonctions de l’autre fichier (`Lowering::register`, `Names::exported`).
- **Ce qui ne passe pas**, lu dans le code et dans `agents/today.md` : les méthodes d’une structure ou d’une énumération importée (un `impl` dans le fichier qui déclare le type ; `E0215` sur l’appel dans le fichier qui l’importe, les méthodes étant rangées par type dans le vérificateur, `Checker::methods`, et abaissées par l’indice que le vérificateur donne à chaque fonction dans son propre fichier, `Lowering::method_callee`) ; les structures et énumérations génériques (`ExportedTypes::pending`, `E0244` « generic »), qui doivent être refaites pour chaque type à partir de leur source ; les fonctions génériques, qu’un module owned ne peut pas exporter du tout (`E0230`, ses exports étant ceux de JavaScript), alors qu’un autre fichier Peras pourrait les prendre.
- **Ce que cela coûte aujourd’hui** : `bench/frame/framebuffer-f3.peras` est écrit en fonctions libres, puisqu’une scène dans un autre fichier ne pouvait pas appeler ses méthodes (`agents/today.md`, décision 0047) ; et aucune bibliothèque de conteneurs génériques ne peut s’écrire une fois et s’importer.

## Les options

- **g0, rien** : des fonctions libres à la place des méthodes, un conteneur réécrit dans chaque fichier.
- **g1, ce qu’est un type passe avec lui**, en trois étapes, chacune mesurée et installée seule :
  - **(a)** importer une structure ou une énumération importe ses méthodes, comme une classe apporte ses méthodes en TypeScript ; rien à écrire que l’import ;
  - **(b)** une structure ou une énumération générique est importée et refaite dans le fichier qui l’importe pour chaque type où elle sert, à partir de la source du fichier qui la déclare, avec ses méthodes ;
  - **(c)** une fonction générique est importée par un autre fichier Peras, refaite là pour chaque type, et toujours refusée comme export vers JavaScript (`E0230`).

Une forme qui importe les méthodes par leur nom, `import { Rect, Rect.area }`, n’est pas construite : c’est une syntaxe qu’aucun utilisateur de TypeScript ne connaît, et le fichier d’une méthode décide déjà des méthodes qu’a le type ; c’est dit ici pour que son absence soit un choix.

## Ce qui est mesuré, enregistré maintenant

Pour chaque étape :

1. **Les mêmes résultats** : le test différentiel (`crates/perasc-driver/tests/differential.rs`, la séparation de chaque programme en deux fichiers de la décision 0022) gagne ce qu’apporte l’étape, une structure avec des méthodes déclarée dans le fichier de bibliothèque et appelée depuis la racine pour (a), une structure générique pour (b), une fonction générique pour (c) ; 2 000 graines, le programme séparé contre le programme en un fichier, et une fois avec l’étape cassée exprès (constat M015). De bout en bout, un programme écrit en deux fichiers donne ce qu’il donne en un, avec les deux allocateurs.
2. **Le même module** : un programme en deux fichiers et le même programme en un compilent en des modules dont l’exécution prend le même temps, un A/B dans un seul processus (constat M017), 21 tours, trois séries, le fichier unique chronométré contre lui-même (A/A) ; pour (a), le framebuffer de la décision 0047 avec ses méthodes dans un fichier de bibliothèque et une scène dans un autre, contre la scène et le framebuffer en un fichier.
3. **Le coût** : `check-regression` : chaque module des bancs et des exemples identique, aucun n’utilisant encore ce qu’apporte l’étape ; le temps et la taille du compilateur.
4. **La facilité** : le même programme écrit avec g0 et avec l’étape : lignes, notions à apprendre, erreurs rencontrées en l’écrivant, avec leurs codes.

## Les critères, enregistrés maintenant

Une étape s’installe quand : les programmes séparés donnent les résultats du fichier unique sur chaque graine, et l’étape cassée exprès fait échouer le test ; le temps du module en deux fichiers est au plus 1,10 de celui du module en un fichier, ou dans son bruit A/A, l’intervalle du bon côté ; chaque module existant identique ; le temps du compilateur au plus 1,05, sa croissance donnée. De g0 et d’une étape qui tient ceci, l’étape, sauf si son programme est plus long ou demande plus de notions que celui de g0.

## Ce que ceci ne peut pas montrer, dit maintenant

Les programmes sont ceux du projet ; un moteur et une machine pour l’A/B, dont un module identique dans son code par construction n’a pas besoin de plus. Si les utilisateurs trouvent les méthodes là où ils les attendent n’est pas mesuré.

## Enregistrement

- **2026-12-02, l’étape (a) construite, mesurée et installée.** Importer une structure ou une énumération en prend les méthodes : le vérificateur exporte les méthodes de chaque type non générique avec leurs signatures (`ExportedTypes::methods`, les siennes et celles qu’il a prises), et un import les prend comme méthodes du type ici, après les fonctions propres du fichier, pour que celles-ci gardent les indices de l’arbre syntaxique, et de nouveau après les fonctions importées, dont les signatures peuvent amener un type ; l’abaissement garde les méthodes de chaque unité par type et par nom (`Names::methods`) et atteint une méthode importée par la table de l’unité d’où elle vient, si bien qu’un fichier qui ne rencontre le type que dans la fonction d’un autre fichier les atteint aussi ; un module managed n’en prend aucune, ses méthodes étant compilées dans le WebAssembly. Deux erreurs trouvées en route et corrigées : les méthodes d’abord prises avant les fonctions propres du fichier, qui avaient alors les signatures d’autres fonctions (E0210 sur un programme correct) ; et un type rencontré seulement par une fonction importée, dont les méthodes n’étaient pas prises.
  - **Point 1** : le `Pair` du test différentiel a trois méthodes, deux de même signature, déclarées dans le fichier de bibliothèque et appelées depuis la racine par une instruction générée ; 2 000 graines passent, et un abaissement qui prend `heft` pour `weight` échoue à la comparaison des résultats (un abaissement qui prenait une méthode pour une autre de signature différente échouait plus tôt, au vérificateur de l’IR). De bout en bout, `methods_cross_with_their_type` : trois fichiers, la racine ne rencontrant `Rect` et `Turn` que dans les fonctions d’un fichier intermédiaire, une méthode avec `self`, une avec `inout self`, une sans, une d’énumération, donnent les résultats d’un fichier sans bloc laissé vivant ; `a_managed_module_takes_no_methods` : `E0215`.
  - **Point 2** : le module d’un programme en deux fichiers est celui du programme en un, **octet pour octet** : le cas réduit, 3 338 octets, et le plasma de la décision 0047 écrit avec des méthodes (`bench/frame/plasma-methods.peras` important `bench/frame/framebuffer-methods.peras`), 7 022 octets, contre le même en un fichier. Un module identique compte pour 1,000 (constat M037), si bien que l’A/B enregistré ne mesure rien de plus et n’a pas été lancé ; dit ici comme un écart au protocole.
  - **Point 3** : contre `87aac8e`, les 323 modules identiques, le temps du compilateur à 1,004 (0,927 à 1,069), le compilateur plus grand de 39 424 octets.
  - **Point 4** : le plasma fait 79 lignes avec des fonctions libres et 79 avec des méthodes ; son import nomme 2 noms au lieu de 5 (`Framebuffer, Rgba8` pour `Framebuffer, framebuffer, rgba, setPixel, byteAt`) ; aucune notion à apprendre, les méthodes étant celles d’un fichier ; aucune erreur rencontrée en l’écrivant. Il donne l’image du plasma en fonctions libres, `3|479824870` sur trois images.
  - **Ce que donnent les critères : l’étape (a) s’installe** : chaque graine et chaque cas comme un fichier, l’étape cassée qui échoue, le module identique, chaque module existant identique, le temps du compilateur sous 1,05, et un programme ni plus long ni demandant plus.

_À venir : l’étape (b), puis (c)._
