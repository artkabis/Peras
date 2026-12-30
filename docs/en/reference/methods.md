# Built-in methods

Every method the language provides, by type. This page is checked against the compiler: a method missing here, or listed here but unknown to the compiler, fails the tests.

## Numbers

### Conversions

| Method                                    | On           | Gives                           | Status                                        |
| ----------------------------------------- | ------------ | ------------------------------- | --------------------------------------------- |
| `toI32()`, `toI64()`                      | every number | the value as that integer type  | <span class="status compiled">compiled</span> |
| `toF32()`, `toF64()`                      | every number | the value as that float type    | <span class="status compiled">compiled</span> |
| `toI8()`, `toI16()`                       | every number | the value as that integer type  | <span class="status checked">checked</span>   |
| `toU8()`, `toU16()`, `toU32()`, `toU64()` | every number | the value as that unsigned type | <span class="status checked">checked</span>   |

From a float, conversions round toward zero and saturate; between integers, they keep the low bits.

### Arithmetic

| Method                                               | On           | Gives                                                                                           | Status                                        |
| ---------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `abs()`                                              | every number | the absolute value; wraps for the smallest integer                                              | <span class="status compiled">compiled</span> |
| `wrappingAdd(b)`, `wrappingSub(b)`, `wrappingMul(b)` | integers     | the result wrapped around, as `+`, `-`, `*`                                                     | <span class="status compiled">compiled</span> |
| `checkedAdd(b)`, `checkedSub(b)`, `checkedMul(b)`    | integers     | `Some(result)`, or `None` on overflow                                                           | <span class="status compiled">compiled</span> |
| `min(b)`, `max(b)`                                   | every number | the smaller, the larger; `NaN` when either is, and `-0` below `0`, as `Math.min` and `Math.max` | <span class="status compiled">compiled</span> |
| `clamp(lo, hi)`                                      | every number | the value, raised to `lo`, lowered to `hi`; `NaN` stays `NaN`                                   | <span class="status compiled">compiled</span> |

```peras build
export fn wrapped(a: i32): i32 {
  return a.wrappingMul(3).abs();
}
```

### As text

| Method       | On                    | Gives                                                                                                      | Status                                        |
| ------------ | --------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `toString()` | numbers, and booleans | the decimal digits, after `-` when negative; for a float, its shortest form; `true` or `false`, a `String` | <span class="status compiled">compiled</span> |

The text is what JavaScript's `String()` writes for the same value. A float gets the fewest digits that read back as the same number: `0.1`, `0.30000000000000004`, plain from `0.000001` up to `1e21`, with an exponent outside (`1e-7`, `1e+21`), and `NaN`, `Infinity`, `-Infinity`; both zeros give `0`. JavaScript has no `f32`: an `f32` gets the fewest digits that read back as that `f32`, rounded as `toPrecision` rounds, so `0.1` and not the `0.10000000149011612` of the `f64` it widens to. The runtime asks the host, the loader, which calls `String()` itself: the text is JavaScript's by construction, as the functions of `Math` are.

```peras build
export fn label(count: i64, done: bool): String {
  return count.toString() + " items, done: " + done.toString();
}
```

| Method       | On                                                  | Gives                                                  | Status                                        |
| ------------ | --------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------- |
| `toFixed(d)` | floats, and integers of 32 bits or fewer (`number`) | the value with `d` decimals, from 0 to 100, a `String` | <span class="status compiled">compiled</span> |

`x.toFixed(2)` writes what JavaScript's `toFixed` writes, in both modes: the exact value of the float rounded to `d` decimals, a tie away from zero, so `(2.5).toFixed(0)` is `"3"`, `(1.005).toFixed(2)` is `"1.00"` since `1.005` is a little below it, and `(-0.0001).toFixed(2)` is `"-0.00"`; from `1e21` up, the same text as `toString()`. Outside 0 to 100 decimals, it throws a `RangeError`, as JavaScript's does. A managed module calls JavaScript's own, with nothing added to the page; an owned one asks the host, as for `toString()`, with room for 100 decimals at most. An `i64` is a `bigint` in JavaScript, which has no `toFixed`: convert it with `toF64()` first. Other formats, a thousands separator or a currency, go through an `extern` block to `Intl.NumberFormat`.

