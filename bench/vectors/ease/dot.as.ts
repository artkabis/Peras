// Decision 0078, W4: the dot product in AssemblyScript, with its `v128` and
// its `f32x4` functions, the arrays at offsets in the module's memory as
// AssemblyScript's own examples pass them. Read and counted, not shipped.

export function dot(a: usize, b: usize, n: i32): f32 {
  let s = f32x4.splat(0);
  for (let i = 0; i + 3 < n; i += 4) {
    const at = (<usize>i) << 2;
    s = f32x4.add(s, f32x4.mul(v128.load(a + at), v128.load(b + at)));
  }
  return (
    f32x4.extract_lane(s, 0) +
    f32x4.extract_lane(s, 1) +
    f32x4.extract_lane(s, 2) +
    f32x4.extract_lane(s, 3)
  );
}
