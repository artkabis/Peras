// Decision 0078, W4: the dot product in Rust with `core::arch::wasm32`, for
// `wasm32-unknown-unknown` with `-C target-feature=+simd128`. Read and
// counted, not shipped.

use core::arch::wasm32::{f32x4_add, f32x4_extract_lane, f32x4_mul, f32x4_splat, v128, v128_load};

#[unsafe(no_mangle)]
pub fn dot(a: &[f32], b: &[f32]) -> f32 {
    let mut s = f32x4_splat(0.0);
    let mut i = 0;
    while i + 3 < a.len().min(b.len()) {
        // SAFETY: i + 3 is below both lengths.
        let (x, y) = unsafe {
            (
                v128_load(a.as_ptr().add(i).cast::<v128>()),
                v128_load(b.as_ptr().add(i).cast::<v128>()),
            )
        };
        s = f32x4_add(s, f32x4_mul(x, y));
        i += 4;
    }
    f32x4_extract_lane::<0>(s) + f32x4_extract_lane::<1>(s) + f32x4_extract_lane::<2>(s) + f32x4_extract_lane::<3>(s)
}
