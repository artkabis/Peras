# 0095 : Les valeurs partagées, vues comme ce qu’elles contiennent

[English version](../../en/decisions/0095-shared-values-seen-as-they-are.md)

_Statut : **v, la valeur elle-même, atterrie le 29 décembre 2026** pour les modules managed, et **o1, le refus**, pour les owned ; protocole enregistré le même jour, avant tout prototype et toute mesure, comme la règle du projet le demande. Il répond aux constats F401 et F417 ([constats](../findings.md)), le second trouvé en corrigeant le premier, et revient sur la boîte de la [décision 0033](0033-shared-values-in-managed-modules.md). Selon la règle du propriétaire du 17 novembre 2026, ce qui atterrit doit être une amélioration, jamais une régression._

## Contexte

Ce que fait le compilateur aujourd’hui, lu et essayé avant d’écrire ceci (constats M019, M020) :

- **Le `Rc<T>` d’un module managé est une boîte**, `{ v, n }`, la valeur et le nombre de ceux qui la tiennent (décision 0033, option m3). JavaScript voit la boîte là où la déclaration annonce la valeur : une page qui lit `make().x` obtient `undefined`, une qui donne `{ x: 3 }` obtient une erreur ; de même un `extern`, `T.fromJson(text)` et `x.toJson()` (F401).
- **Tous ceux qui la tiennent ne sont pas comptés** (F417). Sur 115 petits programmes écrits pour cette décision et qui se construisent dans les deux modes, 17 donnent une autre valeur dans un module managé : `let e = d; e.n = 5;` change aussi `d` quand la structure contient une valeur partagée ou une fonction ; une structure donnée à `Rc.new` change encore par son premier nom ; un tableau lu dans une valeur partagée change celui qui est partagé ; ce que `filter`, `slice` et `concat` gardent s’écrit à travers les deux tableaux.
- **Une écriture copie tout ce qui se trouve dessous.** La valeur qu’écrit l’un de plusieurs est copiée par `structuredClone`, les valeurs partagées qu’elle contient avec elle : une nouvelle version d’un arbre, faite en changeant une feuille, copie l’arbre entier à chaque niveau.
- **Celui d’un module owned est un bloc compté de sa mémoire**, dont le chargeur donne l’adresse telle quelle, déclarée `void`, et qu’il ne libère jamais (F401).
- **Un module managé ne copie déjà une structure que là où il le faut** ([décision 0077](0077-structures-shared-or-copied.md), option s2) : un type qu’aucune instruction ne change sur place ne se distingue pas de sa copie, et il est partagé ; un type qu’une instruction change est copié là où un second nom verrait le changement. Une valeur partagée échappe aujourd’hui à cette règle.

## Options

Pour un module managé :

- **b. La boîte, ouverte à la frontière.** Comme aujourd’hui à l’intérieur ; chaque fonction qui prend ou donne une valeur partagée reçoit un second export pour les pages, qui ouvre et fait les boîtes, aussi profond que va le type, et de même les `extern` et le JSON. Ceux qui échappaient au compte sont comptés.
- **v. La valeur elle-même.** `Rc.new(x)` est `x`. Là où aucune instruction du module n’écrit à travers une valeur partagée de ce type, rien de plus : on la lit, et on la partage. Là où une instruction le fait, la valeur porte son compte, une propriété qu’aucune énumération ne montre, créée quand un second la prend ; une écriture à travers l’un de plusieurs copie d’abord la valeur, selon son type, et tient une fois de plus les valeurs partagées qu’elle contient au lieu de les copier. La règle de la décision 0077 dit où quelqu’un la prend.
- **c. La valeur, copiée.** Comme v sans compte : là où le module écrit à travers une valeur partagée du type, chacun qui la prend en prend une copie.
- **r. Refusée**, E0900, partout où JavaScript en verrait une.

Pour un module owned :

- **o1. Refusée**, E0900, à la fonction exportée.
- **o2. Lue par le chargeur**, qui copierait la valeur hors de son bloc et en ferait un d’une valeur donnée.

La référence, ce qu’un utilisateur a sans aucune d’elles (M053) : le même programme en TypeScript, des objets simples changés par copies.

