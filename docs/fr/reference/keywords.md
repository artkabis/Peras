# Mots-clés

Ces mots ne peuvent nommer ni une variable, ni une fonction, ni un type. Ils peuvent nommer un champ, `event.type`, comme en JavaScript.

## Utilisés

| Mot-clé             | Rôle                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `fn`                | déclare une fonction                                                                           |
| `struct`            | déclare une structure                                                                          |
| `enum`, `match`     | déclarent une énumération, décomposent une valeur ([énumérations](../guide/enums.md))          |
| `let`, `const`      | déclarent une variable, une constante                                                          |
| `export`, `import`  | montrent une déclaration aux autres fichiers, en prennent une ([modules](../guide/modules.md)) |
| `return`            | quitte une fonction, avec son résultat                                                         |
| `if`, `else`        | choisit entre deux branches                                                                    |
| `while`, `for`      | boucles                                                                                        |
| `break`, `continue` | quittent une boucle, passent au tour suivant                                                   |
| `true`, `false`     | les deux valeurs de `bool`                                                                     |
| `inout`, `sink`     | conventions de paramètres ([fonctions](../guide/functions.md#conventions-de-passage))          |
| `impl`, `interface` | méthodes, interfaces ([méthodes et interfaces](../guide/methods.md))                           |
| `type`              | alias de types ([types](types.md#alias-de-types))                                              |
| `async`, `await`    | code asynchrone, dans les modules managed ([modules managed](../guide/managed.md))             |

## Des mots qui n’ont un sens qu’à un endroit

Ils nomment une variable comme n’importe quel mot, et n’ont un sens que là où rien d’autre ne pourrait se trouver.

| Mot        | Où                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `of`       | dans `for (const x of xs)`                                                                             |
| `parallel` | devant `for` : [`parallel for`](../guide/control-flow.md#parallel-for)                                 |
| `self`     | le premier paramètre d’une méthode ([méthodes](../guide/methods.md))                                   |
| `test`     | devant un texte, `test "additionne" { … }` ([décision 0040](../decisions/0040-tests.md))               |
| `extern`   | devant un texte, `extern "date-fns" { … }` ([modules managed](../guide/managed.md#appeler-javascript)) |

## Réservés

| Mot-clé | Pourquoi                                                              |
| ------- | --------------------------------------------------------------------- |
| `trait` | gardé libre : Peras les appelle des interfaces                        |
| `class` | refusé volontairement : Peras utilise des structures et des fonctions |

## Réservés avec JavaScript

`case`, `catch`, `debugger`, `default`, `delete`, `do`, `extends`, `finally`, `function`, `implements`, `in`, `instanceof`, `new`, `null`, `package`, `private`, `protected`, `public`, `static`, `super`, `switch`, `this`, `throw`, `try`, `typeof`, `var`, `void`, `with` et `yield` ne nomment ni variable, ni fonction, ni type ([E0102](../errors/E0102.md)). JavaScript les réserve, aucun programme TypeScript ne le fait donc non plus ; gardés libres ici, un mot pourra recevoir un sens plus tard sans casser un programme ([décision 0096](../decisions/0096-what-a-version-may-change.md)). Un champ et une méthode peuvent porter n’importe lequel, comme en JavaScript : `event.default`, `store.delete(id)`.