```peras build
export fn price(amount: f64, count: i32): String {
  return `${count} × ${amount.toFixed(2)} € = ${(amount * count.toF64()).toFixed(2)} €`;
}
```

### Floats

| Method                                                        | Gives                                                                                                                                                  | Status                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `sqrt()`                                                      | the square root; NaN below zero                                                                                                                        | <span class="status compiled">compiled</span> |
| `floor()`, `ceil()`                                           | rounded down, up                                                                                                                                       | <span class="status compiled">compiled</span> |
| `trunc()`                                                     | without what follows its point, rounded toward zero                                                                                                    | <span class="status compiled">compiled</span> |
| `sign()`                                                      | `1`, `-1`, or the value itself when it is a zero or NaN; of an integer, `n.clamp(-1, 1)`                                                               | <span class="status compiled">compiled</span> |
| `round()`                                                     | rounded to the nearest, halves up, as `Math.round`                                                                                                     | <span class="status compiled">compiled</span> |
| `roundEven()`                                                 | rounded to the nearest, halves to the even, as a `Uint8ClampedArray` stores a number; one instruction in an owned module (decision 0047, prototype f3) | <span class="status compiled">compiled</span> |
| `sin()`, `cos()`, `tan()`                                     | trigonometry, in radians                                                                                                                               | <span class="status compiled">compiled</span> |
| `asin()`, `acos()`, `atan()`                                  | the angle whose sine, cosine or tangent it is, in radians                                                                                              | <span class="status compiled">compiled</span> |
| `sinh()`, `cosh()`, `tanh()`, `asinh()`, `acosh()`, `atanh()` | hyperbolic functions, and the value whose function it is                                                                                               | <span class="status compiled">compiled</span> |
| `exp()`, `log()`                                              | `e` to the power of the value, the natural logarithm                                                                                                   | <span class="status compiled">compiled</span> |
| `log2()`, `log10()`, `cbrt()`                                 | the logarithm of base 2 and of base 10, the cube root                                                                                                  | <span class="status compiled">compiled</span> |
| `expm1()`, `log1p()`                                          | `exp(x) - 1` and `log(1 + x)`, exact near zero                                                                                                         | <span class="status compiled">compiled</span> |
| `pow(b)`                                                      | the value to the power `b`                                                                                                                             | <span class="status compiled">compiled</span> |
| `atan2(x)`                                                    | on `y`, the angle of the point `(x, y)`, in radians                                                                                                    | <span class="status compiled">compiled</span> |
| `hypot(b)`                                                    | `sqrt(a * a + b * b)`, the same in both modes; JavaScript's `Math.hypot` can differ in its last digit                                                  | <span class="status compiled">compiled</span> |
| `isNaN()`, `isFinite()`                                       | whether it is NaN; whether it is neither NaN nor infinite; also written `Number.isNaN(x)` and `Number.isFinite(x)`                                     | <span class="status compiled">compiled</span> |

Constants need no declaration, and may be the value of a module `const` ([decision 0085](../decisions/0085-constants-and-seeded-random.md)): `Infinity` and `NaN`, an `f32` where one is asked for; `Math.PI`, `E`, `LN2`, `LN10`, `LOG2E`, `LOG10E`, `SQRT2`, `SQRT1_2`; `Number.EPSILON`, `MAX_VALUE`, `MIN_VALUE`, `MAX_SAFE_INTEGER`, `MIN_SAFE_INTEGER`. The limits of an integer type have no name: `-2147483648` is the smallest `i32`. Random numbers with a seed are a package, [`random-peras`](../../../packages/random-peras/README.md). Dates of the calendar and time zones are another, [`dates-peras`](../../../packages/dates-peras/README.md).

```peras build
const TAU: f64 = 2.0 * Math.PI;

export fn smallest(xs: Array<f64>): f64 {
  let low = Infinity;
  for (const x of xs) {
    low = Math.min(low, x);
  }
  return low;
}

export fn wave(t: f64): f64 {
  return Math.sin(TAU * t);
}
```

WebAssembly has no instruction for `round`, `exp`, `log`, the trigonometry, `pow` and `atan2`: a module that uses them imports them from JavaScript's `Math`, so they give exactly what JavaScript gives. An `f32` is computed as an `f64`, then rounded back.

