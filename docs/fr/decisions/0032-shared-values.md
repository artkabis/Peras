# 0032 : Les valeurs partagées, `Rc<T>`

_Version anglaise : [../../en/decisions/0032-shared-values.md](../../en/decisions/0032-shared-values.md)._

_Statut : protocole enregistré le 2026-11-17, avant tout prototype et toute mesure, comme le demande la règle du projet ; options mesurées à `b30819e` ; option r1 acceptée par le propriétaire le 2026-11-17, et défaut du build depuis. Il répond au constat F310, et au maillage partagé que la [décision 0029](0029-pond-of-lanterns.md) a trouvé refusé. Il vient après les décisions [0030](0030-numeric-literals.md), sur les littéraux numériques, et 0031, sur les threads, dans l’ordre fixé par le propriétaire._

## Contexte

Ce que fait le compilateur aujourd’hui, lu avant d’écrire ceci (constat M020) :

- **Une structure, ce sont ses champs, aplatis.** Dans un module owned, une structure n’a pas de bloc à elle : l’abaissement donne à chacun de ses scalaires une variable locale, une structure dans une structure étant insérée champ par champ (`leaves_in`, `crates/perasc-ir/src/lower/values.rs`). Un type qui se contient lui-même, comme `struct Tree { children: Array<Tree> }` ou `enum List { Nil, Cons(i32, List) }`, n’y a pas de fin : il est vérifié, pas compilé (`E0900`, « types qui se contiennent eux-mêmes », constat F310).
- **Chaque bloc du tas a un seul propriétaire.** La passe de possession (`crates/perasc-check/src/owner.rs`) déplace une chaîne, un tableau, une table ou un ensemble à l’affectation, au retour, en `sink` ou rangé dans une structure, et le prête sinon ; un second détenteur demande `copy()`. `Rc<T>` n’est pas un type connu : la spécification le promet (« le partage seulement par un `Rc<T>` explicite, visible dans le type ») et le laisse à une décision.
- **Un bloc compté existe déjà.** L’environnement d’une valeur fonction ([décision 0026](0026-closures.md)) porte un compte de ses détenteurs : une copie en compte un de plus, le dernier à le lâcher le libère, un environnement statique n’est jamais compté. C’est le premier et le seul compteur de références de l’exécution, sur un seul thread, et ses environnements ne pointent jamais les uns vers les autres.
- **Un tour de `parallel for` ne peut ni appeler, ni allouer, ni réduire** (`E0241`, constat F301) ; la décision 0031 pourra l’élargir avant celle-ci.
- **Le maillage partagé du bassin est refusé** : une lanterne qui tient le maillage que mille lanternes partagent, `lanterns.push(Lantern(mesh, …))` dans une boucle, rencontre `E0204` ; `mesh.copy()` en garderait mille copies (`bench/lanterns/shared-mesh.peras`).

Ce qu’enseignent les langages sans ramasse-miettes, et ce que le propriétaire a soulevé le 2026-11-17 : un pointeur compté qu’on peut modifier permet à un programme de construire un cycle, qu’aucun compte ne libère ; chaque copie et chaque libération touchent le compte ; et un compte modifié par deux threads à la fois demande des opérations atomiques. Les tableaux de Swift partagent leur tampon et le copient à la première modification tant qu’il est partagé (copie à l’écriture). Perceus (Reinking, Xie, de Moura et Leijen, PLDI 2021) et _Counting Immutable Beans_ (Ullrich et de Moura, IFL 2019) montrent un compilateur qui supprime la plupart des opérations de compte, en prêtant ce qui n’est que lu et en réutilisant ce qui est libéré.

## Options

