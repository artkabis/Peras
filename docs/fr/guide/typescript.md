# Venir de TypeScript

_Version anglaise, qui fait foi : [../../en/guide/typescript.md](../../en/guide/typescript.md)._

Peras se lit comme TypeScript, et qui vient de TypeScript rencontre deux sortes de différences : des formes qui s’écrivent autrement, et quelques noms qui donnent une autre réponse. Le compilateur nomme les premières quand vous les écrivez, avec ce que Peras écrit à la place ([E0106](../errors/E0106.md)). Cette page donne les deux listes.

## Le même programme, deux fois

En TypeScript :

```ts
interface Order {
  customer: string;
  amount: number;
  note?: string;
}

export function best(orders: Order[], least: number): string {
  const kept = orders.filter((o) => o.amount >= least);
  if (kept.length === 0) return "none";
  kept.sort((a, b) => b.amount - a.amount);
  const { customer, note } = kept[0]!;
  return `${customer}: ${note ?? "no note"}`;
}
```

En Peras :

```peras build
export struct Order {
  customer: String;
  amount: f64;
  note: Option<String>;
}

export fn best(orders: Array<Order>, least: f64): String {
  let kept = orders.filter((o) => o.amount >= least);
  if (kept.length == 0) return "none";
  kept.sortByDescending((o) => o.amount);
  const note = kept[0].note.unwrapOr("no note");
  return `${kept[0].customer}: ${note}`;
}
```

JavaScript appelle les deux avec les mêmes objets, et reçoit le même texte.

## Ce qui s’écrit autrement

### Les types

