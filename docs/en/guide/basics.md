# Values and variables

## Variables

`let` declares a variable you can change, `const` one you cannot. The type comes from the value, or is written after a colon.

```peras build
export fn area(width: f64, height: f64): f64 {
  const scale = 2.0;
  let total: f64 = width * height;
  total = total * scale;
  return total;
}
```

Peras is strict about names, to keep code readable:

- a name is declared once: not twice in one block ([E0202](../errors/E0202.md)), nor in a block within, where it would hide the first ([E0201](../errors/E0201.md));
- every variable is read at least once ([E0203](../errors/E0203.md)); prefix it with `_` to keep it on purpose;
- a `const` is never assigned ([E0205](../errors/E0205.md)).

```peras error E0202
export fn twice(a: i32): i32 {
  let a = a * 2;
  return a;
}
```

## Module constants

A `const` outside any function is a module constant. Its value is known when compiling: literals, other constants, operators, arrays, tuples, structures, options and variants ([E0233](../errors/E0233.md)). It is written into the code wherever it is used, so a constant array or string is a new value at each use. <span class="status compiled">compiled</span>

```peras build
const SIDE: i32 = 4;
const AREA: i32 = SIDE * SIDE;
const LABEL: String = "square";

export fn describe(): i32 {
  return AREA + LABEL.length;
}
```

## Module variables

A `let` outside any function is a module variable: the module's functions share it, and it keeps its value from one call to the next, for as long as the module's instance lives ([decision 0023](../decisions/0023-module-variables.md)). In an owned module, its initial value is a constant, as a module constant's is ([E0233](../errors/E0233.md)): it is set before any call; only the arrays it holds are made when the module loads. <span class="status compiled">compiled</span>

```peras build
const START: i32 = 10;

struct Point {
  x: i32;
  y: f64;
}

let count = START;
let origin = Point(0, 0.5);

export fn next(): i32 {
  count++;
  origin.x += count;
  return origin.x;
}
```

- It holds numbers and booleans, or structures, enumerations and options of them; or an array of numbers or of structures of numbers ([decision 0082](../decisions/0082-arrays-a-module-keeps.md)), made once when the module is instantiated, before any call. The module's functions read it, write it, grow it and lend it `inout`, and a `@frame` function uses it without allocating ([frames](frame.md)), so a managed module passes the owned one numbers only:

```peras build
let slots: Array<f32> = [];

export fn reserve(n: i32): i32 {
  for (let i = 0; i < n; i++) {
    slots.push(0.0);
  }
  return slots.length;
}

@frame
export fn paint(slot: i32, v: f32): f32 {
  if (slot < slots.length) {
    slots[slot] = v;
    return slots[slot];
  }
  return -1.0;
}
```

- An array a module variable holds is never moved out ([E0209](../errors/E0209.md)) nor replaced by another (`pool = [1.0]`, [E0900](../errors/E0900.md)): change its elements, `push` and `pop` them. One holding a string or an array of strings is checked but not compiled yet ([E0900](../errors/E0900.md)), nor is a number passed `inout`; a map or a set cannot be one, `Map.new()` being no constant ([E0233](../errors/E0233.md)).
- A `parallel for` cannot read or write one: each thread has its own copy ([E0241](../errors/E0241.md)).
- Two pages, or two workers, each load their own instance of the module, so each has its own values. A managed module's `let` is a JavaScript `let`.
- A module imported in a module worker, even with a static `import`, gets every message the page posts to the worker while it loads, in order: its loader holds them and gives them to the worker's listeners once they are added ([decision 0058](../decisions/0058-a-module-in-a-worker.md)).

## Numbers

| Type                      | Values                 |
| ------------------------- | ---------------------- |
| `i8`, `i16`, `i32`, `i64` | signed integers        |
| `u8`, `u16`, `u32`, `u64` | unsigned integers      |
| `f32`, `f64`              | floating-point numbers |

Integer arithmetic stops the program on an overflow while you develop, in a debug build, the default, and wraps around in a production build, the same way in every backend, as in Rust ([types](../reference/types.md)); `wrappingAdd`, `wrappingSub` and `wrappingMul` wrap on purpose. Division by zero stops the program (a _trap_), it never returns a made-up value.