**Non construites, et pourquoi.** r, pour un module managé : la [décision 0080](0080-managed-modules-that-import-each-other.md) laisse un autre module prendre une valeur partagée par l’export même dont se sert une page, et rien ne dit au compilateur lequel des deux le fera. o2 : un type qui se contient lui-même à travers `Rc`, la raison d’en avoir un dans la plupart des programmes, demande un lecteur et un écrivain à lui dans chaque chargeur ; elle est gardée comme idée (I119). b : seulement si v manque à un critère ; son plancher, la boîte telle quelle sans aucune conversion, est mesuré à côté des autres.

## Protocole, enregistré avant tout prototype

`node scripts/bench-shared-seen.mjs` mesure ; `--check` fait un petit tour de tout, avec les contrôles du projet.

**Les programmes**, modules managés construits pour la production, dans `bench/shared/` :

- **W1**, **W2** et **W3** de la décision 0033 : l’étang et son maillage partagé, un arbre de 1 000 000 de nœuds construit et additionné, 1 000 000 d’écritures à travers l’un de deux ;
- **W4**, une flotte : 1 000 lanternes tiennent un même maillage de 3 000 nombres, 100 d’entre elles écrivent dans le leur, toutes sont additionnées ;
- **W5**, des versions : un arbre équilibré de 4 095 nœuds, 2 000 changements d’un nœud, chacun une nouvelle version qui partage ce qu’elle n’a pas changé, la version d’avant gardée et additionnée à la fin.

**Les critères.** Une borne est tenue quand le haut de l’intervalle à 95 % du rapport est dessous (un bootstrap sur les tours, `scripts/stats.mjs`) ; indéterminée quand une version mesurée deux fois, le A/A, s’écarte plus que la marge de la borne.

- **K1, juste** : chaque programme des tests de bout en bout des valeurs partagées donne dans un module managé, pour le débogage et pour la production, ce qu’il donne dans un module owned ; et une valeur partagée passe comme sa déclaration le dit : vers une page et depuis elle, par `extern`, par le JSON dans les deux sens, entre deux modules managés, une valeur dans une valeur comprise. Un programme qui n’est pas d’accord écarte son option.
- **K2, vitesse**, face à la boîte d’aujourd’hui : W1, W3 et W4 au plus 1,05 ; W2 au plus 0,90 ; W5 au plus 0,50. Le temps de TypeScript est donné à côté.
- **K3, mémoire** : le tas JavaScript que gardent l’arbre de W2 et la flotte de W4, après une collecte, au plus 1,10 de celui de la boîte ou 64 Kio de plus, le plus grand des deux (M037).
- **K4, octets** : un module sans valeur partagée est identique (`check-regression`), et un module qui en a une n’est pas plus lourd, minifié et compressé, que celui de la boîte et 64 octets.
- **K5, le compilateur** : au plus 4 096 octets de plus que celui de `9cfcb1f`, le refus o1 et les deux corrections des modules owned (F415, F416) compris, qu’un squelette construit le même jour pèse à 2 784 ; son temps de compilation au plus 1,05 de celui de `9cfcb1f` (rapport médian).
- **K6, facilité** : aucune ligne d’aucun programme ne change ; ce qu’écrit une page est compté pour chaque option.

**Choix** : parmi les options qui tiennent tous les critères, le moins d’octets livrés, puis le moins de temps sur W2 à W5 (moyenne géométrique).

**La mesure** (décision 0054, lignes G1 à G8) : Node, un seul processus ; 3 séries de 21 tours, chaque version chargée de nouveau à chaque série et l’ordre tiré à chaque tour (M061, M106) ; chaque référence mesurée deux fois ; le résultat de chaque appel vérifié ; les tours de chauffe laissés de côté et dits ; chaque tour gardé dans `results.json`, avec la machine, les versions et le commit. La boîte est construite par perasc à `9cfcb1f`, le dernier commit qui l’écrit (`scripts/proto-compiler.mjs`).

## Ce qui a été regardé avant le protocole

À la main, sur le JavaScript qu’un module managé écrit pour W2, les contrôles tournant à côté, donc un ordre de grandeur et rien de plus : l’arbre a pris 106 à 115 ms avec ses boîtes et 73 à 80 sans, ses arguments non comptés ; compté par une propriété à chaque appel, pas moins qu’avec la boîte. D’où la règle de v : un argument est prêté, et compté seulement là où il est gardé.

