# Enumerations, match and results

An enumeration is a value that is one of several variants, each with its own data. `match` takes it apart, and the compiler checks that every variant is handled: forgetting one is an error, not a bug found in production. <span class="status compiled">compiled</span>

## Declaring an enumeration

```peras build
export enum Shape {
  Circle(f64),
  Rect(f64, f64),
  Empty,
}

export fn unit(): Shape {
  return Shape.Rect(1.0, 1.0);
}

export fn nothing(): Shape {
  return Shape.Empty;
}
```

A value is written `Name.Variant(data)`, or `Name.Variant` for a variant without data. The data can be of any type: numbers, strings, arrays, structures, options, other enumerations.

## `match`

```peras build
enum Shape {
  Circle(f64),
  Rect(f64, f64),
  Empty,
}

export fn area(s: Shape): f64 {
  return match (s) {
    Circle(r) => 3.14159 * r * r,
    Rect(w, h) => w * h,
    Empty => 0.0,
  };
}
```

Each arm is a pattern, `=>`, then a value or a block. The arms are tried in order, and the first that matches runs.

| Pattern                        | Matches                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `_`                            | anything                                                                      |
| a name, `x`                    | anything, called `x` in the arm; a variant without data, if one has that name |
| `0`, `-1`, `true`              | that number, that boolean                                                     |
| `Circle(r)`, `Shape.Circle(r)` | that variant; `r` names its data                                              |
| `Some(0)`, `Rect(w, _)`        | patterns nest: the variant, when its data matches too                         |

`match` works on enumerations, options, booleans and integers; on any other value, only `_` and names apply.

## Every case, checked

A `match` must cover every value it can receive: each variant of an enumeration or an option, `true` and `false`, and for numbers or strings a final `_` ([E0222](../errors/E0222.md)). Add a variant to `Shape`, and every `match` that forgets it is reported.

```peras error E0222
enum Shape {
  Circle(f64),
  Rect(f64, f64),
  Empty,
}

export fn sides(s: Shape): i32 {
  return match (s) {
    Circle(_) => 0,
    Rect(_, _) => 4,
  };
}
```

An arm that no value can reach, after `_` or after a variant already covered, is an error too ([E0224](../errors/E0224.md)); so is a variant the enumeration does not have ([E0223](../errors/E0223.md)).

## Arms with statements

```peras build
export fn sign(n: i32): i32 {
  match (n) {
    0 => {
      return 0;
    }
    _ => {}
  }
  if (n < 0) {
    return -1;
  }
  return 1;
}
```

A `match` whose arms are blocks is a statement: its `;` is optional, and `return`, `break` and `continue` work inside its arms. When every arm returns, the function needs nothing after it.

## Options

An option is an enumeration with two variants, `None` and `Some(value)`:

```peras build
export fn describe(o: Option<i32>): i32 {
  return match (o) {
    Some(0) => 100,
    Some(x) => x,
    None => -1,
  };
}
```

`unwrapOr(fallback)` gives the value, or the fallback when there is none. The fallback is evaluated only when it is needed, in both modes, as JavaScript's `??` does: `cache.get(id).unwrapOr(load(id))` calls `load` only on a miss ([decision 0028](../decisions/0028-options-and-moves.md)).

A test that leaves narrows an option to its value, as in TypeScript. After `if (x.isNone()) { … }` whose block never ends normally, by `return`, `break` or `continue`, a `const` or a parameter not `inout` `x` is its value for the rest of the block:

```peras build
struct Row {
  name: String;
  qty: i32;
}

fn parse(line: String): Option<Row> {
  const parts = line.split(",");
  if (parts.length != 2) {
    return None;
  }
  const qty = parts[1].parseI32();
  if (qty.isNone()) {
    return None;
  }
  return Some(Row(parts[0].copy(), qty));
}

export fn total(text: String): i32 {
  let sum = 0;
  for (const line of text.split("\n")) {
    const row = parse(line);
    if (row.isNone()) {
      continue;
    }
    sum += row.qty;
  }
  return sum;
}
```

