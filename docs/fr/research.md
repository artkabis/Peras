# La recherche derrière Peras

_Version anglaise, qui fait foi : [../en/research.md](../en/research.md)._

Les choix de conception de Peras reposent sur des travaux publiés et relus par des pairs. Cette page les recense : pour chaque choix, l’article, ce qu’il montre, ce qu’il ne montre pas, et où Peras l’applique. Elle recense aussi les travaux qui vont contre certaines parties du projet, car ils en fixent les limites autant que les autres en fixent la conception.

## Comment lire cette page

- **Un article étaye un choix ; il ne prouve pas que Peras a raison.** Chaque article a étudié son propre sujet : Rust, JavaScript, un allocateur pour systèmes temps réel. Ce que Peras affirme de lui-même repose sur ses propres tests et bancs d’essai, liés depuis chaque entrée.
- **Chaque référence a été vérifiée** auprès de la notice de l’éditeur ou de la page des auteurs : auteurs, titre, conférence ou revue, année, DOI quand il existe. Chaque résultat cité ici vient du résumé de l’article ou de sa présentation publiée. Aucun chiffre n’est donné qui n’y ait été lu.
- **Les travaux qui vont contre le projet figurent aussi ici**, dans [l’adoption et ses risques](#ladoption-et-ses-risques).

## La sûreté mémoire sans ramasse-miettes

**La possession peut être rendue sûre.** Jung, Jourdan, Krebbers et Dreyer, _RustBelt: Securing the Foundations of the Rust Programming Language_, POPL 2018 ([DOI 10.1145/3158154](https://doi.org/10.1145/3158154)).

- **Montre** : la première preuve formelle, vérifiée par machine, de la sûreté d’un sous-ensemble réaliste de Rust, et les conditions qu’une bibliothèque utilisant `unsafe` doit remplir pour rester sûre.
- **Ne montre pas** : quoi que ce soit sur le vérificateur de Peras. Peras suit la sémantique de valeurs mutables, pas les références de Rust, et n’a pas encore de preuve formelle. Ses vérifications sont éprouvées par des tests UI, un vérificateur de l’IR qui contrôle chaque libération, l’allocateur de débogage et une cible de fuzz.
- **Dans Peras** : `inout`, `sink` et les vérifications de possession ([mémoire](guide/memory.md), [architecture](architecture.md)).

**Des valeurs sans références peuvent se compiler en code efficace.** Racordon, Shabalin, Zheng, Abrahams et Saeta, _Implementation Strategies for Mutable Value Semantics_, Journal of Object Technology 21(2), 2022.

- **Montre** : des stratégies pour compiler la sémantique de valeurs mutables, étudiée sur un noyau de Swift, en code natif efficace : les valeurs de taille fixe sur la pile, où les optimisations ordinaires s’appliquent, et la copie à l’écriture pour les conteneurs.
- **Ne montre pas** : la vitesse de Peras, qui est mesurée à part ([bancs d’essai](../../bench/README.fr.md)).
- **Dans Peras** : la raison pour laquelle aucune durée de vie ne s’écrit ([spécification](spec.md)).

## Les vérifications statiques attrapent des bugs

Gao, Bird et Barr, _To Type or Not to Type: Quantifying Detectable Bugs in JavaScript_, ICSE 2017 ([DOI 10.1109/ICSE.2017.75](https://doi.org/10.1109/ICSE.2017.75)).

- **Montre** : sur des bugs publics de projets JavaScript, TypeScript 2.0 et Flow en auraient chacun signalé environ 15 % avant leur publication, entre 11,5 % et 18,5 % à 95 % de confiance.
- **Ne montre pas** : que des règles plus strictes, comme celles de Peras, remboursent leur coût d’apprentissage. Aucune étude ne le mesure pour Peras.
- **Dans Peras** : aucune conversion implicite, pas de `any`, un `match` exhaustif, vérifiés dans les deux modes.

## WebAssembly comme cible

**Pourquoi WebAssembly.** Haas, Rossberg, Schuff, Titzer, Holman, Gohman, Wagner, Zakai et Bastien, _Bringing the Web up to Speed with WebAssembly_, PLDI 2017 ([DOI 10.1145/3062341.3062363](https://doi.org/10.1145/3062341.3062363)).

- **Montre** : la motivation, la conception et la sémantique formelle de WebAssembly, et une première expérience de ses implémentations. JavaScript y est décrit comme une cible de compilation inégale.
- **Dans Peras** : les modules owned se compilent en WebAssembly ([décision 0001](decisions/0001-webassembly-backend.md)).

**WebAssembly n’est pas toujours plus rapide.** Jangda, Powers, Berger et Guha, _Not So Fast: Analyzing the Performance of WebAssembly vs. Native Code_, USENIX ATC 2019.

- **Montre** : sur les programmes de SPEC CPU, WebAssembly tournait en moyenne 45 % (Firefox) à 55 % (Chrome) plus lentement que le code natif. Les résultats antérieurs proches de la parité venaient de petits noyaux scientifiques.
- **Dans Peras** : la vitesse se mesure, elle ne se suppose pas. Une fonction passe de `.apeiron` à `.peras` après une mesure. `scripts/bench-managed.mjs` montre pourquoi : un module owned est 1,7 à 1,9 fois plus rapide que le JavaScript écrit à la main pour compter des mots, et 6 fois plus lent sur une boucle dont il doit copier les tableaux JavaScript à l’aller et au retour ([banc des modules managed](../../bench/README.fr.md#modules-managed-benchmanaged)).

## L’allocateur

Masmano, Ripoll, Crespo et Real, _TLSF: A New Dynamic Memory Allocator for Real-Time Systems_, ECRTS 2004 ([DOI 10.1109/EMRTS.2004.1311009](https://doi.org/10.1109/EMRTS.2004.1311009)).

- **Montre** : Two-Level Segregated Fit alloue et libère en temps constant, borné pour les systèmes temps réel.
- **Dans Peras** : les modules de production utilisent TLSF ([décision 0002](decisions/0002-tlsf-allocator.md)).

## Les tables de hachage

**Des clés choisies pour entrer en collision.** Crosby et Wallach, _Denial of Service via Algorithmic Complexity Attacks_, USENIX Security 2003.

- **Montre** : une nouvelle classe de dénis de service à faible débit, par des entrées qui font tomber les structures de données de programmes courants dans leur pire cas.

**Un hachage à clé pour les entrées courtes.** Aumasson et Bernstein, _SipHash: a Fast Short-Input PRF_, INDOCRYPT 2012 (LNCS 7668, p. 489–508).

- **Montre** : une famille de fonctions pseudo-aléatoires rapides sur les entrées courtes, conçue pour les tables de hachage protégées contre l’inondation de hachage.
- **Dans Peras** : les tables et les ensembles hachent avec SipHash-1-3 sous une clé tirée pour chaque instance ([décision 0005](decisions/0005-maps-and-sets.md)).

**Des métadonnées à côté des cases.** Kulukundis, _Designing a Fast, Efficient, Cache-friendly Hash Table, Step by Step_, CppCon 2017 (les tables suisses d’Abseil).

- **Montre** : une table de hachage qui garde quelques bits de chaque hachage à côté de ses cases, pour que la plupart des sondages se décident sans lire les entrées, en SIMD sur des groupes de cases.
- **Dans Peras** : essayé pour les tables à clés de 32 bits, la clé gardée dans l’index ; 4 à 11 % plus rapide sur le tableau de bord à 4 000 000 de lignes, sous le critère enregistré, et retiré ([décision 0018](decisions/0018-large-maps.md)).

## Lire les données vite

**Du texte décimal au flottant le plus proche.** Clinger, _How to Read Floating Point Numbers Accurately_, PLDI 1990 (p. 92–101).

- **Montre** : un algorithme qui trouve toujours la meilleure approximation binaire d’un nombre décimal, un problème qu’aucune arithmétique de précision fixe ne résout seule.
- **Dans Peras** : `parseF64` calcule le cas courant exactement en WebAssembly par son chemin rapide, et demande le `Number` de l’hôte au-delà ([méthodes](reference/methods.md)).

**Des nombres lus au gigaoctet par seconde.** Lemire, _Number Parsing at a Gigabyte per Second_, Software: Practice and Experience 51(8), 2021, p. 1700–1727 ([DOI 10.1002/spe.2984](https://doi.org/10.1002/spe.2984)).

- **Montre** : du texte décimal lu en flottant le plus proche à environ un gigaoctet par seconde sur des processeurs 64 bits, en optimisant le cas courant d’au plus 19 chiffres, sans perte d’exactitude.
- **Dans Peras** : la voie pour lire chaque `parseF64` en WebAssembly, sans demander à l’hôte ([décision 0016](decisions/0016-faster-from-the-literature.md)).

**La structure trouvée plusieurs octets à la fois.** Langdale et Lemire, _Parsing Gigabytes of JSON per Second_, The VLDB Journal 28(6), 2019 ([DOI 10.1007/s00778-019-00578-5](https://doi.org/10.1007/s00778-019-00578-5)).

- **Montre** : un analyseur JSON qui valide et traite des gigaoctets par seconde sur un cœur, avec un quart ou moins des instructions d’un analyseur de référence, en utilisant largement les instructions SIMD.
- **Dans Peras** : la voie pour chercher un séparateur 16 octets à la fois dans `split` ([décision 0016](decisions/0016-faster-from-the-literature.md)).

**L’UTF-8 validé vite.** Keiser et Lemire, _Validating UTF-8 in less than one instruction per byte_, Software: Practice and Experience 51(5), 2021 ([DOI 10.1002/spe.2940](https://doi.org/10.1002/spe.2940)). La règle elle-même : le standard Unicode, chapitre 3, table 3-7, _Well-Formed UTF-8 Byte Sequences_.

- **Montre** : l’UTF-8 validé en SIMD à moins d’une instruction par octet, le cas courant de l’ASCII le plus rapide.
- **Dans Peras** : des octets donnés là où un `String` est attendu sont vérifiés par la table 3-7, seize octets ASCII à la fois ([décision 0020](decisions/0020-text-as-bytes.md)).

## Retirer le travail que le programme n’a pas demandé

**Pas de liste intermédiaire.** Coutts, Leshchinskiy et Stewart, _Stream Fusion: From Lists to Streams to Nothing at All_, ICFP 2007 (p. 315–326).

- **Montre** : une déforestation automatique, par transformations équationnelles, qui fusionne plus de fonctions que la fusion raccourcie d’avant, plis à gauche et listes imbriquées compris.
- **Dans Peras** : `for (const part of text.split(sep))` parcourt les morceaux sans le tableau (constat F206) ; les caractères de `split("")` sont les suivants ([décision 0016](decisions/0016-faster-from-the-literature.md)).

**Un calcul fait deux fois, fait une fois.** Morel et Renvoise, _Global Optimization by Suppression of Partial Redundancies_, Communications of the ACM 22(2), 1979.

- **Montre** : l’élimination des redondances et la sortie des invariants de boucle traitées comme un seul problème, la suppression des calculs partiellement redondants, par analyse de flot de données.
- **Dans Peras** : une seule recherche pour `has` ou `get` suivi de `get` ou `set` de la même clé (constat F210, [décision 0016](decisions/0016-faster-from-the-literature.md)) ; un `set` qui reçoit l’entrée trouvée par la recherche ([décision 0017](decisions/0017-aggregating-without-copies.md)).

**Les objets qui ne s’échappent pas.** Choi, Gupta, Serrano, Sreedhar et Midkiff, _Escape Analysis for Java_, OOPSLA 1999.

- **Montre** : une analyse de flot de données, sur un graphe de connexion, qui trouve les objets qui ne survivent pas à la méthode qui les crée, pour les allouer sur sa pile.
- **Dans Peras** : un tableau de vues qui ne quitte pas le corps d’une boucle, et un `Option` rendu puis déballé aussitôt, n’ont pas besoin d’un bloc du tas à chaque fois (constats F208, F209).

**Les régions.** Tofte et Talpin, _Region-Based Memory Management_, Information and Computation 132(2), 1997, p. 109–176.

- **Montre** : la mémoire allouée et libérée par régions, les points d’allocation et de libération inférés par une analyse de types et d’effets, sans ramasse-miettes.

**La réutilisation.** Reinking, Xie, de Moura et Leijen, _Perceus: Garbage Free Reference Counting with Reuse_, PLDI 2021.

- **Montre** : un comptage de références précis qui ne garde que les données vivantes, prouvé sûr et sans déchets, dont l’analyse de réutilisation change du code fonctionnel en mises à jour sur place.
- **Ne montre pas** : quoi que ce soit sur la possession de Peras, qui ne compte pas de références ; la réutilisation d’un bloc libéré juste avant une allocation de sa taille s’y applique tout de même.
- **Dans Peras** : le tableau d’une boucle réutilisé d’une itération à l’autre (constat F208).

**La réutilisation dans un cadre.** Lorenzen et Leijen, _Reference Counting with Frame Limited Reuse_, ICFP 2022.

- **Montre** : une valeur défaite puis refaite comme une mise à jour de la même mémoire, la réutilisation limitée à ce que le cadre d’une fonction peut prouver.
- **Dans Peras** : `let p = m.get(k).unwrapOr(…)`, des changements, puis `m.set(k, p)` : l’entrée lue là où elle est et mise à jour avec une seule recherche (constat F216, [décision 0017](decisions/0017-aggregating-without-copies.md)).

**La déforestation.** Wadler, _Deforestation: Transforming Programs to Eliminate Trees_, Theoretical Computer Science 73(2), 1990, p. 231–248.

- **Montre** : une transformation qui retire les structures intermédiaires qu’un programme ne construit que pour les consommer.
- **Dans Peras** : les entiers d’un gabarit écrits dans sa chaîne sans chaîne à eux ([décision 0017](decisions/0017-aggregating-without-copies.md)) ; une clé construite seulement pour être cherchée ne l’est pas encore.

## Les flottants en texte

Adams, _Ryū: Fast Float-to-String Conversion_, PLDI 2018 ([DOI 10.1145/3192366.3192369](https://doi.org/10.1145/3192366.3192369)).

- **Montre** : un algorithme, avec une preuve de correction, qui écrit le texte décimal le plus court dont on relit le même flottant.
- **Dans Peras** : `toString()` sur les flottants écrit ce même texte le plus court, aujourd’hui en le demandant au `String()` de JavaScript. Ryū est la voie prévue pour l’écrire en WebAssembly si un programme en a besoin plus vite ([journal des modifications](../../CHANGELOG.fr.md)).

## Les diagnostics

Becker, Denny, Pettit, Bouchard, Bouvier, Harrington, Kamil, Karkare, McDonald, Osera, Pearce et Prather, _Compiler Error Messages Considered Unhelpful: The Landscape of Text-Based Programming Error Message Research_, ITiCSE Working Group Reports 2019 ([DOI 10.1145/3344429.3372508](https://doi.org/10.1145/3344429.3372508)).

- **Montre** : une revue de plus de 300 travaux sur les messages d’erreur de programmation, depuis 1965. Son titre en donne la conclusion.
- **Dans Peras** : chaque diagnostic donne sa cause et sa correction, en anglais et en français. Chaque code a une page dont l’exemple et la correction sont vérifiés par les tests ([codes d’erreur](errors/index.md)).

## Ce que le projet n’a pas encore mesuré

Des travaux trouvés par une revue de l’état de l’art le 2026-11-25, demandée par le propriétaire : chacun touche un choix que Peras a fait ou s’apprête à faire, et aucun n’a encore été mesuré dans Peras. Chacun est une hypothèse pour une décision, mesurée comme le demandent les règles du projet (son plancher d’abord, constat M041), jamais un gain supposé (constat M001).

### Les allocateurs depuis TLSF

**Des listes libres partagées en morceaux.** Leijen, Zorn et de Moura, _Mimalloc: Free List Sharding in Action_, APLAS 2019, LNCS 11893 ([DOI 10.1007/978-3-030-34175-6_13](https://doi.org/10.1007/978-3-030-34175-6_13)).

- **Montre** : un allocateur qui garde plusieurs listes libres par page, une où allouer, une pour les blocs libérés par le même fil et une pour ceux libérés par d’autres, pour la localité et un chemin court vers l’allocation ; il a fait mieux que les principaux allocateurs auxquels il a été comparé.
- **Ne montre pas** : un temps borné, raison pour laquelle la [décision 0002](decisions/0002-tlsf-allocator.md) a choisi TLSF ; ni rien en WebAssembly. Une mesure de praticien en WebAssembly, hors relecture par des pairs, l’a trouvé environ deux fois plus rapide que dlmalloc sur un programme qui alloue beaucoup ([web.dev, 2025](https://web.dev/articles/scaling-multithreaded-webassembly-applications)).
- **Dans Peras** : pas mesuré. TLSF n’a jamais été mesuré face à un allocateur plus récent dans les modules de Peras.

**Des blocs libérés par un autre fil.** Liétar, Butler, Clebsch, Drossopoulou, Franco, Parkinson, Shamis, Wintersteiger et Chisnall, _snmalloc: A Message Passing Allocator_, ISMM 2019, p. 122–135 ([DOI 10.1145/3315573.3329980](https://doi.org/10.1145/3315573.3329980)).

- **Montre** : un allocateur qui rend les blocs libérés par un autre fil à celui qui les a alloués, par lots et sans verrou ; sur des charges où un fil alloue et un autre libère, il a fait mieux que les allocateurs auxquels il a été comparé.
- **Dans Peras** : pas mesuré. Un `parallel for` n’alloue rien dans un tour aujourd’hui ([décision 0031](decisions/0031-useful-parallel-loops.md)) ; c’est le travail à lire avant qu’il le fasse.

**La fragmentation retirée.** Powers, Tench, Berger et McGregor, _Mesh: Compacting Memory Management for C/C++ Applications_, PLDI 2019 ([DOI 10.1145/3314221.3314582](https://doi.org/10.1145/3314221.3314582)).

- **Montre** : un allocateur qui fusionne les pages dont les blocs vivants ne se chevauchent pas, avec des algorithmes aléatoires et la mémoire virtuelle du système, retirant la fragmentation de programmes non modifiés ; la mémoire de Firefox a baissé de 16 % et celle de Redis de 39 %, à peu près à la vitesse des principaux allocateurs.
- **Ne montre pas** : ce que WebAssembly peut faire aujourd’hui : un module n’a pas de mémoire virtuelle à réorganiser, et sa mémoire ne rétrécit jamais ([spécification](spec.md)).
- **Dans Peras** : pas mesuré. La mémoire qu’une page qui dure garde après son pic, et la proposition ci-dessous qui permettrait à un module de la rendre, comptent surtout pour l’étude de la mémoire chargée par proximité.

### Mesurer sans se tromper soi-même

**Un biais venu du dispositif.** Mytkowicz, Diwan, Hauswirth et Sweeney, _Producing Wrong Data Without Doing Anything Obviously Wrong!_, ASPLOS 2009, p. 265–276 ([DOI 10.1145/1508244.1508275](https://doi.org/10.1145/1508244.1508275)).

- **Montre** : un changement du dispositif qui semble anodin, comme la taille de l’environnement ou l’ordre dans lequel un programme est lié, peut mener à des conclusions fausses ; le biais a été trouvé sur plusieurs architectures et compilateurs, et aucun de 133 articles examinés ne le traitait. Les auteurs proposent de rendre le dispositif aléatoire, et une analyse causale pour détecter le biais.
- **Dans Peras** : le contrôle A/A (constat M042) mesure le bruit, pas le biais ; un protocole qui rend son dispositif aléatoire, l’ordre des modules chargés, leurs adresses, le mesurerait aussi.

**Assez de répétitions.** Kalibera et Jones, _Rigorous Benchmarking in Reasonable Time_, ISMM 2013, p. 63–74 ([DOI 10.1145/2464157.2464160](https://doi.org/10.1145/2464157.2464160)).

- **Montre** : combien de répétitions, à quel niveau, demande un résumé statistique rigoureux, et qu’on peut l’obtenir en un temps raisonnable, sur DaCapo et SPEC CPU sur trois plateformes.
- **Dans Peras** : la décision 0015 répète à deux niveaux, des processus de navigateur et des tours, avec un bootstrap hiérarchique ; les autres protocoles prennent 21 tours dans un seul processus. Combien chacun en demande n’est pas mesuré.

**La disposition rendue aléatoire.** Curtsinger et Berger, _Stabilizer: Statistically Sound Performance Evaluation_, ASPLOS 2013 ([DOI 10.1145/2451116.2451141](https://doi.org/10.1145/2451116.2451141)).

- **Montre** : un compilateur et un runtime qui rendent aléatoire la disposition du code, de la pile et du tas pendant qu’un programme s’exécute, pour distinguer une différence de vitesse d’un effet de disposition.
- **Dans Peras** : pas fait ; un changement du compilateur qui déplace des fonctions dans un module peut changer sa vitesse pour des seules raisons de disposition.

### Des données disposées pour le cache

**Les champs chauds et froids séparés.** Chilimbi, Davidson et Larus, _Cache-Conscious Structure Definition_, PLDI 1999 ([DOI 10.1145/301618.301635](https://doi.org/10.1145/301618.301635)).

- **Montre** : découper une structure plus grande qu’une ligne de cache entre les champs souvent utilisés et les autres, et réordonner les champs ; dans cinq programmes Java, le découpage a baissé les défauts de cache de 10 à 27 % et accru la vitesse de 6 à 18 %.
- **Dans Peras** : un tableau de structures est déjà une colonne par champ ; les pools de la [décision 0044](decisions/0044-pools.md) coûtent surtout par leur disposition, une poignée de deux nombres et deux colonnes de plus. Regrouper les colonnes qu’une boucle lit ensemble est la prochaine question de disposition.

### Changer un élément sur place

**Les projections.** Le langage Hylo, _subscripts_ ([visite du langage](https://docs.hylo-lang.org/language-tour/subscripts)) ; pas un article, un langage bâti sur la sémantique de valeurs mutables, dont l’article cité [plus haut](#la-sûreté-mémoire-sans-ramasse-miettes) étudie la compilation.

- **Montre** : un subscript qui projette une valeur le temps d’un accès, lue ou écrite sur place, plutôt que de rendre une copie ; une sémantique de valeurs mutables sans références.
- **Dans Peras** : un élément est une valeur ([guide](guide/collections.md#un-élément-est-une-valeur)) ; `const p = ps[i]` est une copie, et la décision 0046 a mesuré ce que cela coûte à un développeur venu de TypeScript (constat F122). Une projection, `inout p = &ps[i]` ou approchant, est l’option à mesurer.

### L’optimiseur

**Les e-graphes.** Willsey, Nandi, Wang, Flatt, Tatlock et Panchekha, _egg: Fast and Extensible Equality Saturation_, POPL 2021 ([DOI 10.1145/3434304](https://doi.org/10.1145/3434304)).

- **Montre** : la saturation d’égalités rendue rapide par la reconstruction, qui rétablit les invariants de l’e-graphe seulement entre les phases, avec une bibliothèque et ses usages dans plusieurs domaines.
- **Dans Peras** : l’optimiseur applique ses passes dans un ordre fixe ([décision 0016](decisions/0016-faster-from-the-literature.md), [décision 0036](decisions/0036-inlining-and-invariants.md)) ; un ordre trouvé par saturation n’est pas mesuré.

### Des propositions de WebAssembly

Pas des articles : des propositions du groupe communautaire WebAssembly, dont l’état dans les navigateurs se lit dans leurs registres et change ; vérifié le 2026-11-25.

- **Les « string builtins » de JavaScript** : un module appelle les opérations de chaînes de JavaScript lui-même et tient ses chaînes, sans copier de texte à travers la frontière. Livrés dans Chrome 130 (octobre 2024), Firefox 134 (janvier 2025, lu le 2026-12-15) et Safari 26.2 ([web features](https://web-platform-dx.github.io/web-features-explorer/features/wasm-string-builtins), [MDN](https://developer.mozilla.org/en-US/docs/WebAssembly/JavaScript_builtins)). Dans Peras : la [décision 0004](decisions/0004-strings-without-allocation.md) a trouvé le texte qui entre dans un module plus de la moitié de ce qui restait de son coût ; la [décision 0066](decisions/0066-strings-read-in-place.md) a mesuré les chaînes lues en place par ces fonctions intégrées, et gardé la copie de la décision 0065 (s3b).
- **Le contrôle de la mémoire**, `memory.discard` : un module rend des pages de sa mémoire sans la rétrécir. Dans Firefox depuis la version 112, pas dans le standard en mars 2026 ([Mozilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1804310), [propositions](https://github.com/WebAssembly/proposals)). Dans Peras : la mémoire ne rétrécit jamais ([spécification](spec.md)) ; l’étude de la mémoire chargée par proximité en dépend.
- **Le SIMD relâché** (_Relaxed SIMD_) : des instructions dont le moteur peut prendre le résultat de l’instruction la plus rapide du processeur, une multiplication et une addition fusionnées ou non (`relaxed_madd`), une sélection par voie (`relaxed_laneselect`), une troncature dont NaN et le dépassement sont laissés à la machine. Dans Chrome et Edge, dans Firefox depuis la version 145 ou 146 selon ses registres, pas dans Safari, iOS compris, le 2026-11-25 ([caniuse](https://caniuse.com/wf-wasm-simd-relaxed), [l’intention de Chrome](https://groups.google.com/a/chromium.org/g/blink-dev/c/HzLlEGLSx7E), [Mozilla](https://bugzilla.mozilla.org/show_bug.cgi?id=1706922)). Dans Peras : un résultat qui change avec le processeur n’est pas celui de TypeScript, que chaque banc vérifie au bit près (constat F127) ; une multiplication et une addition fusionnées seulement là où un programme le demande, une troncature seulement là où sa valeur est prouvée dans les bornes ; une sélection par voie sur le masque d’une comparaison donne ce que donne `bitselect`, la seule utilisée librement, et la [décision 0048](decisions/0048-choices-and-small-structures.md) a trouvé qu’une sélection ne gagne rien sur P2. Sans Safari, deux modules livrés et le chargeur qui choisit ; une option de la décision sur la vectorisation, non mesurée.

### Lus le 2026-12-15, pour ce qui reste

Demandé par le propriétaire le 2026-12-15 (idée I039) : des travaux récents qui pourraient rendre ce qui reste (les manques de `node scripts/gaps.mjs`, les phases 3 et 6) plus rapide, plus léger ou plus facile à écrire. Aucun n’est mesuré dans Peras ; chacun est une hypothèse pour une décision.

**Des dates en quelques multiplications.** Neri et Schneider, _Euclidean Affine Functions and their Application to Calendar Algorithms_, Software: Practice and Experience 53(4), 2023, p. 937–970 ([arXiv 2102.06959](https://arxiv.org/abs/2102.06959)).

- **Montre** : des conversions entre un nombre de jours et une date grégorienne par des fonctions `(a·n + b) / d`, sans table ni boucle ; des accélérations d’un facteur deux ou plus sont courantes, et les algorithmes sont dans GCC, le noyau Linux et .NET.
- **Ne montre pas** : quoi que ce soit des fuseaux horaires, qui demandent des données, pas de l’arithmétique.
- **Dans Peras** : les dates sont celles de la phase 3, après `Duration` et `Instant` ([décision 0039](decisions/0039-durations-and-instants.md)) ; la façon de les calculer en WebAssembly sans demander au `Date` de JavaScript. Pas mesuré.

**Les tris de la bibliothèque standard de Rust depuis 2024.** Bergdoll et Peters, driftsort et ipnsort ([conception et mesures](https://github.com/Voultapher/sort-research-rs/blob/main/writeup/ipnsort_introduction/text.md), [rust-lang/rust#124032](https://github.com/rust-lang/rust/pull/124032)).

- **Montre** : un tri par comparaison stable et un instable qui partagent leur code, avec un tri par insertion jusqu’à 20 éléments et une partition sans branche, mesurés contre les tris précédents dans leurs documents de conception.
- **Ne montre pas** : un résultat relu par des pairs ; les chiffres sont ceux des auteurs.
- **Dans Peras** : les nombres sont triés par un tri par base LSD, avec un tri par insertion pour quelques clés (`perasc-runtime/runtime/buffers.wat`), qu’aucun tri par comparaison ne bat sur de grands tableaux de nombres ; ces travaux ne concernent que `sortBy` sur des chaînes. Pas mesuré.

**L’adressage ouvert sans déplacer ce qui est rangé.** Farach-Colton, Krapivin et Kuszmaul, _Optimal Bounds for Open Addressing Without Reordering_, 2025 ([arXiv 2501.02305](https://arxiv.org/abs/2501.02305)).

- **Montre** : des tables à adressage ouvert qui ne déplacent jamais un élément une fois rangé et atteignent pourtant un petit nombre attendu de sondages, ce qui réfute la conjecture de _Uniform Hashing is Optimal_ de Yao (1985).
- **Ne montre pas** : un facteur constant ni une mesure sur un processeur ; c’est une borne, pas une table à adopter.
- **Dans Peras** : les tables des [décision 0005](decisions/0005-maps-and-sets.md) et [décision 0018](decisions/0018-large-maps.md), et le constat F202, ouvert. Une table bâtie dessus serait une option mesurée contre elles, pas un changement fait sur la foi de son résultat.

**Des mises à jour en place garanties par le compilateur.** Lorenzen et Leijen, _Reference Counting with Frame Limited Reuse_, ICFP 2022, Proc. ACM Program. Lang. 6 ([publication](https://www.microsoft.com/en-us/research/publication/reference-counting-with-frame-limited-reuse/)).

- **Montre** : une réutilisation de la mémoire guidée par l’endroit où les valeurs sont abandonnées, plus simple et plus robuste que celle de Perceus, avec une définition de ce que « limité au cadre » peut garder ; dans Koka, des accélérations notables.
- **Ne montre pas** : quoi que ce soit d’un langage dont les valeurs sont possédées et prêtées, comme celles de Peras, plutôt que comptées.
- **Dans Peras** : Perceus est cité par les décisions [0016](decisions/0016-faster-from-the-literature.md), [0017](decisions/0017-aggregating-without-copies.md) et [0050](decisions/0050-taken-and-put-back.md) ; ces travaux concernent l’idée I007, la possession comme friction pour qui vient de TypeScript : le `copy()` qu’écrit un utilisateur, fait par le compilateur là où il peut prouver qu’il ne coûte rien. Pas mesuré.

**Les flottants en texte, comparés.** Champagne Gareau et Lemire, une revue expérimentale de Dragon4, Schubfach et Dragonbox, 2026 ([arXiv 2603.06581](https://arxiv.org/abs/2603.06581)).

- **Montre** : Schubfach et Dragonbox jusqu’à dix fois plus rapides que Dragon4, 210 instructions par conversion au moins, et des bibliothèques standard (C++, Swift) qui en exécutent nettement plus.
- **Ne montre pas** : une mesure en WebAssembly.
- **Dans Peras** : `toString()` et `toFixed` sur des flottants sont écrits par l’hôte, le `String()` de JavaScript (`fmt_float`, un passage par flottant) ; Ryū est la voie prévue plus haut, et cette revue dit lesquels de ses successeurs mesurer. Pas mesuré.

**La plateforme, livrée depuis la dernière revue.** Lu dans leurs registres le 2026-12-15 :

- **WebAssembly 3.0**, le standard depuis septembre 2025 ([annonce](https://webassembly.org/news/2025-09-17-wasm-3.0/)) : exceptions, appels terminaux, mémoires de 64 bits et ramasse-miettes dans le standard, la plupart déjà dans les navigateurs. Dans Peras : un module owned arrête aujourd’hui le programme par la glue ; les exceptions natives sont la voie par laquelle un `Result` pourrait passer sans elle. Pas mesuré.
- **JavaScript Promise Integration** (JSPI), phase 4, dans Chrome 137 (mai 2025) ; Firefox entend la livrer dans sa version 153 ([V8](https://v8.dev/blog/jspi-newapi), [web features](https://web-platform-dx.github.io/web-features-explorer/features/wasm-jspi)) : un module attend une promesse sans que son code soit découpé en rappels. Dans Peras : la réactivité d’un module owned qui appelle le navigateur. Pas mesuré.
- **WebGPU** dans Chrome, Edge, Safari 26 et Firefox (Windows depuis la 141, Apple silicon depuis la 145, le reste en cours), novembre 2025 ([web.dev](https://web.dev/blog/webgpu-supported-major-browsers)) : les liaisons WebGPU de la phase 6 peuvent atteindre chaque grand navigateur, et non un seul.

### Lus le 2026-12-28, pour le langage

Demandé par le propriétaire le 2026-12-28 (idée I039) : ce que des articles récents pourraient améliorer dans le langage lui-même. **Lus par leurs résumés et par des extraits que donne une recherche, pas en entier**, sauf le premier : les sites qui les gardent étaient fermés à la machine où ceci a été écrit, jusqu’à ce que le propriétaire lui ouvre arXiv le même jour. Chacun est lu en entier avant de devenir une option d’une décision ; aucun n’est mesuré dans Peras.

**Des itérateurs qui ne font rien entre deux, prouvés.** Kiselyov, Kobayashi et Palladinos, _Complete Fusion for Stateful Streams: Equational Theory of Stateful Streams and Fusion as Normalization-by-Evaluation_, 2024, révisé en février 2026 pour ACM TOPLAS ([arXiv 2412.15768](https://arxiv.org/abs/2412.15768)), lu en entier. Avant lui, Kiselyov, Biboudis, Palladinos et Smaragdakis, _Stream Fusion, to Completeness_, POPL 2017 ([arXiv 1612.06668](https://arxiv.org/abs/1612.06668)), lu à partir de sa section 5.

- **Montre** : toute chaîne de `map`, `filter`, `take`, `flat_map` et `zip` a une seule forme normale : un état, une condition pour continuer, et une étape qui donne au plus un élément. C’est une boucle, ou des boucles imbriquées pour `flat_map`. On l’atteint en la construisant, étape après étape, et non en réécrivant un programme déjà compilé, « souvent non confluent et sans fin » : elle se termine toujours, avec le même code. La garantie (définition 1.1) : la chaîne ne fait ni appel ni allocation quand aucune de ses étapes n’en fait. Les lois sont prouvées en Agda. En C, huit programmes sur treize donnent l’assembleur de la boucle écrite à la main, dont une somme de carrés, sept `map` et sept `filter` à la suite ; en OCaml, 8 à 35 fois la vitesse de sa meilleure bibliothèque de flux.
- **Ne montre pas** : ce que devient une étape qui a un effet, ou qui arrête le programme. Ses fonctions sont totales, et un élément traverse toute la chaîne avant le suivant, par définition ; en JavaScript, `map` est passé sur chaque élément quand `filter` commence, et que personne ne puisse distinguer les deux ordres est une condition à ajouter. Ni une mesure en WebAssembly, ni la taille du code.
- **Dans Peras** : la méthode et la référence de la [décision 0094](decisions/0094-chains-walks-and-pairs.md), dernier point de la phase 3 ([feuille de route](reference/roadmap.md)). Jusqu’à elle, seul `filter(…).length` est fusionné ([décision 0004](decisions/0004-strings-without-allocation.md)) ; `xs.map(…).filter(…).reduce(…)` fait un tableau à chaque étape sauf la dernière, deux blocs de plus pour 10 éléments et quatre pour 1 000.

**Une fonction recopiée dans une autre peut la ralentir.** Romano et Wang, _When Function Inlining Meets WebAssembly: Counterintuitive Impacts on Runtime Performance_, ESEC/FSE 2023 ([DOI 10.1145/3611643.3616311](https://doi.org/10.1145/3611643.3616311)).

- **Montre** : sur 127 échantillons des tests de LLVM, 66 où l’intégration des fonctions a un effet contraire à celui attendu, le plus souvent une fonction très appelée recopiée dans une autre qui dure longtemps : le navigateur continue d’exécuter celle-ci dans le code de son compilateur rapide, le plus lent de ses deux codes.
- **Ne montre pas** : à quelle fréquence cela arrive dans un module appelé de nombreuses fois, où chaque appel peut prendre le code optimisé.
- **Dans Peras** : les décisions [0036](decisions/0036-inlining-and-invariants.md) et [0064](decisions/0064-bounded-inlining.md) ont mesuré l’intégration et n’en ont rien gardé, le jardin 5 % plus lent d’une cause non montrée. En voici une à vérifier, par le compilateur dont vient le code de chaque fonction, avant de rouvrir le constat F222.

**Les appels par la valeur d’une fonction, devinés.** V8, _Speculative Optimizations for WebAssembly using Deopts and Inlining_, 2025, une note de l’équipe du moteur, pas un article ([v8.dev](https://v8.dev/blog/wasm-speculative-optimizations)).

- **Montre** : depuis Chrome 137, un `call_indirect` dont la cible est toujours une des mêmes fonctions, peu nombreuses, est remplacé par leur code, et défait quand la supposition échoue ; sur le micro-test des auteurs, 200 millions d’appels, 90 ms, là où sans rien il en faut 675.
- **Ne montre pas** : un gain sur un programme entier qui n’est pas fait de tels appels.
- **Dans Peras** : une fonction donnée comme valeur est appelée ainsi (décisions [0025](decisions/0025-moved-fields-and-function-values.md) et [0026](decisions/0026-closures.md)) : elle est peut-être plus rapide que ce que ces décisions ont mesuré, sans rien changer. Pas mesuré.

**La propriété, entièrement déduite.** Lorenzen, White, Dolan, Eisenberg et Lindley, _Oxidizing OCaml with Modal Memory Management_, ICFP 2024, Proc. ACM Program. Lang. 8 ([DOI 10.1145/3674642](https://doi.org/10.1145/3674642)).

- **Montre** : des modes d’affinité, d’unicité et de localité ajoutés aux types d’OCaml, compatibles avec le code déjà écrit et déduits sans une annotation, pour de la mémoire réemployée sur place et des valeurs sur la pile.
- **Ne montre pas** : un langage sans ramasse-miettes derrière lui, comme l’est un module owned.
- **Dans Peras** : `sink`, `inout` et `copy()` s’écrivent à la main, une friction que le propriétaire a demandé de réduire (idée I007). Ce qui peut être déduit dans un fichier, les signatures de ses exports restant écrites, est la question à lui poser.

**Un assistant tenu par les types.** Mündler, He, Wang, Sen, Song et Vechev, _Type-Constrained Code Generation with Language Models_, PLDI 2025, Proc. ACM Program. Lang. 9 ([DOI 10.1145/3729274](https://doi.org/10.1145/3729274)) ; Giagnorio, Martin-Lopez et Bavota, _No Resource, No Benchmarks, No Problem? Evaluating and Improving LLMs for Code Generation in No-Resource Languages_, accepté par IEEE TSE, 2026 ([arXiv 2606.16827](https://arxiv.org/abs/2606.16827)).

- **Montrent** : le premier, les erreurs de compilation réduites de plus de moitié en TypeScript quand un modèle ne peut écrire que ce que les types permettent, ce qui demande un modèle dont on conduit le décodage ; le second, ce que font les modèles en Gleam et en MoonBit, des langages trop jeunes pour être dans leurs données, et ce qu’apporte un entraînement de plus sur le peu qui existe.
- **Pour Peras** : le même cas que MoonBit. Un assistant qui lance `perasc check` sur ce qu’il écrit et lit la correction que donne chaque erreur est ce que Peras a aujourd’hui ; ses erreurs, comptées, diraient ce qu’il reste à gagner (idée I019).

**Mis de côté** : une table de hachage deux fois plus rapide que celle de Rust sur un processeur d’Apple ([arXiv 2609.39233](https://arxiv.org/abs/2609.39233)), non mesurée en WebAssembly, où un changement de la disposition des maps a gagné 4 à 11 %, et à 4 000 000 lignes seulement ([décision 0018](decisions/0018-large-maps.md)) ; et des entiers écrits en texte en moins de 2 ns ([arXiv 2604.26019](https://arxiv.org/abs/2604.26019)), par AVX-512, que WebAssembly n’a pas.

## L’adoption et ses risques

Ces travaux vont contre certaines parties du projet, ou bornent là où il convient.

**Les bibliothèques décident de l’adoption.** Meyerovich et Rabkin, _Empirical Analysis of Programming Language Adoption_, OOPSLA 2013 ([DOI 10.1145/2509136.2509515](https://doi.org/10.1145/2509136.2509515)).

- **Montre** : sur environ 213 000 projets et des sondages de développeurs, les bibliothèques open source, le code existant et l’expérience pèsent le plus dans le choix d’un langage. Les qualités propres d’un langage pèsent moins.
- **Pour Peras** : un module ne peut pas utiliser npm aujourd’hui. Peras convient donc sous forme de modules appelés depuis une application TypeScript, qui garde npm et ses frameworks. L’utilisation typée des bibliothèques JavaScript par leurs `.d.ts` est prévue ([feuille de route, phase 5](reference/roadmap.md)).

**Ce qu’on sait déjà gêne.** Shrestha, Botta, Barik et Parnin, _Here We Go Again: Why Is It Difficult for Developers to Learn Another Programming Language?_, ICSE 2020 ([DOI 10.1145/3377811.3380352](https://doi.org/10.1145/3377811.3380352)).

- **Montre** : sur des questions Stack Overflow et des entretiens avec des programmeurs professionnels, la connaissance d’un langage connu interfère avec l’apprentissage d’un nouveau. Cette interférence est répandue.
- **Pour Peras** : sa syntaxe est celle de TypeScript et ses règles non, ce qui est exactement le cas que décrit cet article. Des diagnostics qui nomment l’habitude TypeScript et donnent la forme Peras sont prévus : le ternaire `a ? b : c`, les littéraux d’objet, `any`.

**Ce que coûte l’adoption d’un langage sûr.** Fulton, Chan, Votipka, Hicks et Mazurek, _Benefits and Drawbacks of Adopting a Secure Programming Language: Rust as a Case Study_, SOUPS 2021.

- **Montre** : dans des entretiens avec 16 développeurs et un sondage auprès de 178, Rust est vu comme atteignant ses objectifs de sécurité et de performance. Ses inconvénients sont une courbe d’apprentissage raide, des bibliothèques limitées et des inquiétudes pour le recrutement. Les développeurs disent aussi qu’il a amélioré leur façon de raisonner sur le code sûr, au-delà de Rust.
- **Pour Peras** : les mêmes inconvénients sont à attendre ; ils sont listés dans [avant d’utiliser Peras en production](reference/roadmap.md#avant-dutiliser-peras-en-production).

**Les assistants IA connaissent mal un langage jeune.** Cassano et al., _MultiPL-E: A Scalable and Polyglot Approach to Benchmarking Neural Code Generation_, IEEE TSE 49(7), 2023 ([DOI 10.1109/TSE.2023.3267446](https://doi.org/10.1109/TSE.2023.3267446)), et Cassano et al., _Knowledge Transfer from High-Resource to Low-Resource Programming Languages for Code LLMs_, OOPSLA 2024 ([arXiv 2308.09895](https://arxiv.org/abs/2308.09895)).

- **Montrent** : les modèles de code réussissent sur les langages fréquents dans leurs données d’entraînement, et peinent sur les langages rares. Des données d’entraînement traduites depuis Python et validées par des tests ont doublé leurs résultats en Racket et en OCaml.
- **Pour Peras** : un assistant écrit du TypeScript que Peras refuse. Les diagnostics du compilateur, qui donnent la correction, et cette documentation, dont chaque exemple est compilé par les tests, sont ce dont il peut apprendre. Un jeu de programmes Peras validés suivrait la méthode de cet article.