## Ce que ceci ne peut pas montrer, dit maintenant

- Les programmes sont petits. À quelle fréquence une application écrit à travers une valeur partagée, face à celle où elle la lit seulement, n’est pas su : aucun programme hors de ce dépôt n’utilise ceux de Peras.
- Une page qui garde un objet qu’elle a donné, et le change ensuite, change ce que le module partage, comme pour toute structure d’un module managé ; le compte ne sait rien des variables d’une page.
- Seul Node est mesuré ; les tests de bout en bout font tourner les programmes dans Chromium pour leurs résultats.

## Registre

- **2026-12-29, les prototypes**, à `8dfdb15` et `7a44186` : v, c et o1 sont construites, le plancher de b est la boîte telle que perasc l’écrivait à `9cfcb1f`. `Rc.new(x)` s’écrit `x` ; là où aucune instruction du module n’écrit à travers une valeur partagée de son type, rien de plus. Là où l’une le fait, v s’écarte de ce qu’en disait le protocole sur deux points, chacun essayé avant d’être pris :
  - **le compte est un champ privé, pas une propriété.** Une propriété qu’aucune énumération ne montre, `Object.defineProperty`, faisait prendre trois fois plus de temps à W5, et `Reflect.ownKeys` la montre ; un champ privé ne se montre nulle part, et se lit aussi vite que celui de la boîte.
  - **seules les copies que fait une écriture en portent un.** Mis sur chaque valeur tenue deux fois, avec un test pour celles qu’une page a gelées, le code pesait 89 à 97 octets de plus que celui de la boîte, là où K4 en permet 64, et deux valeurs partagées tirées d’une même structure changeaient ensemble, 555 là où un module owned donne 511. Une valeur sans compte, tout juste faite, donnée par une page ou par un autre module, est copiée à sa première écriture, qui que ce soit qui la tienne ; les écritures suivantes se font sur place tant que personne d’autre ne tient la copie. Le prix est une copie, une fois, d’une valeur écrite par le seul qui la tient.
  - La copie se fait champ par champ : un littéral ou un étalement, `{ ...x }`, fait un objet dont V8 écrit ensuite un nombre trois fois plus lentement dans une boucle (W3, 8,3 ms pour 2,5).
- **Deux autres écarts.** W5 est chronométrée à 200 changements, pas 2 000 : 200 prennent 1,39 s par appel à la boîte. W1, dont la boîte chronométrée deux fois s’écartait d’elle-même de 5,5 % après trois passages, contre une marge de 5 % pour sa borne, l’a été en quatre passages, par une règle qui ne lit que la référence (`595ba78`).
- **Ce que les programmes ont rencontré.** Deux mille programmes tirés au hasard sur des valeurs que plusieurs noms tiennent (`scripts/drawn-holders.mjs`), owned contre managed, et ce que chaque défaut suggérait d’essayer à la main, ont trouvé seize défauts, la plupart silencieux et plus anciens que cette décision : [F415, F416, F418 à F421 et F423 à F432](../findings.md). Chacun est corrigé avec un test qui échouait avant ; de F416, une écriture reste refusée, avec sa raison. Deux sont des règles que le langage avait déjà et ne tenait pas dans les deux modes : `&` marque un argument `inout` et rien d’autre (F426), et ce que contient une valeur partagée se lit seulement, par un nom que donne un `match` ou une boucle aussi (F429).

### La mesure, à `595ba78`

Node 24.22.3, Intel(R) Xeon(R) Processor @ 2.10GHz, 4 cores ; 3 passages de 21 tours, 4 pour W1 ; [tous les tableaux](../../../bench/shared/SEEN.md), [tous les tours](../../../bench/shared/results.json). Temps médians en millisecondes ; rapports avec leurs intervalles à 95 %.

