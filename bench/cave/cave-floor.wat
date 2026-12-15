;; Decision 0076, Plato's cave, F: the floor, written by hand. C's layout (the
;; planes and the canvas's pixels in the module's memory, one i32 a value),
;; nothing allocated in a frame, and 128-bit vectors where a vectorizer that
;; read neighbours could put them: the pass across, its loads at i + k; the
;; pass down; the colour, stored at a row's offset. The fire and the wall are
;; scalar, as C's. The same pixels as cave-written.ts, bit for bit.
;; Assembled by `cargo run --release -p perasc-runtime --example wat2wasm`;
;; `draw(t, r)` draws into the pixels at address 0, 480 by 270 words.
(module
  (memory (export "memory") 27)
  ;; Addresses, in bytes: the pixels at 0, then the half image, the wall, the
  ;; pass across, the row of sums and the figures.
  (global $shad i32 (i32.const 518400))
  (global $wall i32 (i32.const 648000))
  (global $acr i32 (i32.const 1166400))
  (global $sum i32 (i32.const 1684800))
  (global $fig i32 (i32.const 1686720))

  ;; lowbias32 (Wellons, 2018).
  (func $hash (param $n i32) (result i32)
    (local $h i32)
    (local.set $h (i32.mul (local.get $n) (i32.const 374761393)))
    (local.set $h (i32.xor (local.get $h) (i32.shr_u (local.get $h) (i32.const 16))))
    (local.set $h (i32.mul (local.get $h) (i32.const 2146121005)))
    (local.set $h (i32.xor (local.get $h) (i32.shr_u (local.get $h) (i32.const 15))))
    (local.set $h (i32.mul (local.get $h) (i32.const -2073254261)))
    (i32.xor (local.get $h) (i32.shr_u (local.get $h) (i32.const 16))))

  ;; |x mod 2p - p|, x never negative.
  (func $tri (param $x i32) (param $p i32) (result i32)
    (local $v i32)
    (local.set $v
      (i32.sub (i32.rem_s (local.get $x) (i32.shl (local.get $p) (i32.const 1))) (local.get $p)))
    (select
      (i32.sub (i32.const 0) (local.get $v))
      (local.get $v)
      (i32.lt_s (local.get $v) (i32.const 0))))

  (func $clamp (param $v i32) (param $lo i32) (param $hi i32) (result i32)
    (select
      (local.get $lo)
      (select (local.get $hi) (local.get $v) (i32.gt_s (local.get $v) (local.get $hi)))
      (i32.lt_s (local.get $v) (local.get $lo))))

  (func (export "draw") (param $t i32) (param $r i32)
    (local $i i32) (local $j i32) (local $x i32) (local $y i32) (local $k i32)
    (local $hi i32) (local $rx i32) (local $ry i32) (local $cx i32) (local $a i32)
    (local $fx i32) (local $fy i32) (local $flame i32) (local $dx i32) (local $dy i32)
    (local $ex i32) (local $ey i32) (local $light i32) (local $sway i32) (local $o i32)
    (local $so i32) (local $inv i32) (local $w i32) (local $s i32) (local $end i32)
    (local $acc v128) (local $wv v128) (local $v v128) (local $red v128)
    ;; 1. The fire and the figures, at half size.
    (local.set $fx (i32.sub (i32.add (i32.const 120) (call $tri (i32.mul (local.get $t) (i32.const 5)) (i32.const 6))) (i32.const 3)))
    (local.set $fy (i32.const 131))
    (local.set $flame
      (i32.sub (i32.add (i32.const 200)
        (i32.and (call $hash (i32.add (i32.mul (local.get $t) (i32.const 7)) (i32.const 3))) (i32.const 31)))
        (i32.const 16)))
    (local.set $i (i32.const 0))
    (loop $figures
      (local.set $hi (call $hash (i32.add (local.get $i) (i32.const 1))))
      (local.set $rx (i32.add (i32.const 12) (i32.and (i32.shr_u (local.get $hi) (i32.const 4)) (i32.const 7))))
      (local.set $ry (i32.add (i32.const 34) (i32.and (i32.shr_u (local.get $hi) (i32.const 8)) (i32.const 15))))
      (local.set $cx
        (i32.sub
          (i32.add
            (i32.add (i32.add (i32.const 24) (i32.mul (local.get $i) (i32.const 42))) (i32.and (local.get $hi) (i32.const 15)))
            (call $tri
              (i32.add
                (i32.mul (local.get $t) (i32.add (i32.const 1) (i32.and (i32.shr_u (local.get $hi) (i32.const 12)) (i32.const 3))))
                (i32.and (i32.shr_u (local.get $hi) (i32.const 16)) (i32.const 255)))
              (i32.const 40)))
          (i32.const 20)))
      (local.set $a (i32.add (global.get $fig) (i32.shl (local.get $i) (i32.const 5))))
      (i32.store offset=0 (local.get $a) (local.get $cx))
      (i32.store offset=4 (local.get $a) (i32.const 90))
      (i32.store offset=8 (local.get $a) (local.get $rx))
      (i32.store offset=12 (local.get $a) (local.get $ry))
      (i32.store offset=16 (local.get $a) (local.get $cx))
      (i32.store offset=20 (local.get $a)
        (i32.add (i32.sub (i32.sub (i32.const 90) (local.get $ry)) (i32.const 8))
          (call $tri (i32.add (i32.mul (local.get $t) (i32.const 3)) (i32.mul (local.get $i) (i32.const 17))) (i32.const 4))))
      (i32.store offset=24 (local.get $a) (i32.const 9))
      (i32.store offset=28 (local.get $a) (i32.const 9))
      (br_if $figures (i32.lt_s (local.tee $i (i32.add (local.get $i) (i32.const 1))) (i32.const 5))))
    (local.set $y (i32.const 0))
    (loop $rows
      (local.set $dy (i32.sub (local.get $y) (local.get $fy)))
      (local.set $x (i32.const 0))
      (loop $cols
        (local.set $dx (i32.sub (local.get $x) (local.get $fx)))
        (local.set $light
          (call $clamp
            (i32.sub
              (i32.add
                (i32.sub (local.get $flame)
                  (i32.shr_s
                    (i32.add (i32.mul (local.get $dx) (local.get $dx)) (i32.mul (local.get $dy) (local.get $dy)))
                    (i32.const 7)))
                (i32.and (call $hash (i32.add (i32.mul (local.get $y) (i32.const 240)) (local.get $x))) (i32.const 15)))
              (i32.const 8))
            (i32.const 0) (i32.const 255)))
        (local.set $j (i32.const 0))
        (block $found
          (loop $shapes
            (local.set $a (i32.add (global.get $fig) (i32.shl (local.get $j) (i32.const 4))))
            (local.set $ex (i32.sub (local.get $x) (i32.load offset=0 (local.get $a))))
            (local.set $ey (i32.sub (local.get $y) (i32.load offset=4 (local.get $a))))
            (local.set $rx (i32.load offset=8 (local.get $a)))
            (local.set $ry (i32.load offset=12 (local.get $a)))
            (if
              (i32.le_s
                (i32.add
                  (i32.mul (i32.mul (i32.mul (local.get $ex) (local.get $ex)) (local.get $ry)) (local.get $ry))
                  (i32.mul (i32.mul (i32.mul (local.get $ey) (local.get $ey)) (local.get $rx)) (local.get $rx)))
                (i32.mul (i32.mul (i32.mul (local.get $rx) (local.get $rx)) (local.get $ry)) (local.get $ry)))
              (then
                (local.set $light (i32.shr_s (local.get $light) (i32.const 2)))
                (br $found)))
            (br_if $shapes (i32.lt_s (local.tee $j (i32.add (local.get $j) (i32.const 1))) (i32.const 10)))))
        (i32.store
          (i32.add (global.get $shad)
            (i32.shl (i32.add (i32.mul (local.get $y) (i32.const 240)) (local.get $x)) (i32.const 2)))
          (local.get $light))
        (br_if $cols (i32.lt_s (local.tee $x (i32.add (local.get $x) (i32.const 1))) (i32.const 240))))
      (br_if $rows (i32.lt_s (local.tee $y (i32.add (local.get $y) (i32.const 1))) (i32.const 135))))
    ;; 2. The wall: twice the size, each row swayed by the warm air.
    (local.set $y (i32.const 0))
    (loop $rows
      (local.set $sway
        (i32.sub
          (i32.shr_s (call $tri (i32.add (local.get $y) (i32.mul (local.get $t) (i32.const 3))) (i32.const 48)) (i32.const 2))
          (i32.const 6)))
      (local.set $so (i32.mul (i32.shr_s (local.get $y) (i32.const 1)) (i32.const 240)))
      (local.set $o (i32.mul (local.get $y) (i32.const 480)))
      (local.set $x (i32.const 0))
      (loop $cols
        (i32.store
          (i32.add (global.get $wall) (i32.shl (i32.add (local.get $o) (local.get $x)) (i32.const 2)))
          (i32.load
            (i32.add (global.get $shad)
              (i32.shl
                (i32.add (local.get $so)
                  (call $clamp (i32.shr_s (i32.add (local.get $x) (local.get $sway)) (i32.const 1)) (i32.const 0) (i32.const 239)))
                (i32.const 2)))))
        (br_if $cols (i32.lt_s (local.tee $x (i32.add (local.get $x) (i32.const 1))) (i32.const 480))))
      (br_if $rows (i32.lt_s (local.tee $y (i32.add (local.get $y) (i32.const 1))) (i32.const 270))))
    ;; 3. The blur across: four pixels at a time where no tap leaves the row,
    ;; one at a time, clamped, elsewhere.
    (local.set $inv
      (i32.div_s (i32.const 4194304)
        (i32.mul (i32.add (local.get $r) (i32.const 1)) (i32.add (local.get $r) (i32.const 1)))))
    (local.set $y (i32.const 0))
    (loop $rows
      (local.set $o (i32.mul (local.get $y) (i32.const 480)))
      (local.set $x (i32.const 0))
      (loop $cols
        (if
          (i32.and
            (i32.ge_s (local.get $x) (local.get $r))
            (i32.lt_s (i32.add (i32.add (local.get $x) (i32.const 3)) (local.get $r)) (i32.const 480)))
          (then
            ;; Four pixels, x to x + 3.
            (local.set $acc (v128.const i32x4 0 0 0 0))
            (local.set $w (i32.const 1))
            (local.set $a
              (i32.add (global.get $wall)
                (i32.shl (i32.sub (i32.add (local.get $o) (local.get $x)) (local.get $r)) (i32.const 2))))
            (local.set $end (i32.add (local.get $a) (i32.shl (i32.shl (local.get $r) (i32.const 1)) (i32.const 2))))
            (loop $taps
              (local.set $acc
                (i32x4.add (local.get $acc)
                  (i32x4.mul (v128.load (local.get $a)) (i32x4.splat (local.get $w)))))
              (local.set $w
                (i32.add (local.get $w)
                  (select (i32.const 1) (i32.const -1)
                    (i32.lt_u (local.get $a) (i32.sub (local.get $end) (i32.shl (local.get $r) (i32.const 2)))))))
              (br_if $taps
                (i32.le_u (local.tee $a (i32.add (local.get $a) (i32.const 4))) (local.get $end))))
            (v128.store
              (i32.add (global.get $acr) (i32.shl (i32.add (local.get $o) (local.get $x)) (i32.const 2)))
              (i32x4.shr_s
                (i32x4.add (i32x4.mul (local.get $acc) (i32x4.splat (local.get $inv))) (i32x4.splat (i32.const 2097152)))
                (i32.const 22)))
            (local.set $x (i32.add (local.get $x) (i32.const 4))))
          (else
            ;; One pixel, each tap clamped to the row.
            (local.set $s (i32.const 0))
            (local.set $w (i32.const 1))
            (local.set $k (i32.sub (i32.const 0) (local.get $r)))
            (loop $taps
              (local.set $s
                (i32.add (local.get $s)
                  (i32.mul (local.get $w)
                    (i32.load
                      (i32.add (global.get $wall)
                        (i32.shl
                          (i32.add (local.get $o)
                            (call $clamp (i32.add (local.get $x) (local.get $k)) (i32.const 0) (i32.const 479)))
                          (i32.const 2)))))))
              (local.set $w
                (i32.add (local.get $w) (select (i32.const 1) (i32.const -1) (i32.lt_s (local.get $k) (i32.const 0)))))
              (br_if $taps (i32.le_s (local.tee $k (i32.add (local.get $k) (i32.const 1))) (local.get $r))))
            (i32.store
              (i32.add (global.get $acr) (i32.shl (i32.add (local.get $o) (local.get $x)) (i32.const 2)))
              (i32.shr_s
                (i32.add (i32.mul (local.get $s) (local.get $inv)) (i32.const 2097152))
                (i32.const 22)))
            (local.set $x (i32.add (local.get $x) (i32.const 1)))))
        (br_if $cols (i32.lt_s (local.get $x) (i32.const 480))))
      (br_if $rows (i32.lt_s (local.tee $y (i32.add (local.get $y) (i32.const 1))) (i32.const 270))))
    ;; 4. The blur down, rows added into a row four at a time, then the colour
    ;; of the fire, four pixels at a time.
    (local.set $y (i32.const 0))
    (loop $rows
      (local.set $x (i32.const 0))
      (loop $zero
        (v128.store (i32.add (global.get $sum) (i32.shl (local.get $x) (i32.const 2))) (v128.const i32x4 0 0 0 0))
        (br_if $zero (i32.lt_s (local.tee $x (i32.add (local.get $x) (i32.const 4))) (i32.const 480))))
      (local.set $w (i32.const 1))
      (local.set $k (i32.sub (i32.const 0) (local.get $r)))
      (loop $taps
        (local.set $wv (i32x4.splat (local.get $w)))
        (local.set $so
          (i32.add (global.get $acr)
            (i32.mul (call $clamp (i32.add (local.get $y) (local.get $k)) (i32.const 0) (i32.const 269)) (i32.const 1920))))
        (local.set $x (i32.const 0))
        (loop $cols
          (local.set $a (i32.add (global.get $sum) (local.get $x)))
          (v128.store (local.get $a)
            (i32x4.add (v128.load (local.get $a))
              (i32x4.mul (v128.load (i32.add (local.get $so) (local.get $x))) (local.get $wv))))
          (br_if $cols (i32.lt_s (local.tee $x (i32.add (local.get $x) (i32.const 16))) (i32.const 1920))))
        (local.set $w
          (i32.add (local.get $w) (select (i32.const 1) (i32.const -1) (i32.lt_s (local.get $k) (i32.const 0)))))
        (br_if $taps (i32.le_s (local.tee $k (i32.add (local.get $k) (i32.const 1))) (local.get $r))))
      (local.set $o (i32.mul (local.get $y) (i32.const 1920)))
      (local.set $x (i32.const 0))
      (loop $cols
        (local.set $v
          (i32x4.shr_s
            (i32x4.add
              (i32x4.mul (v128.load (i32.add (global.get $sum) (local.get $x))) (i32x4.splat (local.get $inv)))
              (i32x4.splat (i32.const 2097152)))
            (i32.const 22)))
        (local.set $red
          (i32x4.min_s (i32x4.shr_s (i32x4.mul (local.get $v) (i32x4.splat (i32.const 300))) (i32.const 8))
            (i32x4.splat (i32.const 255))))
        (v128.store (i32.add (local.get $o) (local.get $x))
          (v128.or
            (v128.or (local.get $red)
              (i32x4.shl (i32x4.shr_s (i32x4.mul (local.get $v) (i32x4.splat (i32.const 180))) (i32.const 8)) (i32.const 8)))
            (v128.or
              (i32x4.shl (i32x4.shr_s (i32x4.mul (local.get $v) (i32x4.splat (i32.const 90))) (i32.const 8)) (i32.const 16))
              (i32x4.splat (i32.const -16777216)))))
        (br_if $cols (i32.lt_s (local.tee $x (i32.add (local.get $x) (i32.const 16))) (i32.const 1920))))
      (br_if $rows (i32.lt_s (local.tee $y (i32.add (local.get $y) (i32.const 1))) (i32.const 270))))))
