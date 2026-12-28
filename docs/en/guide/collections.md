# Arrays, strings and options

Options, arrays and strings are compiled. Arrays and strings live on the heap, with one owner each: the [memory](memory.md) page has the rules.

## `Array<T>`

A growable list of values of one type, written `[a, b, c]`. Its elements live on the heap, in the module's memory. <span class="status compiled">compiled</span>

```peras build
export fn evens(n: i32): Array<i32> {
  let found: Array<i32> = [];
  for (let i = 0; i < n; i++) {
    if (i % 2 == 0) {
      found.push(i);
    }
  }
  return found;
}

export fn first(xs: Array<i32>): i32 {
  if (xs.length == 0) {
    return -1;
  }
  return xs[0];
}

export fn scale(xs: inout Array<f64>, k: f64): void {
  for (let i = 0; i < xs.length; i++) {
    xs[i] = xs[i] * k;
  }
}
```

| Member       | Gives                                                    |
| ------------ | -------------------------------------------------------- |
| `xs.length`  | the number of elements, an `i32`                         |
| `xs.push(x)` | adds `x` at the end                                      |
| `xs.pop()`   | removes the last element: `Option<T>`, `None` when empty |
| `xs[i]`      | the element at index `i`                                 |
| `xs[i] = v`  | replaces it; `+=` and the others, `++` and `--` work too |
| `xs.copy()`  | a new array with the same elements                       |

**Indices are checked.** An index outside `0` to `xs.length - 1` stops the program with a `RangeError`, before any memory is touched. `push` makes room as needed, doubling it, so that adding elements one by one costs a constant time each, on average.

An array holds any type: numbers, booleans, strings, arrays, structures, options of numbers. An array of structures keeps one buffer per field, its columns: `points[i].x` reads one number from the `x` column, and a loop over `x` alone touches nothing else. An array of strings or of arrays owns them: releasing it releases them, and `copy()` copies them too. Two limits remain: `pop()` on an array of strings or arrays, which would give an option holding one, and `==` between such arrays.

```peras build
struct Point {
  x: f64;
  y: f64;
}

export fn centroid(points: Array<Point>): Point {
  let sx = 0.0;
  let sy = 0.0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  const n = points.length.toF64();
  return Point(sx / n, sy / n);
}

export fn shift(points: inout Array<Point>, dx: f64): void {
  for (let i = 0; i < points.length; i++) {
    points[i].x += dx;
  }
}
```

### Filled at once, and the index

As in JavaScript, `new Array(n).fill(value)` makes an array of `n` elements, and `Array.from({ length: n }, (_, i) => …)` one whose elements are made from their index; and the arrow given to `map`, `filter`, `find`, `findIndex`, `some` and `every` may take the index after the element ([decision 0088](../decisions/0088-ranges-filled-arrays-and-the-index.md)). <span class="status compiled">compiled</span>

```peras build
export fn weighted(prices: Array<f64>): Array<f64> {
  return prices.map((price, rank) => price * (rank + 1).toF64());
}

export fn sieve(n: i32): Array<bool> {
  let prime = new Array(n).fill(true);
  for (let i = 2; i < n; i++) {
    if (prime[i]) for (let k = i * 2; k < n; k += i) prime[k] = false;
  }
  return prime;
}

export fn squares(n: i32): Array<i32> {
  return Array.from({ length: n }, (_, i) => i * i);
}
```

Each place holds a copy of the value: `new Array(3).fill(row)` gives three rows, where JavaScript gives one row three times. A length below zero stops the program. `new Array(n)` alone and `{ length: n }` anywhere else mean nothing, and are refused.

### A queue

`xs.shift()` takes the first element out, `None` when there is none, and `xs.unshift(x)` puts one there: an array is a queue, as in JavaScript ([decision 0089](../decisions/0089-a-queue.md)). <span class="status compiled">compiled</span>

```peras build
export fn reached(next: Array<Array<i32>>): i32 {
  let seen = new Array(next.length).fill(false);
  let queue = [0];
  let count = 0;
  while (queue.length > 0) {
    const at = queue.shift().unwrapOr(0);
    if (seen[at]) continue;
    seen[at] = true;
    count += 1;
    for (const n of next[at]) queue.push(n);
  }
  return count;
}
```

JavaScript moves every element at each `shift` of a long array, which V8 makes hundreds of times slower past a few tens of thousands of elements. Peras leaves the place empty and moves them seldom: a queue of 100,000 costs no more than one of 100. In a managed module this holds for a local variable used only by `push`, `shift` and `length`; any other array has the engine's own `shift`.

### One owner per array

An array has one owner. `let ys = xs;`, a `return`, or an argument to a `sink` parameter **moves** it: `xs` can no longer be used ([E0204](../errors/E0204.md)) until it is given a new value. To keep both, move a copy, `xs.copy()`. The compiler releases each array when its owner's scope ends; you never write `free`. The rules are on the [memory](memory.md) page.

### An element is a value

