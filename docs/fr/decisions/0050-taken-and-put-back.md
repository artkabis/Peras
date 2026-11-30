# 0050 : Une valeur sortie d’une table et remise

_Original anglais : [../../en/decisions/0050-taken-and-put-back.md](../../en/decisions/0050-taken-and-put-back.md)._

_Statut : protocole enregistré le 2026-11-30, avant tout prototype, comme le demande la règle du projet, après que son plancher a été mesuré (constat M041) en retirant de Peras (constat M046). Demandée par le propriétaire le 2026-11-30 : les copies qu’aucune lecture ne voit plus, le constat F125, la décision suivante. Selon la règle du propriétaire du 2026-11-17, l’option choisie doit être une amélioration, jamais une régression ; si aucune ne l’est, la décision le dit et rien n’est installé._

## Contexte

Ce que fait le compilateur aujourd’hui, lu avant d’écrire ceci (constat M020) :

- **`m.get(k)` copie une valeur qui tient un tampon** (`docs/fr/guide/collections.md`) : dans la grille d’A3, `let list = grid.get(key).unwrapOr([]); list.push(i); grid.set(key, list);` est abaissé en `buf.clone (map_value_h …)`, une nouvelle liste où les éléments de l’ancienne sont copiés, puis `map_put_i`, qui libère la valeur que l’entrée tenait, et `map_store_h`, qui range la nouvelle : une copie et une libération pour chaque particule de chaque image (l’IR optimisée d’A3 à `a20aa2e`). Le tableau de bord de la décision 0046 fait de même avec une structure qui tient une chaîne (constat F216).
- **À quoi sert la copie** : la table garde sa propre valeur pendant que `list` change. Là où la valeur est remise à la même clé avant que la table soit relue, rien ne peut voir la valeur propre de la table, et la copie et la libération sont un travail qu’aucune lecture n’utilise.
- **La seconde copie d’A3**, `const list = entry.1.copy()` dans la boucle sur la grille, est écrite dans le programme ; la retirer ne change rien de mesurable (ci-dessous).
- **Le plancher, en retirant de Peras** (constat M046), A3 à 300 images construit pour la production, 21 tours dans un seul processus, chaque version donnant le résultat de TypeScript, le contrôle A/A f3 face à lui-même à 1,003 (0,875 à 1,181) : la grille écrite à la main pour qu’aucune liste ne soit copiée, une table de la case vers l’indice de sa liste et la liste allongée sur place, **0,735** du temps de f3 (0,590 à 0,776), 1,491 fois celui de TypeScript là où f3 en prend 2,045 ; la seconde copie seule retirée, 0,998 ; les deux, 0,721. La copie d’une valeur qui tient une chaîne coûtait au tableau de bord environ 57 ms de ses 672 par 1 000 000 de lignes, mesurée en retirant (constat F202).

## Les options

- **t0, rien.** La référence.
- **t1, sortie et remise par le compilateur** : `let v = m.get(k).unwrapOr(d)`, puis `m.set(k2, v)` dans le même bloc, avec `k2` la même clé (la même variable locale, ou la même expression de variables locales dont aucune n’est assignée entre les deux), `m` ni lue ni changée entre les deux sauf à travers `v`, aucun `break`, `continue` ni `return` entre les deux, et `v` non lue après le `set` : le `get` est abaissé en une prise, la valeur de l’entrée déplacée dans `v` sans rien copier, l’entrée ne possédant rien jusqu’à ce que le `set` y range de nouveau sans rien libérer. Ce qu’écrit un utilisateur ne change pas. Entre la prise et le `set`, la valeur manque à la table ; seul un arrêt peut y stopper le programme, et un arrêt termine l’appel, comme il l’aurait fait avec la copie.
- **t2, une méthode `m.take(k)`** : `Some(valeur)` sortie de la table, la clé retirée, ou `None` ; `let list = grid.take(key).unwrapOr([])` écrit à la place de `get`, puis `set` comme aujourd’hui, qui ajoute de nouveau la clé à la fin de l’ordre d’insertion. Dans les deux modes. Elle change ce qu’écrit un utilisateur, une méthode à apprendre, et l’ordre que voit une boucle sur la table.
- **Non construite, dit maintenant : un bloc libéré réutilisé par la prochaine allocation de sa taille** (la réutilisation de Perceus, Reinking et al., PLDI 2021). Elle retirerait au plus l’allocation de la copie, ni la copie de ses éléments ni la libération, une partie de ce que retire t1 ; son plancher ne peut être mesuré en retirant sans construire son runtime, et elle est nommée ici pour une décision à part, pas classée sur une supposition (constat M001).

## Les programmes

- **A3**, la scène de particules de la décision 0047 avec f3, `bench/frame/particles-f3.peras`, face à TypeScript ; sous t2, écrite avec `take`.
- **Le tableau de bord** de la décision 0014, `bench/data/dashboard.peras`, à 1 000 000 de lignes, par `scripts/ab-data.mjs`.
- **P2, le jardin et les noyaux de `bench/browser`**, où aucune valeur n’est sortie d’une table : rien ne peut y être plus lent.
- **Chaque module du dépôt**, par `scripts/check-regression.mjs`.

## Ce qui est mesuré, enregistré maintenant

