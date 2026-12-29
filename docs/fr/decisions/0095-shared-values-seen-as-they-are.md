# 0095 : Les valeurs partagées, vues comme ce qu’elles contiennent

[English version](../../en/decisions/0095-shared-values-seen-as-they-are.md)

_Statut : protocole enregistré le 29 décembre 2026, avant tout prototype et toute mesure, comme la règle du projet le demande. Il répond aux constats F401 et F417 ([constats](../findings.md)), le second trouvé en corrigeant le premier, et revient sur la boîte de la [décision 0033](0033-shared-values-in-managed-modules.md). Selon la règle du propriétaire du 17 novembre 2026, ce qui atterrit doit être une amélioration, jamais une régression._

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

_Chaque partie est consignée ici quand elle atterrit._