Literals take the type their context asks for, `i32` and `f64` when nothing does. They can be written in hexadecimal, binary, with separators and exponents:

```peras build
export fn literals(): i64 {
  const mask: i64 = 0xFF_FF;
  const flags: i64 = 0b1010;
  const million: i64 = 1_000_000;
  return mask + flags + million;
}
```

```peras build
export fn tiny(): f64 {
  return 1.5e-3;
}
```

> Every integer type compiles to WebAssembly, the 8-, 16-bit and unsigned ones too, as do `f32` and `f64` ([decision 0024](../decisions/0024-integer-types.md)).

## Literals take the type they are used as

An integer literal used where a float is expected is that float, as in Swift and Go ([decision 0030](../decisions/0030-numeric-literals.md)): `2 * x`, `if (c < 0)`, `v = 1;`, `return 0;`, an argument. An array literal of numbers takes the type of its elements together, a float if one is.

```peras build
export fn bounce(p: f64, v: f64): f64 {
  let x = p + v;
  if (x < 0) {
    x = -x;
  } else if (x > 1) {
    x = 2 - x;
  }
  const weights = [1, 0.5, 0];
  return x * 100 + weights[1];
}
```

## No implicit conversion

A variable never changes type silently. Mixing two number types is an error: you convert explicitly, so a loss of precision is always visible.

```peras error E0210
export fn mean(total: i32, count: i64): i64 {
  return total / count;
}
```

```peras build
export fn mean(total: i32, count: i64): i64 {
  return total.toI64() / count;
}
```

Converting a float to an integer rounds toward zero and saturates: `(1e20).toI32()` is the largest `i32`, never an undefined value.

`/` on two integers is an integer division, truncated toward zero, as in Rust, Go and Swift: `5 / 2` is `2`, where JavaScript gives `2.5`. When its quotient is used where a float is expected, the error shows the division, even behind a `const`, and converts its operands there, before dividing ([decision 0034](../decisions/0034-integer-division.md)): converting the quotient afterwards would keep it truncated.

```peras error E0210
export fn steps(count: i32): f64 {
  let total = 0.0;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    total += t;
  }
  return total;
}
```

```peras build
export fn steps(count: i32): f64 {
  let total = 0.0;
  for (let i = 0; i < count; i++) {
    const t = i.toF64() / (count - 1).toF64();
    total += t;
  }
  return total;
}
```

`Math` is written as in JavaScript, in both modes: `Math.sqrt(x)`, `Math.max(a, b)`, `Math.round(x)`, `Math.PI`, `Math.E`; each is the method of its first argument, `x.sqrt()`, `a.max(b)` ([decision 0035](../decisions/0035-math-as-javascript-writes-it.md)). `Math.round` takes a half up, as JavaScript does. On an integer, already whole, `floor`, `round` and `ceil` are refused with their removal as the fix; on an integer division, the error shows the division and divides as floats, so that the fraction is what gets rounded: `Math.round(200 / 3)` would round 66, not 66.67.

```peras build
export fn polar(x: f64, y: f64): f64 {
  return Math.atan2(y, x) * 180 / Math.PI + Math.sqrt(x * x + y * y);
}

export fn percent(done: i32, total: i32): f64 {
  return ((done * 100).toF64() / total.toF64()).round();
}
```

## Booleans

`bool` is `true` or `false`, and a condition must be a `bool`: Peras has no truthiness.

```peras error E0217
export fn sign(n: i32): i32 {
  if (n) {
    return 1;
  }
  return 0;
}
```

```peras build
export fn sign(n: i32): i32 {
  if (n != 0) {
    return 1;
  }
  return 0;
}
```

`==` and `!=` compare strictly, like `===` and `!==` in JavaScript; Peras has no `===` ([E0006](../errors/E0006.md)).

## Comments

```peras build
// A line comment.
/* A block comment,
   on several lines. */
export fn one(): i32 {
  return 1; // after code, too
}
```

Next: [functions](functions.md).