| TypeScript                                  | Peras                                                                                                                  |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `number`                                    | `f64`, ou `i32` pour ce qui se compte ; `number` désigne `f64` dans un module managed ([types](../reference/types.md)) |
| `string`, `boolean`                         | `String`, `bool`                                                                                                       |
| `T[]`, `readonly T[]`                       | `Array<T>` : un paramètre ne peut qu’être lu, sauf s’il dit `inout`                                                    |
| `T \| undefined`, `x?: T`                   | `Option<T>` ([options](enums.md#les-options))                                                                          |
| `"light" \| "dark"`, `A \| B`               | un `enum`, dont les variantes peuvent porter des données ([énumérations](enums.md))                                    |
| `interface P { x: number }`, `type P = {…}` | `struct P { x: f64; }` ([structures](structures.md))                                                                   |
| `class`                                     | un `struct`, ses méthodes dans un `impl` ([méthodes](methods.md))                                                      |
| `(x: number) => number`                     | `(f64) => f64`                                                                                                         |
| `Record<string, T>`                         | `Map<String, T>`                                                                                                       |
| `any`, `unknown`                            | rien : chaque valeur a un seul type                                                                                    |

### Les valeurs

| TypeScript                | Peras                                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `a ? b : c`               | `match (a) { true => b, false => c }`, ou un `if`                                                    |
| `a ?? b`                  | `a.unwrapOr(b)`                                                                                      |
| `a?.b`                    | `if (a.isSome()) { … a.b … }` ; `a?.b` existe, et quitte la fonction avec `None` quand il n’y a rien |
| `a!`                      | `a.unwrapOr(…)`, ou un test : le programme dit ce qui se passe quand il n’y a rien                   |
| `{ x: 1, y: 2 }`          | `Point(1.0, 2.0)` : le nom de la structure, ses champs dans leur ordre                               |
| `const { x } = p`         | `const x = p.x;`                                                                                     |
| `const [a, b] = pair`     | `pair.0` et `pair.1` ; une boucle sépare une paire, `for (const [k, v] of m)`                        |
| `[...xs, x]`              | `xs.concat([x])`                                                                                     |
| `a === b`, `a !== b`      | `a == b`, `a != b` : rien n’est converti                                                             |
| `a ** b`                  | `Math.pow(a, b)`                                                                                     |
| `x as T`                  | `x.toI32()`, `x.toF64()` : un nombre se convertit, il ne change jamais de nom                        |
| `if (count)`, `if (name)` | `if (count != 0)`, `if (name.length > 0)`                                                            |
| `a <<= 1`, `a \|= b`      | `a = a << 1;`, `a = a \| b;`                                                                         |
| `xs[i++]`                 | `xs[i]`, puis `i++;` : une incrémentation est une instruction                                        |
| `new Map()`, `new Set()`  | `Map.new()`, `Set.new()`                                                                             |

### Les instructions et les déclarations

| TypeScript                                        | Peras                                                                                                                            |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `function f(x: number): number { … }`             | `fn f(x: f64): f64 { … }`                                                                                                        |
| `const f = (x: number) => …`, hors d’une fonction | `fn f(x: f64): f64 { … }`                                                                                                        |
| `f(x: number, step = 1)`                          | chaque argument est donné                                                                                                        |
| `switch (x) { case 1: … }`                        | `match (x) { 1 => …, _ => … }`, dont chaque cas est vérifié                                                                      |
| `switch (texte) { case "add": … }`                | `if (texte == "add") { … } else if …`, ou un `enum`, lu une fois depuis le texte                                                 |
| `try { … } catch`, `throw`                        | un `Result<T, E>` : `return Err(…)`, puis `match` ou `?` ([résultats](enums.md#les-résultats--des-erreurs-qui-sont-des-valeurs)) |
| `do { … } while (…)`                              | `while (true) { … if (…) { break; } }`                                                                                           |
| `export default`, `import * as`, `import x from`  | `export fn f`, `import { f } from "./file.peras";`                                                                               |
| `;` omis                                          | `;` finit chaque instruction                                                                                                     |

### Les méthodes et les noms globaux

| TypeScript                              | Peras                                                                                                                                    |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `String(x)`                             | `x.toString()`, ou `` `${x}` ``                                                                                                          |
| `Number(s)`, `parseInt(s)`              | `s.parseF64()`, `s.parseI32()` : une `Option`, `None` quand le texte n’est pas un nombre                                                 |
| `xs.sort((a, b) => a.age - b.age)`      | `xs.sortBy((x) => x.age)`, `xs.sortByDescending((x) => x.age)`                                                                           |
| `xs.toSorted()`                         | `let ys = xs.copy();`, puis `ys.sort();`                                                                                                 |
| `xs.at(-1)`, `xs.slice(1)`              | `xs[xs.length - 1]`, `xs.slice(1, xs.length)`                                                                                            |
| `numbers.join(", ")`                    | `numbers.map((n) => n.toString()).join(", ")`                                                                                            |
| `xs.flatMap(f)`, `xs.splice(…)`         | une boucle, `slice` et `concat`                                                                                                          |
| `s[i]`, `s.charAt(i)`                   | `s.slice(i, i + 1)`                                                                                                                      |
| `s.charCodeAt(i)`                       | `s.toUtf8()[i]`, l’octet                                                                                                                 |
| `s.padEnd(n)`                           | `s + " ".repeat(n - s.length)`                                                                                                           |
| `/ab+c/`                                | les méthodes de `String` ; Peras n’a pas d’expression régulière                                                                          |
| `Math.imul(a, b)`, `(a + b) \| 0`       | `a.wrappingMul(b)`, `a.wrappingAdd(b)`                                                                                                   |
| `Math.random()`, `new Date()`           | les paquets [`random-peras`](../../../packages/random-peras/README.fr.md) et [`dates-peras`](../../../packages/dates-peras/README.fr.md) |
| `JSON.parse(text)`, `JSON.stringify(x)` | `T.fromJson(text)`, qui vérifie ce qu’il lit, `x.toJson()` ([JSON](managed.md#json))                                                     |
| `console.log(x)`                        | `log(text)`, dans un module managed                                                                                                      |
| `localStorage`                          | `storage`, dans un module managed ([le navigateur](../reference/browser.md))                                                             |
| `setTimeout(f, 300)`                    | `setTimeout(Duration.ms(300), f)`, dans un module managed                                                                                |

Ce qu’un module managed n’a pas, la fonction d’une bibliothèque ou une partie du navigateur, il le déclare dans un [bloc `extern`](managed.md#appeler-javascript).

## Ce qui donne une autre réponse

Le même nom, et une autre réponse que celle de JavaScript :

- **Les entiers sont des entiers.** `7 / 2` vaut `3`, puisque les deux sont des `i32` ; `7.0 / 2.0` vaut `3.5`. Un `+` au-delà du plus grand `i32` arrête un build de débogage, et boucle dans un build de production.
- **Un indice qui n’existe pas arrête le programme**, avec une `RangeError`, là où JavaScript donne `undefined`.
- **Une structure est une valeur.** `let b = a;` la copie, et un changement de `b` ne se voit jamais dans `a`. Dans un module owned, un tableau, un texte ou une table donnés à une autre variable quittent la première ([mémoire](memory.md)).
- **Un texte se compte en octets dans un module owned** : `"é".length` y vaut `2`, et `1` dans un module managed, comme en JavaScript. `slice`, `indexOf` et `padStart` comptent de même.
- **Les lettres et les blancs sont ceux de l’ASCII** : `toUpperCase()` et `toLowerCase()` laissent `é` tel quel, et `trim()` retire les espaces, les tabulations et les sauts de ligne, pas une espace insécable.
- **`split("")` et `replaceAll("", …)` vont par caractères**, et ne coupent jamais un emoji en deux. Le texte que `replace` met en place est pris tel quel : `$&` n’y veut rien dire.
- **`sort()` trie les nombres comme des nombres** : `[10, 9]` donne `[9, 10]`, là où JavaScript compare leurs textes.
- **Deux appels qui lèvent une erreur en JavaScript donnent une réponse** : `s.repeat(n)`, `n` sous zéro, donne un texte vide, et `encodeURIComponent` d’une moitié d’emoji `%EF%BF%BD`.
- **`Math.hypot(a, b)` est `Math.sqrt(a * a + b * b)`** : son dernier chiffre peut différer de celui de JavaScript.

Toutes les autres méthodes, tous les autres opérateurs et toutes les autres fonctions de `Math` qui portent leur nom de JavaScript donnent la réponse de JavaScript, au dernier bit, dans les deux modes : `NaN` et `-0` dans `Math.max`, `(1.005).toFixed(2)`, le texte de `0.1 + 0.2`. Un [test](../../../packages/vite-plugin-peras/e2e/javascript.test.ts) les compare sur des milliers d’appels.

```peras build
export fn differences(): Array<String> {
  let numbers = [10, 9];
  numbers.sort();
  return [
    `${7 / 2} ${7.0 / 2.0}`,
    `${"é".length}`,
    "École".toLowerCase(),
    `${numbers[0]}`,
    `${Math.max(NaN, 1.0)}`,
  ];
}
```

`differences()` donne `"3 3.5"`, `"2"`, `"École"`, `"9"` et `"NaN"`.

## Ce que le compilateur demande

Trois habitudes viennent en une heure. Une valeur jamais lue est une erreur, pas un avertissement : un nom qui commence par `_` dit que c’est voulu. Le type d’un paramètre et d’un résultat s’écrit, celui d’une variable se trouve. Et une valeur qui peut manquer, ou un appel qui peut échouer, le dit dans son type : le compilateur demande alors l’autre cas, une fois, là où TypeScript le découvre en production.

Suite : [valeurs et variables](basics.md).
