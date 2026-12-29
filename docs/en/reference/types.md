# Types

## Numbers

| Type  | Size    | Range                     | Status                                        |
| ----- | ------- | ------------------------- | --------------------------------------------- |
| `i8`  | 8 bits  | −128 to 127               | <span class="status compiled">compiled</span> |
| `i16` | 16 bits | −32,768 to 32,767         | <span class="status compiled">compiled</span> |
| `i32` | 32 bits | about ±2.1 × 10⁹          | <span class="status compiled">compiled</span> |
| `i64` | 64 bits | about ±9.2 × 10¹⁸         | <span class="status compiled">compiled</span> |
| `u8`  | 8 bits  | 0 to 255                  | <span class="status compiled">compiled</span> |
| `u16` | 16 bits | 0 to 65,535               | <span class="status compiled">compiled</span> |
| `u32` | 32 bits | 0 to about 4.3 × 10⁹      | <span class="status compiled">compiled</span> |
| `u64` | 64 bits | 0 to about 1.8 × 10¹⁹     | <span class="status compiled">compiled</span> |
| `f32` | 32 bits | IEEE 754 single precision | <span class="status compiled">compiled</span> |
| `f64` | 64 bits | IEEE 754 double precision | <span class="status compiled">compiled</span> |

Rules, the same in every backend:

- integer `+`, `-`, `*` stop the program on an overflow in a debug build, the default of `perasc build` and of Vite's dev server, with a `RangeError` that says so, and wrap around in a production build (`--allocator tlsf`), where checking would cost time, as in Rust; `wrappingAdd`, `wrappingSub` and `wrappingMul` wrap on purpose in both, `checkedAdd` and the others return `None` instead. A loop counter `i++` under `i < bound` is not checked: it cannot overflow;
- integer division and remainder by zero stop the program, as does `MIN / -1`;
- float to integer conversions round toward zero and saturate; NaN becomes 0; between integers, `toU8()` and the others keep the low bits, as Rust's `as` does;
- at the boundary with JavaScript, `i64` and `u64` are `BigInt`s and the others numbers; a value JavaScript gives that its type cannot hold is refused by a debug build, its path named ([decision 0093](../decisions/0093-errors-no-longer-silent.md)), and wrapped by a production build, as a typed array of that type stores it (300 given as a `u8` is 44); a `u32` or a `u64` comes back non-negative ([decision 0024](../decisions/0024-integer-types.md)). An `Array<u8>` is stored a byte an element, and a `PerasArray` of `u8`, `i8`, `i16`, `u16`, `u32` or `u64` is viewed as its typed array;
- no conversion of a value is implicit ([E0210](../errors/E0210.md)); a literal takes the type it is used as ([decision 0030](../decisions/0030-numeric-literals.md)).

### Literals

| Form                       | Example                   | Type                                                  |
| -------------------------- | ------------------------- | ----------------------------------------------------- |
| decimal                    | `42`, `1_000_000`         | the context's integer or float type, `i32` by default |
| hexadecimal, octal, binary | `0xFF`, `0o755`, `0b1010` | same                                                  |
| float                      | `3.14`, `1.5e-3`, `2e10`  | the context's float type, `f64` by default            |

A literal that does not fit its type is an error ([E0212](../errors/E0212.md)).

## `bool`

`true` or `false`. Conditions must be `bool` ([E0217](../errors/E0217.md)). <span class="status compiled">compiled</span>

## `void`

The result of a function that returns nothing. <span class="status compiled">compiled</span>

## Structures

`struct Name { field: Type; … }`: a value made of named fields, built with `Name(…)` and copied by assignment. See [structures](../guide/structures.md). <span class="status compiled">compiled</span>

## `Array<T>`

A growable list of values of type `T`, any type, written `[a, b]`. See [collections](../guide/collections.md#arrayt). <span class="status compiled">compiled</span>

## `String`

UTF-8 text, written `"…"`; its `length` counts bytes. See [collections](../guide/collections.md#string). <span class="status compiled">compiled</span>

## `Option<T>`

`Some(value)` or `None`: a value that may be absent. Peras has no `null` and no `undefined`; JavaScript sees an empty option as `undefined`. <span class="status compiled">compiled</span>

## Tuples

`(i32, String)`: a few values of fixed types, without field names, written `(1, "a")` and read with `.0`, `.1`. A tuple is a structure: kept as its fields, it costs nothing. JavaScript sees an array, `[number, string]`. <span class="status compiled">compiled</span>

```peras build
fn minmax(xs: Array<i32>): (i32, i32) {
  let lo = xs[0];
  let hi = xs[0];
  for (const x of xs) {
    if (x < lo) {
      lo = x;
    }
    if (x > hi) {
      hi = x;
    }
  }
  return (lo, hi);
}

export fn spread(xs: Array<i32>): i32 {
  const range = minmax(xs);
  return range.1 - range.0;
}
```

## Type aliases

`type Meters = f64;` gives a type another name, interchangeable with it; `type Grid<T> = Array<Array<T>>;` takes type parameters. An alias cannot contain itself ([E0232](../errors/E0232.md)). <span class="status compiled">compiled</span>

```peras build
type Meters = f64;
type Grid<T> = Array<Array<T>>;

export fn cells(g: Grid<i32>, width: Meters): f64 {
  return g.length.toF64() * width;
}
```

Two aliases of `f64` mix freely, since they are the same type. A value that must not mix with its representation, such as a `UserId` that is not an `OrderId`, is a structure, `struct UserId { value: i64; }`: kept as its field, it costs nothing at run time.

## Types with a page of their own

- Enumerations, and `Result<T, E>`, `Ok(value)` or `Err(error)`: [enumerations and match](../guide/enums.md).
- `Map<K, V>` and `Set<T>`: [collections](../guide/collections.md#mapk-v-and-sett).
- Function types, `(i32) => i32`: [functions as values](../guide/functions.md#functions-as-values).
- `Rc<T>`, a value shared by several holders: [sharing a value](../guide/memory.md#sharing-a-value).
- Type parameters, on functions, structures and enumerations: [generics](../guide/generics.md); methods and interfaces: [methods and interfaces](../guide/methods.md).
- `f32x4`, `i32x4` and `f64x2`: [vectors written by hand](../guide/vectors.md).
- `Duration` and `Instant`: [time](../guide/managed.md#time).

## Not in the language

TypeScript's unions, `A | B`, are written as an [enumeration](../guide/enums.md), whose cases `match` checks; `null` and `undefined` as an `Option<T>`; `any`, `unknown` and `object` have no equivalent, a value that comes from outside being read with [`T.fromJson(text)`](../guide/managed.md#json). [Coming from TypeScript](../guide/typescript.md) gives what each form becomes.