## `Array<T>`

| Member                            | Gives                                                                                                                                                                                                           | Status                                        |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `length`                          | the number of elements, an `i32`                                                                                                                                                                                | <span class="status compiled">compiled</span> |
| `push(x)`                         | adds `x` at the end                                                                                                                                                                                             | <span class="status compiled">compiled</span> |
| `pop()`                           | removes and gives the last element, `None` when empty                                                                                                                                                           | <span class="status compiled">compiled</span> |
| `shift()`                         | removes the first element: `Option<T>`, `None` when empty; the others move seldom, so a long queue costs no more than a short one; in a managed module, where the array is only pushed to, shifted and measured | <span class="status compiled">compiled</span> |
| `unshift(x)`                      | adds `x` at the front; the others move seldom, one place each time in a managed module                                                                                                                          | <span class="status compiled">compiled</span> |
| `copy()`                          | a new array with the same elements                                                                                                                                                                              | <span class="status compiled">compiled</span> |
| `toText()`                        | of an `Array<u8>`: the string its bytes write, `None` when they are not UTF-8                                                                                                                                   | <span class="status compiled">compiled</span> |
| `keys()`, `values()`, `entries()` | the places, the elements, each place with its element: an array, which a loop or a chain that walks it does not make                                                                                            | <span class="status compiled">compiled</span> |

### Order, parts and search

| Method              | Gives                                                                                                                                                                             | Status                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `slice(start, end)` | a new array of the elements from `start` to `end`; negative counts from the end, beyond is clamped                                                                                | <span class="status compiled">compiled</span> |
| `part(i, k)`        | in a turn of `parallel for` counted by `i`, the elements `i * k` to `(i + 1) * k`, a view the turn reads and writes ([decision 0031](../decisions/0031-useful-parallel-loops.md)) | <span class="status compiled">compiled</span> |
| `concat(other)`     | a new array of its elements, then those of `other`                                                                                                                                | <span class="status compiled">compiled</span> |
| `reverse()`         | reverses the elements, in place: the array is a `let`                                                                                                                             | <span class="status compiled">compiled</span> |
| `sort()`            | sorts numbers in increasing order, in place, as typed arrays do in JavaScript: -0 before +0, NaN last                                                                             | <span class="status compiled">compiled</span> |
| `includes(x)`       | whether an element equals `x`; numbers, `NaN` among them, booleans and strings                                                                                                    | <span class="status compiled">compiled</span> |
| `indexOf(x)`        | the index of the first element equal to `x`, or `-1`                                                                                                                              | <span class="status compiled">compiled</span> |

```peras build
export fn median(samples: Array<f64>): f64 {
  let sorted = samples.copy();
  sorted.sort();
  return sorted[sorted.length / 2];
}
```

`sort()` orders numbers by their bits, a radix sort: its time grows with the length, not with length × log(length), and a million `f64` take about 30 ms in a browser. It uses a scratch copy of the array, given back before it returns.

### With an arrow function

Each of these methods takes an arrow function, written in place, `(x) => …`, and compiles it as the body of a loop: no function value and no call at run time. Its parameters lend the elements, as `for…of` does: they are read, never moved. <span class="status compiled">compiled</span>

