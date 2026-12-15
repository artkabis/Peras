;; The harmony of the spheres (decision 0075), F: the floor. C's layout and
;; C's work written by hand in WebAssembly, scalar, no index checked, no
;; runtime: the least cost of Peras's structure on this scene. The memory:
;; mixL at 0, mixR at 1024, voice at 2048 (128 f64 each), the orbits at 3072
;; (8 f64 a sphere), the oscillators at 265216 (48 f64 a sphere), 4096
;; spheres at most. It must give the same bits as every other version.
(module
  (import "Math" "cos" (func $cos (param f64) (result f64)))
  (import "Math" "sin" (func $sin (param f64) (result f64)))
  (memory (export "memory") 29)

  (func $birth (export "birth") (param $i i32)
    (local $ratio f64) (local $octave f64) (local $f f64) (local $k i32)
    (local $p i32) (local $at i32) (local $theta f64) (local $turn f64) (local $o i32)
    (local.set $ratio (f64.const 1))
    (local.set $k (i32.const 0))
    (block $done
      (loop $fifths
        (br_if $done (i32.ge_s (local.get $k) (i32.rem_s (local.get $i) (i32.const 12))))
        (local.set $ratio (f64.mul (local.get $ratio) (f64.const 1.5)))
        (if (f64.ge (local.get $ratio) (f64.const 2))
          (then (local.set $ratio (f64.div (local.get $ratio) (f64.const 2)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $fifths)))
    (local.set $octave (f64.const 1))
    (local.set $k (i32.const 0))
    (block $done
      (loop $octaves
        (br_if $done (i32.ge_s (local.get $k)
          (i32.rem_s (i32.div_s (local.get $i) (i32.const 12)) (i32.const 4))))
        (local.set $octave (f64.mul (local.get $octave) (f64.const 2)))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $octaves)))
    (local.set $f (f64.mul (f64.mul (f64.const 55) (local.get $ratio)) (local.get $octave)))
    (local.set $p (i32.const 1))
    (loop $partials
      ;; θ = 2π × p × f / 48000, in that order.
      (local.set $theta
        (f64.div
          (f64.mul (f64.mul (f64.const 6.283185307179586) (f64.convert_i32_s (local.get $p)))
            (local.get $f))
          (f64.const 48000)))
      (local.set $at (i32.add (i32.const 265216)
        (i32.mul (i32.add (i32.mul (local.get $i) (i32.const 12)) (i32.sub (local.get $p) (i32.const 1)))
          (i32.const 32))))
      (f64.store (local.get $at) (f64.const 1))
      (f64.store offset=8 (local.get $at) (f64.const 0))
      (f64.store offset=16 (local.get $at) (call $cos (local.get $theta)))
      (f64.store offset=24 (local.get $at) (call $sin (local.get $theta)))
      (local.set $p (i32.add (local.get $p) (i32.const 1)))
      (br_if $partials (i32.le_s (local.get $p) (i32.const 12))))
    ;; The orbit: 2π × 128 / (48000 × (3 + i mod 7)).
    (local.set $turn
      (f64.div (f64.mul (f64.const 6.283185307179586) (f64.const 128))
        (f64.mul (f64.const 48000)
          (f64.convert_i32_s (i32.add (i32.const 3) (i32.rem_s (local.get $i) (i32.const 7)))))))
    (local.set $o (i32.add (i32.const 3072) (i32.mul (local.get $i) (i32.const 64))))
    (f64.store (local.get $o) (f64.const 1))
    (f64.store offset=8 (local.get $o) (f64.const 0))
    (f64.store offset=16 (local.get $o) (call $cos (local.get $turn)))
    (f64.store offset=24 (local.get $o) (call $sin (local.get $turn)))
    (f64.store offset=32 (local.get $o) (f64.const 0)))

  (func $render (export "render") (param $n i32)
    (local $g f64) (local $i i32) (local $j i32) (local $p i32) (local $o i32) (local $at i32)
    (local $co f64) (local $so f64) (local $age f64) (local $gme f64) (local $gl f64) (local $gr f64)
    (local $c f64) (local $s f64) (local $dc f64) (local $ds f64) (local $amp f64) (local $c2 f64)
    (local $r f64) (local $nc f64) (local $ns f64) (local $v f64)
    (local.set $g (f64.div (f64.const 0.1) (f64.sqrt (f64.convert_i32_s (local.get $n)))))
    (local.set $j (i32.const 0))
    (loop $clear
      (f64.store (local.get $j) (f64.const 0))
      (f64.store offset=1024 (local.get $j) (f64.const 0))
      (local.set $j (i32.add (local.get $j) (i32.const 8)))
      (br_if $clear (i32.lt_u (local.get $j) (i32.const 1024))))
    (local.set $i (i32.const 0))
    (block $spheres_done
      (loop $spheres
        (br_if $spheres_done (i32.ge_s (local.get $i) (local.get $n)))
        (local.set $o (i32.add (i32.const 3072) (i32.mul (local.get $i) (i32.const 64))))
        (local.set $co (f64.load (local.get $o)))
        (local.set $so (f64.load offset=8 (local.get $o)))
        (local.set $age (f64.load offset=32 (local.get $o)))
        (local.set $gme
          (f64.mul
            (f64.mul (local.get $g) (f64.add (f64.const 0.75) (f64.mul (f64.const 0.25) (local.get $so))))
            (f64.min (f64.const 1) (f64.div (local.get $age) (f64.const 38)))))
        (local.set $gl (f64.mul (local.get $gme)
          (f64.sub (f64.const 0.5) (f64.mul (f64.const 0.4) (local.get $co)))))
        (local.set $gr (f64.mul (local.get $gme)
          (f64.add (f64.const 0.5) (f64.mul (f64.const 0.4) (local.get $co)))))
        (local.set $j (i32.const 2048))
        (loop $zero
          (f64.store (local.get $j) (f64.const 0))
          (local.set $j (i32.add (local.get $j) (i32.const 8)))
          (br_if $zero (i32.lt_u (local.get $j) (i32.const 3072))))
        (local.set $p (i32.const 0))
        (loop $partials
          (local.set $at (i32.add (i32.const 265216)
            (i32.mul (i32.add (i32.mul (local.get $i) (i32.const 12)) (local.get $p)) (i32.const 32))))
          (local.set $c (f64.load (local.get $at)))
          (local.set $s (f64.load offset=8 (local.get $at)))
          (local.set $dc (f64.load offset=16 (local.get $at)))
          (local.set $ds (f64.load offset=24 (local.get $at)))
          (local.set $amp (f64.div (f64.const 1) (f64.convert_i32_s (i32.add (local.get $p) (i32.const 1)))))
          (local.set $j (i32.const 2048))
          (loop $samples
            (local.set $c2 (f64.sub (f64.mul (local.get $c) (local.get $dc)) (f64.mul (local.get $s) (local.get $ds))))
            (local.set $s (f64.add (f64.mul (local.get $s) (local.get $dc)) (f64.mul (local.get $c) (local.get $ds))))
            (local.set $c (local.get $c2))
            (f64.store (local.get $j)
              (f64.add (f64.load (local.get $j)) (f64.mul (local.get $amp) (local.get $s))))
            (local.set $j (i32.add (local.get $j) (i32.const 8)))
            (br_if $samples (i32.lt_u (local.get $j) (i32.const 3072))))
          (local.set $r (f64.sub (f64.const 1.5) (f64.mul (f64.const 0.5)
            (f64.add (f64.mul (local.get $c) (local.get $c)) (f64.mul (local.get $s) (local.get $s))))))
          (f64.store (local.get $at) (f64.mul (local.get $c) (local.get $r)))
          (f64.store offset=8 (local.get $at) (f64.mul (local.get $s) (local.get $r)))
          (local.set $p (i32.add (local.get $p) (i32.const 1)))
          (br_if $partials (i32.lt_s (local.get $p) (i32.const 12))))
        (local.set $j (i32.const 0))
        (loop $mix
          (local.set $v (f64.load offset=2048 (local.get $j)))
          (f64.store (local.get $j) (f64.add (f64.load (local.get $j)) (f64.mul (local.get $gl) (local.get $v))))
          (f64.store offset=1024 (local.get $j)
            (f64.add (f64.load offset=1024 (local.get $j)) (f64.mul (local.get $gr) (local.get $v))))
          (local.set $j (i32.add (local.get $j) (i32.const 8)))
          (br_if $mix (i32.lt_u (local.get $j) (i32.const 1024))))
        (local.set $r (f64.sub (f64.const 1.5) (f64.mul (f64.const 0.5)
          (f64.add (f64.mul (local.get $co) (local.get $co)) (f64.mul (local.get $so) (local.get $so))))))
        (local.set $nc (f64.mul (local.get $co) (local.get $r)))
        (local.set $ns (f64.mul (local.get $so) (local.get $r)))
        (local.set $dc (f64.load offset=16 (local.get $o)))
        (local.set $ds (f64.load offset=24 (local.get $o)))
        (f64.store (local.get $o)
          (f64.sub (f64.mul (local.get $nc) (local.get $dc)) (f64.mul (local.get $ns) (local.get $ds))))
        (f64.store offset=8 (local.get $o)
          (f64.add (f64.mul (local.get $ns) (local.get $dc)) (f64.mul (local.get $nc) (local.get $ds))))
        (f64.store offset=32 (local.get $o) (f64.add (local.get $age) (f64.const 1)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $spheres)))))