- **r0. Pas de `Rc`** : le partage par un indice dans un tableau, le maillage gardé une fois et chaque lanterne tenant son numéro, comme le fait `bench/lanterns/pond.peras`. La référence.
- **r1. `Rc<T>` en lecture seule, copié à l’écriture.** Une valeur partagée ne peut pas être modifiée sur place : pour la modifier, le programme demande la sienne (`rc.make()` ou un champ écrit), faite sur place quand le compte vaut 1, après une copie sinon. Une valeur ne peut alors pointer que vers des valeurs qui existaient avant elle : aucun cycle ne peut se construire, et il n’y a pas de `Weak`. Les comptes ne changent que là où un `Rc` est rangé pendant que sa source est gardée, et là où son dernier détenteur finit ; prêter et déplacer n’en touchent aucun. Cloner ou libérer un `Rc` dans un tour de `parallel for` est refusé, si bien qu’un compte simple suffit, jamais un compte atomique.
- **r2. `Rc<T>` modifiable, avec `Weak<T>`**, comme `Rc<RefCell<T>>` et `Weak` de Rust : les cycles peuvent se construire, et se cassent à la main par une référence faible, qui ne garde pas sa valeur en vie.
- **r3. `Rc<T>` modifiable, avec un détecteur de cycles** à la libération, par suppression d’essai (Bacon et Rajan, ECOOP 2001) : un compte qui baisse sans tomber à zéro marque sa valeur comme racine possible, et les racines sont parcourues de temps en temps. Construite seulement si elle peut l’être dans cette décision ; sinon dite non construite, avec pourquoi (constat M001).

## Protocole, enregistré avant tout prototype

Quatre quantités, comme pour les décisions 0027, 0028 et 0030, et trois questions qui lui sont propres. Chaque option est prototypée derrière `PERAS_PROTO_RC` ; le build sans elle garde le comportement d’aujourd’hui, r0.

1. **Facilité d’écriture** : quatre programmes, écrits comme un utilisateur les écrit à partir de JavaScript, puis corrigés jusqu’à ce qu’ils se construisent, pour chaque option :
   - P1, le maillage partagé du bassin, `bench/lanterns/shared-mesh.peras` tel qu’écrit ;
   - P2, un arbre binaire construit à partir d’une liste de nombres et sommé, les types qui se contiennent eux-mêmes de F310 ;
   - P3, un graphe de scène dont les nœuds pointent vers leur parent, le cas d’un cycle ;
   - P4, une liste tenue par deux détenteurs, puis modifiée par l’un : l’autre ne doit pas voir la modification.

   Pour chacun : les erreurs rencontrées avant qu’il se construise, avec leurs codes, les lignes changées par rapport au JavaScript, les notions que JavaScript ne demande pas.

2. **Charges**, modules owned sur TLSF dans Node, le module de chaque option et r0 dans un même processus, l’ordre alternant, 21 tours, la médiane des rapports à r0 tour par tour et leur étendue (constat M017) :
   - **W1**, le bassin où chaque lanterne tient son maillage, contre la version par indices : image 600 en 1024 × 768 avec 1 000 lanternes ;
   - **W2**, un arbre de 1 000 000 de nœuds construit, sommé, puis libéré.
3. **Charge du processeur** : le temps CPU sur le temps réel des tours de chaque module, comme le mesure la décision 0012.
4. **Mémoire et octets** : la mémoire du module après chaque charge ; ses octets, bruts et en gzip.
5. **Fuites possibles ou non** : P3 lancé sur l’allocateur de débogage ; les blocs laissés vivants une fois son dernier détenteur fini. Une option qui laisse P3 construire un cycle que le programme ne casse pas fuit ; combien de blocs est rapporté.
6. **Opérations de compte par image du bassin** : les comptes incrémentés et décrémentés pendant que W1 dessine une image, comptés par l’allocateur de débogage. La cible est 0 dans la boucle qui dessine : le maillage d’une lanterne est pris une fois, quand la lanterne est faite.
7. **Utilisable dans `parallel for` ou non** : si un tour peut lire une valeur partagée, et ce que dit le vérificateur d’un tour qui en clone ou en libère une.
8. **Une option non construite** est dite telle, avec pourquoi, jamais classée sur une supposition (constat M001).

`node scripts/bench-shared.mjs` les lance ; `--check` vérifie que chaque programme se construit et ne laisse rien de vivant là où son option le dit, et tourne avec chaque vérification du projet.

## Registre

_Chaque partie est consignée ici à son arrivée._

### Les prototypes (2026-11-17)

Construits derrière `PERAS_PROTO_RC` ; le build sans elle est r0, le compilateur d’aujourd’hui.

