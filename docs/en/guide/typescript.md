# Coming from TypeScript

_French translation: [../../fr/guide/typescript.md](../../fr/guide/typescript.md)._

Peras reads as TypeScript, and a TypeScript developer meets two kinds of difference: forms that are written otherwise, and a few names that give another answer. The compiler names the first ones as you write them, with what Peras writes instead ([E0106](../errors/E0106.md)). This page lists both.

## The same program, twice

In TypeScript:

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

In Peras:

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

JavaScript calls both with the same objects, and gets the same text.

## What is written otherwise

### Types

| TypeScript                                  | Peras                                                                                                          |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `number`                                    | `f64`, or `i32` for what is counted; `number` names `f64` in a managed module ([types](../reference/types.md)) |
| `string`, `boolean`                         | `String`, `bool`                                                                                               |
| `T[]`, `readonly T[]`                       | `Array<T>`: a parameter is read only unless it says `inout`                                                    |
| `T \| undefined`, `x?: T`                   | `Option<T>` ([options](enums.md#options))                                                                      |
| `"light" \| "dark"`, `A \| B`               | an `enum`, whose variants may hold data ([enumerations](enums.md))                                             |
| `interface P { x: number }`, `type P = {…}` | `struct P { x: f64; }` ([structures](structures.md))                                                           |
| `class`                                     | a `struct`, its methods in an `impl` ([methods](methods.md))                                                   |
| `(x: number) => number`                     | `(f64) => f64`                                                                                                 |
| `Record<string, T>`                         | `Map<String, T>`                                                                                               |
| `any`, `unknown`                            | nothing: every value has one type                                                                              |

### Values

| TypeScript                | Peras                                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `a ? b : c`               | `match (a) { true => b, false => c }`, or an `if`                                                    |
| `a ?? b`                  | `a.unwrapOr(b)`                                                                                      |
| `a?.b`                    | `if (a.isSome()) { … a.b … }`; `a?.b` exists, and leaves the function with `None` when there is none |
| `a!`                      | `a.unwrapOr(…)`, or a test: the program says what happens when there is none                         |
| `{ x: 1, y: 2 }`          | `Point(1.0, 2.0)`: the name of the structure, its fields in their order                              |
| `const { x } = p`         | `const x = p.x;`                                                                                     |
| `const [a, b] = pair`     | `pair.0` and `pair.1`; a loop takes a pair apart, `for (const [k, v] of m)`                          |
| `[...xs, x]`              | `xs.concat([x])`                                                                                     |
| `a === b`, `a !== b`      | `a == b`, `a != b`: nothing is converted                                                             |
| `a ** b`                  | `Math.pow(a, b)`                                                                                     |
| `x as T`                  | `x.toI32()`, `x.toF64()`: a number is converted, never renamed                                       |
| `if (count)`, `if (name)` | `if (count != 0)`, `if (name.length > 0)`                                                            |
| `a <<= 1`, `a \|= b`      | `a = a << 1;`, `a = a \| b;`                                                                         |
| `xs[i++]`                 | `xs[i]`, then `i++;`: an increment is a statement                                                    |
| `new Map()`, `new Set()`  | `Map.new()`, `Set.new()`                                                                             |

### Statements and declarations

| TypeScript                                       | Peras                                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `function f(x: number): number { … }`            | `fn f(x: f64): f64 { … }`                                                                             |
| `const f = (x: number) => …`, outside a function | `fn f(x: f64): f64 { … }`                                                                             |
| `f(x: number, step = 1)`                         | every argument is given                                                                               |
| `switch (x) { case 1: … }`                       | `match (x) { 1 => …, _ => … }`, checked to cover every case                                           |
| `switch (text) { case "add": … }`                | `if (text == "add") { … } else if …`, or an `enum`, read once from the text                           |
| `try { … } catch`, `throw`                       | a `Result<T, E>`: `return Err(…)`, then `match` or `?` ([results](enums.md#results-errors-as-values)) |
| `do { … } while (…)`                             | `while (true) { … if (…) { break; } }`                                                                |
| `export default`, `import * as`, `import x from` | `export fn f`, `import { f } from "./file.peras";`                                                    |
| `;` left out                                     | `;` ends every statement                                                                              |

### Methods and globals

| TypeScript                              | Peras                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `String(x)`                             | `x.toString()`, or `` `${x}` ``                                                                                                      |
| `Number(s)`, `parseInt(s)`              | `s.parseF64()`, `s.parseI32()`: an `Option`, `None` when the text is not a number                                                    |
| `xs.sort((a, b) => a.age - b.age)`      | `xs.sortBy((x) => x.age)`, `xs.sortByDescending((x) => x.age)`                                                                       |
| `xs.toSorted()`                         | `let ys = xs.copy();`, then `ys.sort();`                                                                                             |
| `xs.at(-1)`, `xs.slice(1)`              | `xs[xs.length - 1]`, `xs.slice(1, xs.length)`                                                                                        |
| `numbers.join(", ")`                    | `numbers.map((n) => n.toString()).join(", ")`                                                                                        |
| `xs.flatMap(f)`, `xs.splice(…)`         | a loop, `slice` and `concat`                                                                                                         |
| `s[i]`, `s.charAt(i)`                   | `s.slice(i, i + 1)`                                                                                                                  |
| `s.charCodeAt(i)`                       | `s.toUtf8()[i]`, the byte                                                                                                            |
| `s.padEnd(n)`                           | `s + " ".repeat(n - s.length)`                                                                                                       |
| `/ab+c/`                                | the methods of `String`; Peras has no regular expression                                                                             |
| `Math.imul(a, b)`, `(a + b) \| 0`       | `a.wrappingMul(b)`, `a.wrappingAdd(b)`                                                                                               |
| `Math.random()`, `new Date()`           | the packages [`random-peras`](../../../packages/random-peras/README.md) and [`dates-peras`](../../../packages/dates-peras/README.md) |
| `JSON.parse(text)`, `JSON.stringify(x)` | `T.fromJson(text)`, which checks what it reads, `x.toJson()` ([JSON](managed.md#json))                                               |
| `console.log(x)`                        | `log(text)`, in a managed module                                                                                                     |
| `localStorage`                          | `storage`, in a managed module ([the browser](../reference/browser.md))                                                              |
| `setTimeout(f, 300)`                    | `setTimeout(Duration.ms(300), f)`, in a managed module                                                                               |

What a managed module does not have, a library's function or a part of the browser, it declares in an [`extern` block](managed.md#calling-javascript).

## What gives another answer

The same name, and another answer than JavaScript's:

- **Integers are integers.** `7 / 2` is `3`, since both are `i32`; `7.0 / 2.0` is `3.5`. A `+` past the largest `i32` stops a debug build, and wraps in a production one.
- **An index that does not exist stops the program**, with a `RangeError`, where JavaScript gives `undefined`.
- **A structure is a value.** `let b = a;` copies it, and a change to `b` never shows in `a`. In an owned module, an array, a text or a map given to another variable leaves the first ([memory](memory.md)).
- **A text is counted in bytes in an owned module**: `"é".length` is `2` there, and `1` in a managed one, as in JavaScript. `slice`, `indexOf` and `padStart` count the same way.
- **Letters and blanks are ASCII's**: `toUpperCase()` and `toLowerCase()` leave `é` as it is, and `trim()` removes spaces, tabs and line breaks, not a non-breaking space.
- **`split("")` and `replaceAll("", …)` go by characters**, and never cut an emoji in two. The text `replace` puts in is taken as it is: `$&` means nothing in it.
- **`sort()` sorts numbers as numbers**: `[10, 9]` gives `[9, 10]`, where JavaScript compares their texts.
- **Two calls that throw in JavaScript give an answer**: `s.repeat(n)`, `n` below zero, gives an empty text, and `encodeURIComponent` of half an emoji `%EF%BF%BD`.
- **`Math.hypot(a, b)` is `Math.sqrt(a * a + b * b)`**: its last digit can differ from JavaScript's.

Every other method, operator and function of `Math` that has its name in JavaScript gives JavaScript's answer, to the last bit, in both modes: `NaN` and `-0` in `Math.max`, `(1.005).toFixed(2)`, the text of `0.1 + 0.2`. A [test](../../../packages/vite-plugin-peras/e2e/javascript.test.ts) compares them on thousands of calls.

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

`differences()` gives `"3 3.5"`, `"2"`, `"École"`, `"9"` and `"NaN"`.

## What the compiler asks for

Three habits come within an hour. A value that is never read is an error, not a warning: a name that begins with `_` says it is meant. The type of a parameter and of a result is written, that of a variable is found. And a value that can be absent, or a call that can fail, says so in its type: the compiler then asks for the other case, once, where TypeScript finds it in production.

Next: [values and variables](basics.md).