1. **L’exactitude** : le test différentiel, son générateur étendu à des valeurs sorties d’une table et remises, des chaînes, des tableaux et des structures qui les tiennent, la même clé et une autre, une lecture de la table entre les deux, un `continue` entre les deux, une valeur lue après le `set` ; passé avec `PERAS_DIFFERENTIAL_SEEDS=2000`, et échoué avec l’option cassée exprès (constat M015) ; chaque résultat d’A3, du tableau de bord et de P2 le même que celui de la référence ; sous t2, le même que celui de TypeScript, l’ordre d’une boucle sur la table compris.
2. **La vitesse** : chaque option face à t0 dans un seul processus, l’ordre alterné à chaque tour, 21 tours, avec un contrôle A/A (constat M042).
3. **La charge CPU** : le temps qu’un cœur est tenu occupé sur les images d’A3.
4. **La mémoire et les octets** : la taille de chaque module sous chaque option, par `check-regression` ; le pic de mémoire d’A3 et du tableau de bord.
5. **Le compilateur** : son temps (rapport médian au plus 1,05) et sa taille.
6. **La facilité** : sous t1, rien de ce qu’écrit un utilisateur ne change ; sous t2, les lignes changées dans A3 et le tableau de bord, et la notion apprise, dites avec les erreurs rencontrées en les écrivant.

## Les critères, enregistrés maintenant

Une option est retenue quand : chaque résultat est le même ; elle passe le test différentiel et y échoue quand elle est cassée ; A3 ou le tableau de bord prend au plus 0,95 du temps de t0, la médiane du contrôle A/A entre 0,95 et 1,05 ; P2, le jardin et chaque noyau prennent au plus 1,05 ; aucun module ne grossit, sauf ceux dont elle mesure le temps plus court, chacun nommé avec ses chiffres (constat M038) ; le compilateur n’est pas plus lent que 1,05. Parmi les options retenues, t1 plutôt que t2 sauf si t2 prend au plus 0,95 du temps de t1 sur A3, puisque t1 ne demande rien à un utilisateur.

## Ce que ceci ne peut pas montrer, dit maintenant

Les programmes sont ceux du projet : un programme qui lit la table entre le `get` et le `set`, ou qui garde `v` après, garde sa copie sous t1, et la mesure dit combien de fois cela arrive seulement dans ces programmes. Les copies du mode managed, les notes d’A1, sont celles de JavaScript et ne sont pas touchées ici.

## Enregistrement

### Les prototypes, 2026-11-30

Les deux options sont construites, chacune derrière `PERAS_PROTO_PUTBACK`, `t0` étant le défaut du build tant que la décision est ouverte ; mesurées par `scripts/bench-putback.mjs`.

- **t1**, `crates/perasc-ir/src/putback.rs`, une passe sur l'IR après la réutilisation des recherches (décision 0016) : là où une liste d'instructions trouve une entrée, copie ses buffers dans la branche où elle est trouvée, puis écrit la même clé en y rangeant de nouveau chacun de ces buffers, la copie devient `map_take_h`, qui donne le buffer que nomme la case, et le `set` donne l'entrée trouvée, `if e >= 0 { e2 = e } else { e2 = map_put… }`, ne libérant que la clé de chaîne qu'on lui a donnée. Sur A3 et sur le tableau de bord, la seule copie de chacun est prise (leur IR lu sous t1).
- **t2**, `m.take(k)` : une méthode de `Map` dans le vérificateur, un changement de la table comme `delete` ; dans un module possédé, l'entrée trouvée, chaque buffer pris, chaque scalaire lu, puis `map_forget_at`, qui retire l'entrée et libère sa clé de chaîne, pas sa valeur ; dans un module managé, `$mapTake`, `get` puis `delete`. `bench/frame/particles-take.peras` et `bench/data/dashboard-take.peras` sont A3 et le tableau de bord à une ligne près, `take` écrit pour `get` ; `bench/putback/take.peras` et `take.ts` vérifient ce que donne `take` et l'ordre d'une boucle après lui, dans les deux modes, face à TypeScript.

Écarts au protocole, dits avant toute mesure :

- **t1 est plus large qu'enregistré** sur une condition : `v` peut être lu après le `set`, qui range alors une copie de lui (`set(k, v.copy())`) ; la valeur que tenait la table appartient à `v` et est libérée avec lui, puisque la prise la lui a donnée. Les autres conditions tiennent, et une de plus : chaque buffer copié dans la branche où la clé est trouvée est rangé de nouveau par le `set` qui suit.
- **`take(k).unwrapOr(d)` de t2** passe par une option, non par le pas que `get(k).unwrapOr(d)` fait sans elle (décision 0017) : le prototype mesure `take` tel qu'une première version le donnerait.
- **Ce qu'a trouvé le test différentiel**, son générateur étendu des dix cas que nomme le protocole et de trois de plus sous t2 : un premier t1 prenait une valeur dont la clé de chaîne était changée sur place entre les deux, `k += "b"`, la condition étant écrite « non affectée » là où une chaîne change par un prêt (graine 49, telle que le test la générait avant son extension). La variable de la clé ne doit plus du tout être nommée entre les deux. Puis, avec `PERAS_DIFFERENTIAL_SEEDS=2000`, t0, t1 et t2 passent ; t1 cassé exprès de quatre façons (cette vérification de la clé, celle d'une instruction qui sort, celle de la table nommée entre les deux, la libération de la clé donnée) et `map_forget_at` de t2 sans son compte le font chacun échouer. Les programmes générés atteignent la prise 59 fois sur 150 graines.