- **r1.** `Rc<T>` est une poignée : le bloc compté des valeurs de fonction (décision 0026), qui tient les feuilles de `T`, ses tampons d’abord (`EnvOp::Shared`). Une copie le tient une fois de plus (`buf_clone`), une libération le lâche (`buf_release`), et le dernier détenteur libère ce qu’il possède. Un champ est lu dans son emplacement, un tampon prêté. Un champ écrit, ou une place changée à travers lui (`rc.items.push(4)`, `rc.items[0] = 5`), rend d’abord la valeur propre à son détenteur : `shared_unique`, dans le runtime, rend le même bloc quand un seul détenteur le tient, une copie sinon, ses tampons copiés et les valeurs partagées qu’il tient tenues une fois de plus. Le vérificateur marque le chemin de chaque place changée (`Analysis::changed`). Non construit : une écriture à travers une valeur partagée tenue par une autre valeur partagée ou par un élément (E0900, `rc-write`), et `Rc` dans un module managed (E0900).
- **r2.** La même, écrite sur place : chaque détenteur voit l’écriture. `Weak<T>`, fait par `Rc.weak(rc)` et lu par `weak.get()`, un `Option<Rc<T>>`, est l’adresse de la valeur avec son bit le plus bas mis ; le premier mot de la valeur compte ses détenteurs faibles, et son bloc part avec le dernier de ses détenteurs, forts ou faibles. Le code du runtime pour les détenteurs faibles est dans une variante à part (`;; @r2` dans `buffers.wat`, `Allocator::runtime_with`), liée seulement sous r2 : aucun autre module ne le porte.
- **r3, non construite.** Un détecteur de cycles par suppression d’essai parcourt, depuis chaque racine possible, les valeurs partagées qu’elle tient. Le runtime ne le peut pas : un bloc note combien de ses premiers emplacements il possède, non lesquels sont des valeurs partagées, et un tableau ou une table possède ses poignées sans savoir si ce sont des valeurs partagées ou des chaînes. Il faudrait une description de chaque type à l’exécution, un tampon de racines et un parcours, le cœur d’un ramasse-miettes : plus que cette décision, et par-dessus r2, dont elle garderait les trous trouvés plus bas. Dite non construite, non classée (constat M001).

Trouvés en les construisant : F016 et F017, deux bogues des prototypes, fermés avant toute mesure ; F114 et F115, deux frictions du rétrécissement, rencontrées par P2 et P3.

Ce que `node scripts/bench-shared.mjs --check` a montré avant la mesure, et vérifie désormais :

- **P3 tel qu’écrit** donne, sous r1, 45 là où JavaScript donne 100 : chaque enfant tient son parent tel qu’il était avant l’ajout de l’enfant, puisqu’une valeur ne peut pointer que vers des valeurs faites avant elle. Sous r2 il donne 100 et laisse 34 blocs vivants, son cycle non cassé ; avec un parent faible, aucun.
- **Deux détenteurs d’une valeur** : une boucle sur `a.items` pendant que `b` remplace `items` donne 6 sous r1, comme JavaScript, et 91 sous r2, la boucle lisant le nouveau tableau dès son deuxième tour (`bench/shared/aliasing/loop.peras`).
- **Dans un tour de `parallel for`**, lire une valeur partagée est accepté par les deux ; la tenir une fois de plus est refusé par les deux (E0241) ; écrire un de ses champs est refusé par r1, où l’écriture rend la valeur propre à son détenteur et affecte donc la variable, et accepté par r2, où plusieurs fils écriraient le même bloc.
- **W1 fait deux opérations de compte par lanterne dans la boucle qui dessine**, sous les deux : `const mesh = fleet[i].mesh` tient le maillage une fois de plus, puis le lâche. La cible du protocole était 0.

La mesure, au commit qui apporte les prototypes, est consignée ensuite.

### La mesure (2026-11-17)

Exécution 1, au commit b30819e, rien d’autre en cours ; chaque tableau dans [`bench/shared/RESULTS.md`](../../../bench/shared/RESULTS.md), avec la machine.

