;; Decision 0078, W2's floor, written by hand: the dot product and the sum of
;; squares of f32 arrays in the module's memory, with four partial sums held
;; in one f32x4, lane k summing the elements i with i mod 4 = k, then the
;; lanes added in order, ((0 + 1) + 2) + 3. The order a writer of vectors
;; chooses; dot-floor.ts gives the same result, step for step. n is a
;; multiple of 4. Assembled by `cargo run --release -p perasc-runtime
;; --example wat2wasm`, as decision 0076's floor.
(module
  (memory (export "memory") 130)

  (func $lanes (param $v v128) (result f32)
    (f32.add
      (f32.add
        (f32.add (f32x4.extract_lane 0 (local.get $v)) (f32x4.extract_lane 1 (local.get $v)))
        (f32x4.extract_lane 2 (local.get $v)))
      (f32x4.extract_lane 3 (local.get $v))))

  ;; a and b are byte offsets; n elements each.
  (func (export "dot") (param $a i32) (param $b i32) (param $n i32) (result f32)
    (local $s v128)
    (local $i i32)
    (local $end i32)
    (local.set $s (v128.const f32x4 0 0 0 0))
    (local.set $end (i32.shl (local.get $n) (i32.const 2)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $end)))
        (local.set $s
          (f32x4.add
            (local.get $s)
            (f32x4.mul
              (v128.load (i32.add (local.get $a) (local.get $i)))
              (v128.load (i32.add (local.get $b) (local.get $i))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $next)))
    (call $lanes (local.get $s)))

  (func (export "sumsq") (param $a i32) (param $n i32) (result f32)
    (local $s v128)
    (local $v v128)
    (local $i i32)
    (local $end i32)
    (local.set $s (v128.const f32x4 0 0 0 0))
    (local.set $end (i32.shl (local.get $n) (i32.const 2)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $end)))
        (local.set $v (v128.load (i32.add (local.get $a) (local.get $i))))
        (local.set $s (f32x4.add (local.get $s) (f32x4.mul (local.get $v) (local.get $v))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $next)))
    (call $lanes (local.get $s))))
