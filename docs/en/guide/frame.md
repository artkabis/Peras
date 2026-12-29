# Frames that do not allocate

_French translation: [../../fr/guide/frame.md](../../fr/guide/frame.md)._

A function called at every frame, sixty times a second, should not make arrays or strings: in an owned module each one is a block of WebAssembly memory, and a block the memory has no room for makes it grow. When it grows, every view JavaScript holds of it, the canvas's pixels among them, goes stale. Marked `@frame`, a function is proved by the compiler to make nothing ([decision 0081](../decisions/0081-the-frame-rule.md)).

## The rule

A `@frame` function may not make a block of the heap (an array, a string, a map, a copy, the environment of a function value), grow one (`push`, `append`), call a function value, or call a function that does any of these. It may read and write the arrays it is given, compute with numbers and vectors, loop, and call the functions that keep the same rule. The compiler refuses one that breaks it with [E0252](../errors/E0252.md), at its name, and names the function through which it allocates:

```peras error E0252
fn grow(xs: inout Array<f32>): void {
  xs.push(1.0);
}

@frame
export fn step(xs: inout Array<f32>): void {
  grow(&xs);
}
```

What a frame needs is made once, before the frames, and given as an `inout` array:

```peras build
@frame
export fn fade(pixels: inout Array<u8>, k: i32): void {
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = ((pixels[i].toI32() * k) >> 8).toU8();
  }
}
```

A chain of `map` and `filter` that ends in a number makes no block either, where it is one loop ([methods](../reference/methods.md#a-chain-is-one-loop)):

```peras build
@frame
export fn brightest(pixels: Array<i32>, least: i32): i32 {
  return pixels
    .filter((p) => p > least)
    .map((p) => p * 3)
    .reduce((most, p) => most.max(p), 0);
}
```

## From JavaScript

An array given to a `@frame` function is a `PerasArray`, made once by `__perasHeap.array` and passed at every frame with no copy. A plain JavaScript array is refused with a `TypeError` naming the parameter, rather than copied into the module's memory as an ordinary function's would be: that copy is the allocation the rule keeps out.

`@frame` belongs to owned modules (`.peras`): a managed module's memory is the garbage collector's, and the attribute is refused there ([E0243](../errors/E0243.md)). Any other attribute, or `@frame` before what is not a function, is refused ([E0104](../errors/E0104.md)).

## What it gives, measured

Decision 0081: the game's eight kernels, marked `@frame`, are all accepted; its module is the same and its loader 3,594 bytes smaller, the copy paths gone. Over 18,000 frames, three flights of each build, the frames' work is the same as without the rule (1.033, within the 0.088 two flights of the same build differ by), and the kernels never grew the memory: it grew once, by arrays the page itself made in JavaScript.