|                   | TypeScript | la boîte |     v |    c |                v / la boîte |          c / la boîte |
| ----------------- | ---------: | -------: | ----: | ---: | --------------------------: | --------------------: |
| W1, l’étang       |       62,1 |     82,2 |  80,5 | 80,9 |       0,979 (0,962 à 0,986) | 0,986 (0,981 à 0,992) |
| W2, un arbre      |       31,4 |     58,2 |  49,9 | 49,5 |       0,852 (0,834 à 0,861) | 0,853 (0,834 à 0,872) |
| W3, des écritures |       5,20 |     2,54 |  2,54 | 5,01 |       0,997 (0,990 à 1,003) | 1,917 (1,893 à 1,962) |
| W4, une flotte    |       1,03 |     6,73 | 0,907 | 14,0 |       0,133 (0,127 à 0,161) | 1,945 (1,832 à 2,143) |
| W5, des versions  |      0,169 |    1 390 | 0,383 |  167 | 0,00027 (0,00026 à 0,00027) | 0,118 (0,116 à 0,119) |

|                                     | TypeScript | la boîte |      v |      c |
| ----------------------------------- | ---------: | -------: | -----: | -----: |
| W2, un arbre, tas gardé, Kio        |     46 875 |   85 938 | 46 875 | 46 875 |
| W4, une flotte, tas gardé, Kio      |      2 422 |    2 442 |  2 438 | 23 581 |
| W1, l’étang, octets du module       |            |    2 695 |  2 679 |  2 679 |
| W2, un arbre, octets du module      |            |      339 |    299 |    299 |
| W3, des écritures, octets du module |            |      199 |    248 |    134 |
| W4, une flotte, octets du module    |            |      455 |    496 |    360 |
| W5, des versions, octets du module  |            |      537 |    584 |    495 |

- **K1, juste.** 28 programmes du nouveau jeu et 11 de la décision 0032, managed pour le débogage et pour la production, et 2 000 tirés au hasard, en un fichier et coupés en deux, donnent ce que donne le module owned, avec v comme avec c. La boîte donne une autre valeur, ou aucune, pour 21 des 28. Comment une page, un `extern`, le JSON et un autre module voient une valeur partagée est tenu par les tests de bout en bout.
- **K2, la vitesse.** v tient chaque borne : un arbre prend 0,852 (0,834 à 0,861) du temps de la boîte, une flotte 0,133 (0,127 à 0,161), des versions d’un arbre moins d’un millième, puisqu’une écriture ne copie plus tout ce qui pend dessous. L’étang et les écritures par un détenteur prennent le temps de la boîte. c manque W3 et W4 : la copie de chaque détenteur se fait, qu’il écrive ou non.
- **K3, la mémoire.** L’arbre garde 46 875 Kio, autant que celui de TypeScript, là où la boîte en gardait 85 938 ; la flotte autant qu’avant. c garde 23 581 Kio pour la flotte : un maillage par lanterne. Elle est écartée.
- **K4, les octets**, minifiés et compressés. Avec v, un module qui ne fait que lire ses valeurs partagées est plus petit que celui de la boîte, un qui écrit 41 à 49 octets plus grand, sous les 64 permis. Aucun module qui n’en contient pas ne change : 559 du dépôt, écrits pareils par les deux compilateurs (`check-regression`).
- **K5, le compilateur** : 3 619 520 octets, 14 440 de moins qu’à `9cfcb1f`, bien qu’il porte les refus et toutes les corrections : les copies du tri de la bibliothèque standard qu’il portait sont parties (F422). Son temps de compilation est 1,000 (0,893 à 1,051) de ce qu’il était.
- **K6, l’aisance.** Aucune ligne d’aucun programme ne change. Une page écrit `make().x` et donne `{ x: 3 }`, là où il lui fallait connaître `make().v.x` et `{ v: { x: 3 }, n: 1 }`.

**Verdict : v**, qui tient tous les critères là où c en manque trois ; b, la boîte ouverte à la frontière, ne devait être construite que si v en manquait un. Et **o1** pour un module owned : E0900 à la fonction exportée, qui nomme la valeur partagée, là où le chargeur donnait une adresse déclarée `void`.

**Ce qui reste.** Un module owned dont le chargeur lit les valeurs partagées, pour une page (idée I119) ; des méthodes appelées à travers l’une d’elles (I120) ; une écriture à travers celle que tient un paramètre `inout`, dans un module owned (F416) ; et un tableau lu dans une option, une table ou un autre tableau, qu’un module managed partage comme le fait JavaScript et qu’un module owned copie : au propriétaire de choisir (F433).