In the block of `if (x.isSome()) { … }`, `x` is its value too. A field of a `const` or of a parameter is narrowed as a variable is, by either test: `if (child.parent.isSome()) { … child.parent.name … }`.

The tests combine as in TypeScript ([decision 0045](../decisions/0045-narrowing.md)): `x` is its value in the right operand of `&&` after `x.isSome()`, of `||` after `x.isNone()`, in the `else` of `if (x.isNone())`, through `!`, after an `if` that leaves wherever its condition, false, proves it, and in the body of a `while`:

```peras build
export fn add(a: Option<i32>, b: Option<i32>): i32 {
  if (a.isNone() || b.isNone()) {
    return -1;
  }
  return a + b;
}

export fn pick(a: Option<i32>, limit: i32): i32 {
  if (a.isSome() && a < limit) {
    return a;
  }
  if (!a.isSome()) {
    return 0;
  }
  return limit;
}
```

A condition that does not prove it narrows nothing: in the block of `if (x.isSome() || ready)`, `x` stays an option, since `ready` alone makes the condition true.

The methods of `Option`, `isSome()`, `isNone()` and `unwrapOr`, still read the option whole, so a program written with them keeps building; so does a narrowed name where its option is expected, `return node;` in a function that returns `Option<Node>`. A `let` is not narrowed: it could be given `None` later. Copy it into a `const` first, `const found = best;`, then test it.

## Results: errors as values

`Result<T, E>` is the enumeration of what can fail: `Ok(value)` or `Err(error)`. A function that can fail says so in its type, and its caller cannot forget the error: it must `match` it, or pass it on with `?`; a result that nothing reads, `save(row);`, is refused ([E0253](../errors/E0253.md)).

```peras build
export enum ParseError {
  Empty,
  NotADigit(i32),
}

fn digit(code: i32): Result<i32, ParseError> {
  if (code < 48 || code > 57) {
    return Err(ParseError.NotADigit(code));
  }
  return Ok(code - 48);
}

export fn parse(codes: Array<i32>): Result<i32, ParseError> {
  if (codes.length == 0) {
    return Err(ParseError.Empty);
  }
  let n = 0;
  for (const code of codes) {
    n = n * 10 + digit(code)?;
  }
  return Ok(n);
}

export fn port(codes: Array<i32>): i32 {
  return match (parse(codes)) {
    Ok(n) => n,
    Err(Empty) => -1,
    Err(NotADigit(_)) => -2,
  };
}
```

`digit(code)?` gives the number inside an `Ok`, or returns the `Err` from `parse` at once. `?` needs a function that returns a `Result` with the same type of error, or an `Option` for `?` on an option ([E0225](../errors/E0225.md)).

| Method                  | Gives                         |
| ----------------------- | ----------------------------- |
| `r.isOk()`, `r.isErr()` | which variant it is           |
| `r.unwrapOr(fallback)`  | the `Ok` value, or `fallback` |

In JavaScript, a result is `{ kind: "Ok", values: [value] }` or `{ kind: "Err", values: [error] }`.

## Memory

A variant can hold strings and arrays. The value matched is only lent to the arms: a name in a pattern reads its data, and cannot move it ([E0209](../errors/E0209.md)); write `.copy()` to keep it. An enumeration, an option and a result have `copy()` too, and `==` compares two of them by their variant and what it holds. Inside, an enumeration holds the data of every variant, the unused ones empty, so that it always owns the same buffers: the compiler releases them like any other.

## In JavaScript

An enumeration crosses the boundary as an object, `{ kind: "Circle", values: [1.5] }`, declared to TypeScript as a union: `TypeScript` then checks the `kind` of each case too.

```ts
import { area } from "./shapes.peras";

area({ kind: "Rect", values: [2, 3] }); // 6
```

Next: [arrays, strings and options](collections.md).
