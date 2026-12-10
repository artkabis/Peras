;; Decision 0067, I024's floor on W3: decision 0066's h2c, the copy made by
;; the module, over j1w's own build of P1. The text is taken as the
;; JavaScript string and its units read through `charCodeAt` into one area
;; of j1w's memory kept between calls; j1w's compiled `describe` runs on it
;; unchanged; the string given back is made here, through
;; `fromCharCodeArray` from an array of units kept between calls
;; (`describe`), or read by j1w's glue (`describeIn`, which gives the
;; handle). `describeOut`, decision 0068's d3: the text copied by j1w's glue
;; as today, its handle given, the result made here. A unit over 0x7F sends the call to j1w's glue (`slow`): the
;; floor is ASCII's, as W3's text is. Its least cost: no glue around the
;; call, no check a compiler would add.
;; Assembled by `cargo run --release -p perasc-runtime --example wat2wasm`,
;; instantiated with `{ builtins: ["js-string"] }`.
(module
  (type $chars (array (mut i16)))
  (import "wasm:js-string" "length" (func $length (param externref) (result i32)))
  (import "wasm:js-string" "charCodeAt" (func $at (param externref i32) (result i32)))
  (import "wasm:js-string" "fromCharCodeArray"
    (func $from (param (ref null $chars) i32 i32) (result (ref extern))))
  (import "j1w" "memory" (memory 1))
  (import "j1w" "describe" (func $describe (param i32) (result i32)))
  (import "j1w" "buf_new" (func $buf_new (param i32 i32 i32) (result i32)))
  (import "j1w" "buf_reserve" (func $buf_reserve (param i32 i32 i32 i32)))
  (import "j1w" "buf_release" (func $buf_release (param i32 i32)))
  (import "glue" "slow" (func $slow (param externref) (result externref)))
  (import "glue" "slowIn" (func $slowIn (param externref) (result i32)))

  ;; The area the text is copied into, and the array the result is made from.
  (global $area (mut i32) (i32.const 0))
  (global $out (mut (ref null $chars)) (ref.null $chars))

  ;; The text's units into the area, its handle; 0 when a unit is over 0x7F.
  (func $copy (param $s externref) (result i32)
    (local $n i32) (local $i i32) (local $c i32) (local $data i32)
    (local.set $n (call $length (local.get $s)))
    (if (i32.eqz (global.get $area))
      (then (global.set $area (call $buf_new (local.get $n) (i32.const 1) (i32.const 0)))))
    (i32.store (global.get $area) (i32.const 0))
    (if (i32.lt_u (i32.load offset=4 (global.get $area)) (local.get $n))
      (then (call $buf_reserve (global.get $area) (local.get $n) (i32.const 1) (i32.const 0))))
    (local.set $data (i32.load offset=8 (global.get $area)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $c (call $at (local.get $s) (local.get $i)))
        (if (i32.gt_u (local.get $c) (i32.const 0x7f)) (then (return (i32.const 0))))
        (i32.store8 (i32.add (local.get $data) (local.get $i)) (local.get $c))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.store (global.get $area) (local.get $n))
    (global.get $area))

  (func (export "describe") (param $s externref) (result externref)
    (local $h i32)
    (local.set $h (call $copy (local.get $s)))
    (if (i32.eqz (local.get $h)) (then (return (call $slow (local.get $s)))))
    (call $made (call $describe (local.get $h)) (local.get $s)))

  ;; Decision 0068's d3: the text's handle from j1w's glue, the result made here.
  (func (export "describeOut") (param $h i32) (param $s externref) (result externref)
    (call $made (call $describe (local.get $h)) (local.get $s)))

  ;; The string of the result `r`, made here and `r` released; j1w's glue
  ;; for `s` when a byte is over 0x7F.
  (func $made (param $r i32) (param $s externref) (result externref)
    (local $m i32) (local $data i32) (local $j i32)
    (local $b i32) (local $a (ref null $chars)) (local $text externref)
    (local.set $m (i32.load (local.get $r)))
    (local.set $data (i32.load offset=8 (local.get $r)))
    (local.set $a (global.get $out))
    (if (if (result i32) (ref.is_null (local.get $a))
          (then (i32.const 1))
          (else (i32.lt_u (array.len (local.get $a)) (local.get $m))))
      (then
        (local.set $a (array.new_default $chars (local.get $m)))
        (global.set $out (local.get $a))))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $j) (local.get $m)))
        (local.set $b (i32.load8_u (i32.add (local.get $data) (local.get $j))))
        (if (i32.gt_u (local.get $b) (i32.const 0x7f))
          (then
            (call $buf_release (local.get $r) (i32.const 0))
            (return (call $slow (local.get $s)))))
        (array.set $chars (local.get $a) (local.get $j) (local.get $b))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $next)))
    (local.set $text (call $from (local.get $a) (i32.const 0) (local.get $m)))
    (call $buf_release (local.get $r) (i32.const 0))
    (local.get $text))

  ;; The same copy, the result's handle given to j1w's glue to read.
  (func (export "describeIn") (param $s externref) (result i32)
    (local $h i32)
    (local.set $h (call $copy (local.get $s)))
    (if (i32.eqz (local.get $h)) (then (return (call $slowIn (local.get $s)))))
    (call $describe (local.get $h))))