| Method                | Gives                                                                                                                                                                               | Status                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `map(f)`              | a new array of `f(x)` for each element; the arrow of `map`, `filter`, `find`, `findIndex`, `some` and `every` may take the index too, `(x, i) => …`                                 | <span class="status compiled">compiled</span> |
| `filter(f)`           | a new array of copies of the elements for which `f(x)` is `true`; on a temporary array, as `text.split(" ")`, the same array, kept in place without copies                          | <span class="status compiled">compiled</span> |
| `reduce(f, start)`    | `f(acc, x)` folded over the elements, from `start`, of any type: numbers, strings, arrays, structures                                                                               | <span class="status compiled">compiled</span> |
| `find(f)`             | a copy of the first element for which `f(x)` is `true`, or `None`                                                                                                                   | <span class="status compiled">compiled</span> |
| `findIndex(f)`        | the index of the first element for which `f(x)` is `true`, or `-1`                                                                                                                  | <span class="status compiled">compiled</span> |
| `some(f)`, `every(f)` | whether `f(x)` is `true` for one element, for all; stops as soon as known                                                                                                           | <span class="status compiled">compiled</span> |
| `forEach(f)`          | nothing: as a statement, the loop over the elements, `(x) => { … }` or `(x, i) => { … }`, whose body may change the variables around it ([guide](../guide/control-flow.md#foreach)) | <span class="status compiled">compiled</span> |

```peras build
export fn summary(xs: Array<i32>, words: Array<String>): i32 {
  const evens = xs.filter((x) => x % 2 == 0);
  const total = evens.map((x) => x * 10).reduce((acc, x) => acc + x, 0);
  const long = words.find((w) => w.length > 3).unwrapOr("");
  const line = words.reduce((acc, w) => acc + w + ",", "");
  let n = total + long.length + line.length + xs.findIndex((x) => x > 100);
  if (xs.some((x) => x < 0)) {
    n += 1;
  }
  return n;
}
```

### A chain is one loop

`xs.filter(f).map(g).reduce(h, 0)` makes no array between its steps: the compiler writes the one loop a person would, in both modes ([decision 0094](../decisions/0094-chains-walks-and-pairs.md)). It does so when nobody can tell the two apart:

- **each step is quiet**: it changes nothing outside itself, always ends, and cannot stop the program, as an index or an integer divided by a variable can; it may call a function of the program whose body is quiet too;
- **what runs between two elements**, the last function or the body of the loop, changes nothing the chain reads, waits for nothing, and calls nothing the compiler cannot read, a function value or JavaScript.

Otherwise each step makes its array before the next one starts, as in JavaScript. What the program gives is the same either way. A chain that ends in a number then makes no block of memory, and a function marked `@frame` may hold one ([guide](../guide/frame.md)):

```peras build
@frame
export fn energy(speeds: Array<f64>, least: f64): f64 {
  return speeds
    .filter((v) => v > least)
    .map((v) => v * v * 0.5)
    .reduce((sum, e) => sum + e, 0);
}
```

### Sorting by a key

| Method                | Gives                                                                            | Status                                        |
| --------------------- | -------------------------------------------------------------------------------- | --------------------------------------------- |
| `sortBy(f)`           | sorts the elements by the key `f(x)`, increasing, in place: the array is a `let` | <span class="status compiled">compiled</span> |
| `sortByDescending(f)` | the same, decreasing                                                             | <span class="status compiled">compiled</span> |

```peras build
struct Order {
  id: i32,
  customer: String,
  amount: f64,
}

export fn largest(orders: Array<Order>, count: i32): Array<Order> {
  let sorted = orders.copy();
  sorted.sortByDescending((o) => o.amount);
  return sorted.slice(0, count);
}
```

- **The key** is an integer of any type, an `f32`, an `f64` (`number`) or a `String`, computed once per element ([E0249](../errors/E0249.md)). Numbers are in the order of `sort()`: -0 before +0, NaN last. Strings are in the order of their Unicode code points, the same in both modes; JavaScript's `<` compares UTF-16 units, which differ only between characters above U+FFFF and those from U+E000 to U+FFFF.
- **Stable**: elements with equal keys keep their order, decreasing too. `sortByDescending` reverses the order of the keys, so NaN comes first.
- **Fast**: numbers are sorted by their bits, a radix sort that carries the elements' indices, in time proportional to the length; strings by comparison. Measured against TypeScript's `sort((a, b) => a.amount - b.amount)` ([results](../../../bench/sort/RESULTS.md)): by a number, 3 to 7 times as fast from 10,000 elements, in both modes; by a string, as fast in a managed module, 1.1 to 1.4 times in an owned one.

Coming from TypeScript, each line of the first block is written as the same line of the second:

```ts
xs.sort((a, b) => a.amount - b.amount);
xs.sort((a, b) => b.amount - a.amount);
xs.sort((a, b) => a.customer.localeCompare(b.customer));
const ys = xs.toSorted((a, b) => a.amount - b.amount);
xs.sort((a, b) => a.customer.localeCompare(b.customer) || a.amount - b.amount);
```

```peras build
struct Order {
  id: i32,
  customer: String,
  amount: f64,
}

export fn orders(xs: Array<Order>): Array<Order> {
  let sorted = xs.copy();
  sorted.sortBy((x) => x.amount);
  sorted.sortByDescending((x) => x.amount);
  // By code points, not by the rules of a language.
  sorted.sortBy((x) => x.customer);
  let ys = sorted.copy();
  ys.sortBy((x) => x.amount);
  // By customer, then by amount: the last key first, since each sort keeps
  // the order of the one before for equal keys.
  ys.sortBy((x) => x.amount);
  ys.sortBy((x) => x.customer);
  return ys;
}
```

A comparison function, `sort((a, b) => …)`, is not offered: a key says the same in most programs, cannot be inconsistent, and lets the sort compare numbers by their bits instead of calling a function at each comparison. Sorting by the rules of a language, as `localeCompare` does, goes through an `extern` block to `Intl.Collator`.

## `String`

| Member                                             | Gives                                                                                                                                      | Status                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `length`                                           | the length                                                                                                                                 | <span class="status compiled">compiled</span> |
| `copy()`                                           | a new string with the same text                                                                                                            | <span class="status compiled">compiled</span> |
| `toUtf8()`                                         | its UTF-8 bytes, an `Array<u8>` of its own, the same in both modes                                                                         | <span class="status compiled">compiled</span> |
| `encodeURIComponent()`, or `encodeURIComponent(s)` | JavaScript's: every byte but the letters, the digits and `-_.!~*'()` as `%` and two digits; half a surrogate pair is `%EF%BF%BD`, no error | <span class="status compiled">compiled</span> |

Indices and lengths count bytes of UTF-8, as `length` does. An index inside a character moves back to its start, so a slice is always valid text. Every method that gives a string gives a new one; the string it is called on does not change.

| Method                                        | Gives                                                                                                                                                                                                | Status                                        |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `indexOf(s)`                                  | the byte index of the first `s`, or `-1`                                                                                                                                                             | <span class="status compiled">compiled</span> |
| `includes(s)`, `startsWith(s)`, `endsWith(s)` | whether `s` is in it, at its start, at its end                                                                                                                                                       | <span class="status compiled">compiled</span> |
| `slice(start, end)`                           | the bytes from `start` to `end`; negative counts from the end, beyond the ends is clamped                                                                                                            | <span class="status compiled">compiled</span> |
| `trim()`                                      | without the spaces, tabs and line breaks at both ends                                                                                                                                                | <span class="status compiled">compiled</span> |
| `toUpperCase()`, `toLowerCase()`              | ASCII letters in upper or lower case; other characters unchanged                                                                                                                                     | <span class="status compiled">compiled</span> |
| `repeat(n)`                                   | the text `n` times                                                                                                                                                                                   | <span class="status compiled">compiled</span> |
| `padStart(width, fill)`                       | `fill` repeated before the text up to `width` (bytes in an owned module, a cut inside a character moved back to its start; UTF-16 units in a managed one, as JavaScript); `fill` is required (E0214) | <span class="status compiled">compiled</span> |
| `replace(from, to)`, `replaceAll(from, to)`   | the first `from`, or every one, replaced by `to`, both taken as they are written: no regular expression, no `$&`; an empty `from` is before each character, and at the end                           | <span class="status compiled">compiled</span> |
| `split(separator)`                            | the parts between each separator, an `Array<String>`; with `""`, the characters; read at once, as `text.split(" ").filter(…)`, the parts are views of the text, not copies                           | <span class="status compiled">compiled</span> |
| `parseI32()`, `parseI64()`                    | `Some(n)` when the text is an integer in range, else `None`; see below                                                                                                                               | <span class="status compiled">compiled</span> |
| `parseF64()`                                  | `Some(x)` when the text is a decimal number, else `None`; see below                                                                                                                                  | <span class="status compiled">compiled</span> |

```peras build
export fn tidy(line: String): String {
  const fields = line.split(",").map((f) => f.trim().toLowerCase());
  const named = fields.filter((f) => !f.startsWith("#"));
  return named.join(" ").replaceAll("  ", " ");
}
```

`parseI32()` and `parseI64()` are strict: the text is a `+` or `-` or neither, then ASCII digits, and nothing else. No spaces, no `_`, no `0x`, no exponent; a value outside the type's range is `None`, never wrapped. Trim first if the text may carry spaces.

```peras build
export fn port(text: String): i32 {
  const n = text.trim().parseI32().unwrapOr(-1);
  return n.clamp(-1, 65535);
}
```

`parseF64()` follows the same rule: a sign or none, digits with at most one point and at least one digit, then optionally `e` or `E`, a sign or none, and digits. No spaces, no `_`, no `Infinity`, no `NaN`. The number is the nearest `f64`, the same as JavaScript's `Number` gives, bit for bit; a value too large is an infinity, too small a zero.

```peras build
export fn cents(price: String): i64 {
  const euros = price.trim().parseF64().unwrapOr(0.0);
  return (euros * 100.0).round().toI64();
}
```

On an `Array<String>`, `join(separator)` gives its strings with `separator` between each two. <span class="status compiled">compiled</span>

## `Map<K, V>` and `Set<T>`

| Member                                        | Gives                                                                                     | Status                                        |
| --------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------- |
| `Map.new()`, `Set.new()`                      | an empty map or set                                                                       | <span class="status compiled">compiled</span> |
| `set(k, v)`, `add(k)`                         | nothing; the key is taken                                                                 | <span class="status compiled">compiled</span> |
| `get(k)`                                      | `Option<V>`, a copy                                                                       | <span class="status compiled">compiled</span> |
| `has(k)`, `delete(k)`                         | `bool`                                                                                    | <span class="status compiled">compiled</span> |
| `clear()`                                     | nothing                                                                                   | <span class="status compiled">compiled</span> |
| `copy()`                                      | a map of its own                                                                          | <span class="status compiled">compiled</span> |
| `size`                                        | `i32`                                                                                     | <span class="status compiled">compiled</span> |
| `keys()`, `values()`, and a map's `entries()` | an array of them, in insertion order, which a loop or a chain that walks it does not make | <span class="status compiled">compiled</span> |
| `forEach(f)`                                  | nothing: the loop over the entries, `(value, key) => { … }`                               | <span class="status compiled">compiled</span> |

Keys are integers, booleans or strings ([E0240](../errors/E0240.md)); values of any type. `for (const [k, v] of m)` gives a map's entries in insertion order. See [the guide](../guide/collections.md#mapk-v-and-sett).

## `Option<T>`

| Method                 | Gives                      | Status                                        |
| ---------------------- | -------------------------- | --------------------------------------------- |
| `isSome()`, `isNone()` | whether a value is present | <span class="status compiled">compiled</span> |
| `unwrapOr(fallback)`   | the value, or `fallback`   | <span class="status compiled">compiled</span> |

The fallback of `unwrapOr` is evaluated only when there is no value, in both modes, as `??` does ([decision 0028](../decisions/0028-options-and-moves.md)). After `if (x.isNone())` with a block that leaves, a `const` or a parameter `x` is its value: see [the guide](../guide/enums.md#options).

## `Result<T, E>`

| Method               | Gives                         | Status                                        |
| -------------------- | ----------------------------- | --------------------------------------------- |
| `isOk()`, `isErr()`  | which variant it is           | <span class="status compiled">compiled</span> |
| `unwrapOr(fallback)` | the `Ok` value, or `fallback` | <span class="status compiled">compiled</span> |

## Structures

| Method   | Gives                                                                                | Status                                        |
| -------- | ------------------------------------------------------------------------------------ | --------------------------------------------- |
| `copy()` | a structure of its own: its strings, arrays, maps and sets made again, in both modes | <span class="status compiled">compiled</span> |

A structure that holds a resource of the browser, a value of JavaScript or a function has no `copy()`: a resource has one owner.

```peras build
struct Item {
  name: String;
  tags: Array<String>;
}

export fn renamed(items: Map<String, Item>): Array<Item> {
  let out: Array<Item> = [];
  for (const e of items) {
    let item = e.1.copy();
    item.name += "!";
    out.push(item);
  }
  return out;
}
```

An unknown member is refused with the list of the ones that exist ([E0215](../errors/E0215.md)). What JavaScript's methods become, and the few Peras does not have yet, are in [coming from TypeScript](../guide/typescript.md).
