# Vectors

_French translation: [../../fr/guide/vectors.md](../../fr/guide/vectors.md)._

Peras vectorizes many loops itself: a loop whose turns are independent runs four `f32` or `i32`, or two `f64`, per instruction, with nothing written ([the compiler's SIMD](../reference/status.md)). Some loops it cannot: a reduction of floats, whose additions it may not reorder, and a loop that reads its neighbours. For those, an owned module writes the lanes itself ([decision 0078](../decisions/0078-vectors-written-by-hand.md)).

## The types

- `f32x4`, four `f32`; `i32x4`, four `i32`; `f64x2`, two `f64`. A value of 128 bits, held in a register: no heap, nothing to release.
- Made by their lanes, `f32x4(1.0, 2.0, 3.0, 4.0)`, or one value in every lane, `f32x4.splat(0.0)`.
- Read from an array and written back: `xs.vec4(i)` and `xs.setVec4(i, v)` on `Array<f32>` and `Array<i32>`, `vec2` and `setVec2` on `Array<f64>`. Both ends are checked, `i` and its last lane, as an index is; a loop written `while (i + 3 < xs.length)` has its checks proved and removed.

## What they do

- `+`, `-`, `*` of the same type, lane by lane; `/` of floats; `&`, `|`, `^`, `<<` and `>>` of `i32x4`; `-v`. An `i32` lane wraps, as WebAssembly's.
- `v.lane(k)`, a lane, `k` a number written in the code; `v.sum()`, the lanes added in order, `((0 + 1) + 2) + 3`; `a.min(b)` and `a.max(b)`, lane by lane, NaN if either is, `-0` below `+0`.
- `v.abs()`, and `v.sqrt()` of floats.
- `a.eq(b)`, `ne`, `lt`, `le`, `gt`, `ge` of `f32x4` and `i32x4`: an `i32x4` mask, each lane `-1` (all ones) or `0`; NaN equals nothing. `f32x4.select(mask, a, b)` and `i32x4.select(mask, a, b)`: each lane of `a` where the mask's is not zero, of `b` elsewhere.
- `f.toI32x4()`, each lane truncated, saturated, NaN to `0`; `i.toF32x4()`, each to the nearest `f32`.

A dot product, the reduction the compiler leaves in order, in a quarter of its additions' chain:

```peras build
export fn dot(xs: Array<f32>, ys: Array<f32>): f32 {
  let acc = f32x4.splat(0.0);
  let i = 0;
  while (i + 3 < xs.length && i + 3 < ys.length) {
    acc = acc + xs.vec4(i) * ys.vec4(i);
    i += 4;
  }
  let total = acc.sum();
  while (i < xs.length && i < ys.length) {
    total += xs[i] * ys[i];
    i += 1;
  }
  return total;
}
```

A clamp without a branch, a comparison and a choice per lane:

```peras build
export fn clamped(xs: inout Array<f32>, low: f32, high: f32): void {
  const lo = f32x4.splat(low);
  const hi = f32x4.splat(high);
  for (let i = 0; i + 3 < xs.length; i += 4) {
    const v = xs.vec4(i);
    const below = v.lt(lo);
    const kept = f32x4.select(below, lo, v.min(hi));
    xs.setVec4(i, kept);
  }
}
```

## Where they run

- **WebAssembly**: one SIMD instruction each, the module built with SIMD on (the default); `--simd off`, for an engine without it, refuses a module that uses vectors.
- **Managed modules**: each vector is split into its lanes, as many variables, each operation written lane by lane with the same results: an `f32` rounded with `Math.fround`, an `i32` wrapped.
- **The Rust backend**: the same operations, in a small module of its own.

## What it gives, measured

Decision 0078: the dot product (W2) at 0.345 of the same loop written lane by lane; the cave's blur (W1) at 1.42 to 1.43 times the radius at sixty frames a second, one of two runs' intervals reaching under the bound the decision set; a loop the compiler already vectorizes (W3) at the same speed. Every module that writes no vector is the same as before.

## Not yet

`u8x16`; a lane chosen at run time; comparisons and conversions of `f64x2`; a vector as a parameter or a result of a function, refused with [E0900](../errors/E0900.md): write the operation where it is used.