| Quantité                                                      | r0                                    | r1                                                | r2                                                |
| ------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------- | ------------------------------------------------- |
| P1, le maillage partagé                                       | 9 lignes, des numéros dans un tableau | se construit tel qu’écrit                         | se construit tel qu’écrit                         |
| P2, un arbre                                                  | 50 lignes, une arène                  | 9 lignes (F114, E0205)                            | 9 lignes (F114, E0205)                            |
| P3, des parents                                               | 18 lignes, des numéros                | 12 lignes : pas de cycle, compté depuis le parent | 6 lignes, 34 blocs perdus ; 13 avec `Weak`, aucun |
| P4, deux détenteurs                                           | 4 lignes, `copy()`                    | se construit tel qu’écrit                         | 2 lignes : l’autre détenteur voit l’écriture      |
| W1, le bassin, / r0                                           | 1                                     | 1,012 (0,779 à 1,150)                             | 0,967 (0,770 à 1,140)                             |
| W2, un arbre de 1 000 000, / r0                               | 1                                     | 6,812 (4,555 à 7,482)                             | 6,797 (5,083 à 10,698)                            |
| CPU / temps réel                                              | 0,99                                  | 1,00                                              | 1,00                                              |
| Mémoire après W2                                              | 16 448 Kio                            | 78 144 Kio                                        | 78 144 Kio                                        |
| Octets de W1 (gzip)                                           | 14 652 (5 591)                        | 14 783 (5 623)                                    | 14 930 (5 674)                                    |
| Fuites possibles                                              | non                                   | non : aucun cycle ne se construit                 | oui, sauf cassées par `Weak`                      |
| Opérations de compte dans la boucle de W1                     | -                                     | 2 000 par image                                   | 2 000 par image                                   |
| `parallel for`                                                | -                                     | lit ; tenir ou écrire refusé                      | lit ; tenir refusé, écrire accepté : une course   |
| Deux détenteurs, une boucle sur un champ que l’autre remplace | -                                     | 6, comme JavaScript                               | 91                                                |
| r3                                                            |                                       |                                                   | non construite                                    |

Ce que cela dit :

- **Partager ne coûte rien de mesurable là où on s’en sert comme le bassin.** W1 sous r1 et r2 est dans l’étendue de r0, dont les tours varient autant ; ses 2 000 opérations de compte par image se perdent dans 50 ms de dessin.
- **Un arbre de nœuds partagés est 6,8 fois plus lent qu’une arène, et tient 4,75 fois sa mémoire**, sous les deux : chaque nœud est un bloc à lui, avec son en-tête, là où une arène garde trois nombres dans trois tableaux. `Rc` rend possible le type qui se contient (F310) ; il ne le rend pas aussi rapide que des indices.
- **r1 et r2 vont aussi vite.** Ce qui les sépare est ce qu’elles laissent faire : r2 fait fuir P3 tel qu’écrit, laisse une boucle voir une écriture faite par un autre détenteur, et laisse les tours d’une boucle parallèle écrire le même bloc. r1 refuse le dernier, donne le résultat de JavaScript pour le deuxième, et ne peut construire le premier, le cycle de P3, qu’elle demande d’écrire depuis le parent.

### Proposition

**r1**, en lecture seule et copiée à l’écriture : aussi rapide que r2, sans fuite possible, sans écriture vue par un autre détenteur, et sans rien sur quoi une boucle parallèle pourrait faire la course ; les valeurs de Peras restent des valeurs (P4 tel qu’écrit). Son coût est P3 : un graphe qui pointe vers ses parents s’écrit depuis le parent, ou par des numéros, comme r0 l’écrit aujourd’hui. Si le propriétaire la choisit, les étapes suivantes sont : prêter une valeur partagée lue dans une boucle plutôt que la tenir une fois de plus (les 2 000 opérations de compte par image de W1, la cible du protocole étant 0) ; F114 et F115 ; une écriture à travers une valeur partagée tenue par une autre ; et `Rc` dans un module managed.

### L’option r1 arrive (2026-11-17)

Acceptée par le propriétaire. `Rc<T>` est dans chaque build ; `PERAS_PROTO_RC=r0` et `r2` construisent les autres options mesurées, gardées pour que la mesure puisse être refaite, pour `scripts/bench-shared.mjs` seulement. Un programme sans `Rc` se construit comme avant, octet pour octet : les 214 constructions des bancs et des exemples comparées au compilateur d’avant cette décision.