In TypeScript, `const p = points[i]` names the object the array holds: changing `p.x` changes the array. In Peras an element is a value: `const p = points[i]` reads a copy, and changing it would leave the element as it was. To change an element, write through it, `points[i].x += 1.0`; the compiler refuses a change to such a copy, and says to write to the element ([E0205](../errors/E0205.md#a-copy-of-an-element)). A map's `get` gives a copy too: read, change, set back, `let list = m.get(k).unwrapOr([]); list.push(i); m.set(k, list);`.

```peras build
struct Point {
  x: f64;
  y: f64;
}

export fn shift(n: i32): f64 {
  let points: Array<Point> = [];
  for (let i = 0; i < n; i++) {
    points.push(Point(i.toF64(), 0.0));
  }
  for (let i = 0; i < points.length; i++) {
    points[i].x += 1.0;
  }
  return points[0].x;
}
```

```peras build
fn total(xs: sink Array<i32>): i32 {
  let sum = 0;
  for (const x of xs) {
    sum += x;
  }
  return sum;
}

export fn twice(): i32 {
  let xs = [1, 2, 3];
  const first = total(xs.copy());
  return first + total(xs);
}
```

### In JavaScript

An array crosses the boundary as a copy: a JavaScript array goes in, a new JavaScript array comes out. An `inout` parameter is copied back into the array passed.

```ts
import { evens, scale } from "./numbers.peras";

evens(7); // [0, 2, 4, 6]
const xs = [1, 2, 3];
scale(xs, 2); // xs is now [2, 4, 6]
```

TypeScript sees `number[]`, `bigint[]` for `i64` and `boolean[]` for `bool`; a parameter the function only reads is `readonly number[]`.

## `String`

Text, in UTF-8, written between double quotes with the usual escapes (`\n`, `\t`, `\"`, `\\`, `\u{1F600}`). A string lives on the heap, like an array, and follows the same rules: one owner, moved by assignment, released by the compiler. <span class="status compiled">compiled</span>

```peras build
export fn greeting(name: String): String {
  return "Hello, " + name;
}

export fn is_empty(s: String): bool {
  return s.length == 0;
}

export fn repeat(s: String, n: i32): String {
  let out = "";
  for (let i = 0; i < n; i++) {
    out += s;
  }
  return out;
}
```

| Operation      | Gives                                |
| -------------- | ------------------------------------ |
| `a + b`        | a new string, `a` then `b`           |
| `s += t`       | adds `t` at the end of `s`, in place |
| `a == b`, `!=` | whether the two hold the same text   |
| `s.length`     | the number of **bytes** in UTF-8     |
| `s.copy()`     | a new string with the same text      |

**`length` counts bytes**, as in Rust and in the memory the string occupies: `"é".length` is 2, an emoji 4. JavaScript's `length` counts UTF-16 units instead; methods over characters come with the [standard library](../reference/roadmap.md#phase-3-a-standard-library).

### A text and its bytes

`text.toUtf8()` gives the bytes of a string in UTF-8, an `Array<u8>` of its own, and `bytes.toText()` the string that bytes write, or `None` when they are not UTF-8. A character is tested by its number, as `charCodeAt` does in JavaScript: `48` to `57` for a digit. The bytes are the same in both modes ([decision 0086](../decisions/0086-text-and-its-bytes.md)). <span class="status compiled">compiled</span>

```peras build
export fn digits(text: String): i32 {
  let count = 0;
  for (const b of text.toUtf8()) {
    if (b >= 48 && b <= 57) {
      count += 1;
    }
  }
  return count;
}

export fn upper(text: String): Option<String> {
  let bytes = text.toUtf8();
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] >= 97 && bytes[i] <= 122) {
      bytes[i] -= 32;
    }
  }
  return bytes.toText();
}
```

Take the bytes once, before the loop: each call reads the whole text again. For a part of an address, `encodeURIComponent(text)` is JavaScript's, in both modes ([decision 0087](../decisions/0087-bytes-read-in-managed-modules.md)).

### Template literals

Between backticks, `${…}` writes a value into the text: a string as it is, a number or a boolean as `toString()` writes it, so as JavaScript does. Any expression fits there, another template included; `` \` `` and `\${` write the characters themselves, and a template can span several lines. <span class="status compiled">compiled</span>

```peras build
export fn label(name: String, count: i64, done: bool, ratio: f64): String {
  return `${name}: ${count} items, done ${done}, ${ratio * 100.0} %`;
}
```

The compiler measures every piece first, then writes them into one buffer: one allocation per template, whatever the number of values. A structure, an array or an option is refused ([E0239](../errors/E0239.md)): the program says which of its fields to write, and how. A template with no `${…}` is an ordinary string literal.

A literal is stored once in the module, and copied into a new buffer where it is used. In JavaScript, a string crosses the boundary as a copy, encoded and decoded as UTF-8; TypeScript sees `string`. An exported function cannot take a string `inout`, since a JavaScript string never changes.

Invisible characters that can reorder what you read, the "Trojan Source" attack, are refused in source code ([E0007](../errors/E0007.md)).

## `Option<T>`

A value that may be absent: `Some(value)` or `None`. Peras has no `null`: absence is in the type, and the compiler makes you handle it. <span class="status compiled">compiled</span>

```peras build
export fn half(n: i32): Option<i32> {
  if (n % 2 != 0) {
    return None;
  }
  return Some(n / 2);
}

export fn quarter(n: i32): Option<i32> {
  const h = half(n)?;
  return half(h);
}

export fn half_or(n: i32, fallback: i32): i32 {
  return half(n).unwrapOr(fallback);
}
```

| Method or operator         | Gives                                                       |
| -------------------------- | ----------------------------------------------------------- |
| `o.isSome()`, `o.isNone()` | whether a value is present                                  |
| `o.unwrapOr(fallback)`     | the value, or `fallback`, evaluated only when there is none |
| `o?`                       | the value; when absent, the function returns `None` at once |

`?` is allowed in a function that returns an option. Checked arithmetic returns an option too: `a.checkedAdd(b)` is `None` on overflow, where `a + b` would wrap.

```peras build
export fn total(a: i32, b: i32, c: i32): Option<i32> {
  const ab = a.checkedAdd(b)?;
  return ab.checkedAdd(c);
}
```

An option holds any compiled type, a structure included. It costs no allocation: it is a `bool` followed by the value. JavaScript sees the value, or `undefined`:

```ts
import { half } from "./maths.peras";

half(10); // 5
half(7); // undefined
```

The TypeScript declaration says so: `half(n: number): number | undefined`.

> Strings and arrays have their methods, `split`, `slice`, `map`, `filter`, `reduce`, `sortBy` and more: see [methods](../reference/methods.md); what a developer coming from TypeScript still misses is listed by `node scripts/gaps.mjs`, and the rest is in the [roadmap](../reference/roadmap.md).

Next: [memory](memory.md).

## `Map<K, V>` and `Set<T>`

A map keeps a value for each key, in the order the keys were first set; a set keeps keys alone. They are hashed with SipHash-1-3 under a key the loader draws for each instance of the module, so that keys chosen to collide cost no more than others ([decision 0005](../decisions/0005-maps-and-sets.md)). <span class="status compiled">compiled</span>

```peras build
struct Stock {
  name: String;
  price: f64;
}

export fn index(text: String): Map<String, Array<i32>> {
  let at: Map<String, Array<i32>> = Map.new();
  let i = 0;
  for (const word of text.split(" ")) {
    let list = at.get(word).unwrapOr([]);
    list.push(i);
    at.set(word.copy(), list);
    i += 1;
  }
  return at;
}

export fn cheapest(stocks: Map<String, Stock>): String {
  let best = "";
  let low = Infinity;
  for (const [name, stock] of stocks) {
    if (stock.price < low) {
      low = stock.price;
      best = name.copy();
    }
  }
  return best;
}
```

A map is made with `Map.new()`, its types written on its variable. `m.set(k, v)` takes its key and its value, as `push` does: a string held elsewhere is given as `word.copy()`.

| Method or loop                          | Gives                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `m.set(k, v)`, `s.add(k)`               | nothing; a key set again keeps its place                                                  |
| `m.get(k)`                              | `Some(value)`, a copy of it, or `None`                                                    |
| `m.has(k)`                              | whether the key is there                                                                  |
| `m.delete(k)`                           | whether the key was there, now removed                                                    |
| `m.clear()`                             | nothing; removes every key                                                                |
| `m.copy()`                              | a map of its own, keys and values copied                                                  |
| `m.size`                                | how many keys, an `i32`                                                                   |
| `for (const [k, v] of m)`               | each entry, its key and its value, in order; under one name `e`, they are `e.0` and `e.1` |
| `for (const k of s)`                    | each key of a set, in order                                                               |
| `m.keys()`, `m.values()`, `m.entries()` | an array of them, in order; a loop or a chain that walks them makes none                  |
| `m.forEach((v, k) => { … })`            | the loop over its entries                                                                 |

- **Keys** are integers, booleans or strings; any other key is refused ([E0240](../errors/E0240.md)).
- **Values** are of any type: numbers, strings, arrays, structures, options, enumerations, other maps. The map owns them, and releases them when a key is set again, deleted, cleared, or the map released.
- **Anywhere**: a map can be a field of a structure, an element of an array, the content of an option or the value of another map; it is released and copied with what holds it.
- **In a loop**, the entries are lent: a body that changes the map is refused ([E0207](../errors/E0207.md)), as for an array.
- **`get` copies** a value that holds strings or arrays, so that the map keeps its own. A loop that reads a large value with `get` at each turn copies it each time; `for…of` lends it instead.
- **In JavaScript**, an exported function takes and gives a `Map` or a `Set`, copied in insertion order: see [Peras and JavaScript](javascript.md).
