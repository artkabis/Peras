;; Decision 0066, the floor of h2c: the copy of a short string made by the
;; module rather than by the glue. A borrowed `String` parameter arrives as
;; the JavaScript string; up to B = 64 units, its UTF-8 bytes are written
;; here, each unit read through `wasm:js-string`'s `charCodeAt`, into a
;; block kept for the parameter (s3b's layout: length, capacity, address of
;; the bytes), and s3b's own compiled function runs on it, unchanged;
;; beyond, s3b's wrapper, the glue's copy, through an import. A string given
;; back is read by s3b's `$takeStr`, through an import. The block is one for
;; every function: the workloads call the module from no callback.
;; Assembled by `cargo run --release -p perasc-runtime --example wat2wasm`,
;; instantiated over s3b's instance by `scripts/bench-strings.mjs`.
(module
  (import "wasm:js-string" "length" (func $length (param externref) (result i32)))
  (import "wasm:js-string" "charCodeAt" (func $at (param externref i32) (result i32)))
  (import "h0" "memory" (memory 1))
  (import "h0" "route" (func $route0 (param i32) (result i32)))
  (import "h0" "parse" (func $parse0 (param i32) (result i32)))
  (import "h0" "shout" (func $shout0 (param i32) (result i32)))
  (import "h0" "one" (func $one0 (param i32) (result i32)))
  (import "h0" "joined" (func $joined0 (param i32) (result i32)))
  (import "long" "route" (func $routeL (param externref) (result i32)))
  (import "long" "parse" (func $parseL (param externref) (result i32)))
  (import "long" "shout" (func $shoutL (param externref) (result externref)))
  (import "long" "one" (func $oneL (param externref) (result i32)))
  (import "long" "joined" (func $joinedL (param externref) (result i32)))
  (import "glue" "take" (func $take (param i32) (result externref)))

  ;; The block, its bytes reserved by the glue for 3 bytes a unit of B.
  (global $h (mut i32) (i32.const 0))
  (func (export "init") (param $block i32)
    (global.set $h (local.get $block)))

  ;; Writes the UTF-8 bytes of a string of `n` units into the block, as
  ;; `encodeInto` writes them (a lone surrogate as U+FFFD), and sets its
  ;; length; gives the block.
  (func $lend (param $s externref) (param $n i32) (result i32)
    (local $p i32) (local $q i32) (local $i i32) (local $c i32) (local $d i32)
    (local.set $p (i32.load offset=8 (global.get $h)))
    (local.set $q (local.get $p))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $c (call $at (local.get $s) (local.get $i)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (if (i32.lt_u (local.get $c) (i32.const 0x80))
          (then
            (i32.store8 (local.get $q) (local.get $c))
            (local.set $q (i32.add (local.get $q) (i32.const 1)))
            (br $next)))
        (if (i32.lt_u (local.get $c) (i32.const 0x800))
          (then
            (i32.store8 (local.get $q)
              (i32.or (i32.const 0xc0) (i32.shr_u (local.get $c) (i32.const 6))))
            (i32.store8 offset=1 (local.get $q)
              (i32.or (i32.const 0x80) (i32.and (local.get $c) (i32.const 0x3f))))
            (local.set $q (i32.add (local.get $q) (i32.const 2)))
            (br $next)))
        ;; A high surrogate followed by a low one: one character of 4 bytes.
        (if (i32.and
              (i32.eq (i32.and (local.get $c) (i32.const 0xfc00)) (i32.const 0xd800))
              (i32.lt_u (local.get $i) (local.get $n)))
          (then
            (local.set $d (call $at (local.get $s) (local.get $i)))
            (if (i32.eq (i32.and (local.get $d) (i32.const 0xfc00)) (i32.const 0xdc00))
              (then
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (local.set $c
                  (i32.add (i32.const 0x10000)
                    (i32.or
                      (i32.shl (i32.and (local.get $c) (i32.const 0x3ff)) (i32.const 10))
                      (i32.and (local.get $d) (i32.const 0x3ff)))))
                (i32.store8 (local.get $q)
                  (i32.or (i32.const 0xf0) (i32.shr_u (local.get $c) (i32.const 18))))
                (i32.store8 offset=1 (local.get $q)
                  (i32.or (i32.const 0x80)
                    (i32.and (i32.shr_u (local.get $c) (i32.const 12)) (i32.const 0x3f))))
                (i32.store8 offset=2 (local.get $q)
                  (i32.or (i32.const 0x80)
                    (i32.and (i32.shr_u (local.get $c) (i32.const 6)) (i32.const 0x3f))))
                (i32.store8 offset=3 (local.get $q)
                  (i32.or (i32.const 0x80) (i32.and (local.get $c) (i32.const 0x3f))))
                (local.set $q (i32.add (local.get $q) (i32.const 4)))
                (br $next)))))
        ;; A lone surrogate becomes U+FFFD.
        (if (i32.eq (i32.and (local.get $c) (i32.const 0xf800)) (i32.const 0xd800))
          (then (local.set $c (i32.const 0xfffd))))
        (i32.store8 (local.get $q)
          (i32.or (i32.const 0xe0) (i32.shr_u (local.get $c) (i32.const 12))))
        (i32.store8 offset=1 (local.get $q)
          (i32.or (i32.const 0x80)
            (i32.and (i32.shr_u (local.get $c) (i32.const 6)) (i32.const 0x3f))))
        (i32.store8 offset=2 (local.get $q)
          (i32.or (i32.const 0x80) (i32.and (local.get $c) (i32.const 0x3f))))
        (local.set $q (i32.add (local.get $q) (i32.const 3)))
        (br $next)))
    (i32.store (global.get $h) (i32.sub (local.get $q) (local.get $p)))
    (global.get $h))

  (func (export "route") (param $s externref) (result i32)
    (local $n i32)
    (local.set $n (call $length (local.get $s)))
    (if (result i32) (i32.le_u (local.get $n) (i32.const 64))
      (then (call $route0 (call $lend (local.get $s) (local.get $n))))
      (else (call $routeL (local.get $s)))))

  (func (export "parse") (param $s externref) (result i32)
    (local $n i32)
    (local.set $n (call $length (local.get $s)))
    (if (result i32) (i32.le_u (local.get $n) (i32.const 64))
      (then (call $parse0 (call $lend (local.get $s) (local.get $n))))
      (else (call $parseL (local.get $s)))))

  (func (export "shout") (param $s externref) (result externref)
    (local $n i32)
    (local.set $n (call $length (local.get $s)))
    (if (result externref) (i32.le_u (local.get $n) (i32.const 64))
      (then (call $take (call $shout0 (call $lend (local.get $s) (local.get $n)))))
      (else (call $shoutL (local.get $s)))))

  (func (export "one") (param $s externref) (result i32)
    (local $n i32)
    (local.set $n (call $length (local.get $s)))
    (if (result i32) (i32.le_u (local.get $n) (i32.const 64))
      (then (call $one0 (call $lend (local.get $s) (local.get $n))))
      (else (call $oneL (local.get $s)))))

  (func (export "joined") (param $s externref) (result i32)
    (local $n i32)
    (local.set $n (call $length (local.get $s)))
    (if (result i32) (i32.le_u (local.get $n) (i32.const 64))
      (then (call $joined0 (call $lend (local.get $s) (local.get $n))))
      (else (call $joinedL (local.get $s))))))