- **Une valeur partagée lue dans une boucle est prêtée.** `const mesh = fleet[i].mesh` ne tient rien quand rien, de là à la fin de la fonction, ne change ni ne déplace `fleet` ou `i` : le vérificateur note chaque place changée avec la variable dont elle part (`Analysis::mutations`), et la descente lit la valeur à sa place à chaque usage (`lent_shared`). Les opérations de compte de W1 dans la boucle qui dessine tombent de 2 000 par image à 0, la cible du protocole. Un `let` tient encore la valeur une fois de plus, ce qui est refusé à un tour de `parallel for` (`bench/shared/parallel/holds.peras`).
- **Testé** par `packages/vite-plugin-peras/e2e/shared.test.ts` sur les deux allocateurs : chaque cas où prêter serait faux, une variable remplacée, un indice changé, un élément remplacé, le tableau agrandi ou déplacé, donne un nombre à lui, et rien ne reste vivant. Avec la règle cassée exprès, mutations et déplacements ignorés, les deux tests échouent (constat M024).
- **Documenté** dans [le guide](../guide/memory.md#partager-une-valeur), dont l’exemple est compilé par les tests de la documentation.
- **Un module managed refuse `Rc`** avec E0243, comme il refuse `sink` et `parallel for`, plutôt que d’atteindre la génération de code : les tests de la documentation construisent chaque exemple dans les deux modes, et celui du guide y rencontrait E0900. Depuis la [décision 0033](0033-shared-values-in-managed-modules.md), un module managed compile `Rc` aussi.

### Option r2 retirée (2026-11-17)

Sous la règle du propriétaire qu’aucune décision n’est une régression, r2 est retirée du compilateur : non retenue, ses variantes du runtime coûtaient 90 Ko à chaque build du compilateur. Ses chiffres restent dans ce registre, son code à b30819e ; `scripts/bench-shared.mjs` mesure r0 et r1.

Reste à faire, dans cet ordre : F114 et F115 ; une écriture à travers une valeur partagée tenue par une autre ou par un élément ; `Rc` dans un module managed.

### Exécution 2, et constats F114 et F115 (2026-11-17)

Exécution 2, au commit 7155f9d, après le prêt : W1 sous r1 à 1,033 de r0 (0,719 à 1,570), dans l’étendue de ses propres tours comme à l’exécution 1 ; ses opérations de compte dans la boucle qui dessine à 0 ; son module plus gros de 206 octets (14 989), la place d’où une valeur prêtée est lue étant écrite à chaque usage. W2 à 6,131 (5,343 à 9,549). `bench/shared/RESULTS.md` tient l’exécution.

F114 et F115, rencontrés par P2 et P3, sont fermés : un nom ou un champ rétréci est son option entière là où l’option est attendue ; `if (x.isSome())` rétrécit `x` dans son bloc ; un champ d’un `const` ou d’un paramètre est rétréci comme une variable. P3 tel qu’écrit se construit maintenant : sous r1 il donne 45, tel qu’écrit, et se corrige comme avant ; P2 tel qu’écrit ne rencontre plus que E0205, son paramètre écrit.

### Écritures à travers une valeur partagée tenue par une autre ou par un élément (2026-11-17)

`b.left.n = 5`, `fleet[0].mesh.tris.push(4)`, `all[1].leaf.n++` se construisent : la valeur est rendue propre à son détenteur là où elle est tenue, le détenteur d’abord quand il est lui-même partagé (`unique_handle`). Le runtime le fait sur place, dans un emplacement du détenteur (`shared_unique_slot`) ou dans la colonne de l’élément (`shared_unique_elem`), pour qu’une valeur que personne d’autre ne tient ne soit pas copiée. Testé par `nested`, `inner`, `elements`, `elementFields` et `stepped` dans le test de bout en bout, sur les deux allocateurs ; sans les deux appels, `nested` donne 520521 pour 110521. Les construire a trouvé F018 : un pas à travers un `Rc`, et un champ d’un `Rc` qu’un élément tient, étaient perdus sans erreur dans le compilateur de l’option r1 jusqu’ici.

- **2026-12-16, les options non choisies quittent le compilateur** ([constat F328](../findings.md)) : `PERAS_PROTO_RC` n’est plus lue. `scripts/bench-shared.mjs` les construit avec perasc à `b78b73f`, le dernier commit qui les tenait (`scripts/proto-compiler.mjs`), chaque option du script mesurée par ce compilateur, comme cette décision les a mesurées. Avec les autres options des décisions 0027 à 0045, le compilateur perd 42 072 octets, chaque module de `check-regression` identique.
