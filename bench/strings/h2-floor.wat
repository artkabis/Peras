;; Decision 0066, the floor of h2: s4 with a copy for long walks. One
;; representation, the JavaScript string: what does not walk a string (X1's
;; equality, X3's concatenation and substring) goes through `wasm:js-string`
;; as in s4's floor; a walk over a whole string (X2's parse, X4's shout, X5's
;; lengths) reads its units through the builtins when the string has at most
;; B = 64 units (the profile of X6), and beyond, copies it once into the
;; module's memory as UTF-8 bytes through the glue's `encode` (encodeInto),
;; walks the bytes, and gives a string back through `decode` (TextDecoder),
;; s3b's way. Its least cost: one area at address 0, grown when a string
;; needs more, no allocator, no glue but the two helpers.
;; Assembled by `cargo run --release -p perasc-runtime --example wat2wasm`,
;; instantiated with `{ builtins: ["js-string"], importedStringConstants: "'" }`
;; and the imports `glue.encode` and `glue.decode`.
(module
  (type $chars (array (mut i16)))
  (import "wasm:js-string" "length" (func $length (param externref) (result i32)))
  (import "wasm:js-string" "charCodeAt" (func $at (param externref i32) (result i32)))
  (import "wasm:js-string" "equals" (func $equals (param externref externref) (result i32)))
  (import "wasm:js-string" "concat" (func $concat (param externref externref) (result (ref extern))))
  (import "wasm:js-string" "substring" (func $substring (param externref i32 i32) (result (ref extern))))
  (import "wasm:js-string" "intoCharCodeArray"
    (func $into (param externref (ref null $chars) i32) (result i32)))
  (import "wasm:js-string" "fromCharCodeArray"
    (func $from (param (ref null $chars) i32 i32) (result (ref extern))))
  (import "'" "alpha-centauri" (global $k1 (ref extern)))
  (import "'" "betelgeuse" (global $k2 (ref extern)))
  (import "'" "cassiopeia-a" (global $k3 (ref extern)))
  (import "'" "deneb-algedi" (global $k4 (ref extern)))
  (import "'" "epsilon-eridani" (global $k5 (ref extern)))
  (import "'" "fomalhaut-b" (global $k6 (ref extern)))
  (import "'" "gliese-581-g" (global $k7 (ref extern)))
  (import "'" "hadar-proxima" (global $k8 (ref extern)))
  (import "'" "étoile-polaire" (global $k9 (ref extern)))
  (import "'" "véga-de-la-lyre" (global $k10 (ref extern)))
  (import "'" "bételgeuse-rouge" (global $k11 (ref extern)))
  (import "'" "aldébaran" (global $k12 (ref extern)))
  (import "'" "procyon-éclat" (global $k13 (ref extern)))
  (import "'" "régulus-du-lion" (global $k14 (ref extern)))
  (import "'" "antarès-écarlate" (global $k15 (ref extern)))
  (import "'" "fomalhaut-austral" (global $k16 (ref extern)))
  (import "'" "item-" (global $item (ref extern)))
  (import "'" "étiquette-" (global $etiquette (ref extern)))
  (import "'" "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" (global $xs (ref extern)))
  (import "'" "éééééééééééé" (global $es (ref extern)))
  ;; The copy, s3b's way: a string written as UTF-8 at an address, at most a
  ;; capacity of bytes, the bytes written given back; bytes read as a string.
  (import "glue" "encode" (func $encode (param externref i32 i32) (result i32)))
  (import "glue" "decode" (func $decode (param i32 i32) (result externref)))
  (memory (export "memory") 1)

  ;; Room for n units as UTF-8, three bytes a unit at most, at address 0.
  (func $room (param $n i32) (result i32)
    (local $cap i32) (local $pages i32)
    (local.set $cap (i32.mul (local.get $n) (i32.const 3)))
    (local.set $pages (i32.shr_u (i32.add (local.get $cap) (i32.const 65535)) (i32.const 16)))
    (if (i32.gt_u (local.get $pages) (memory.size))
      (then (drop (memory.grow (i32.sub (local.get $pages) (memory.size))))))
    (local.get $cap))
  ;; A long string copied in: its bytes at address 0, their number given.
  (func $copy (param $s externref) (param $n i32) (result i32)
    (call $encode (local.get $s) (i32.const 0) (call $room (local.get $n))))

  ;; X1: a key's number among sixteen, by equality.
  (func (export "route") (param $key externref) (result i32)
    (if (call $equals (local.get $key) (global.get $k1)) (then (return (i32.const 1))))
    (if (call $equals (local.get $key) (global.get $k2)) (then (return (i32.const 2))))
    (if (call $equals (local.get $key) (global.get $k3)) (then (return (i32.const 3))))
    (if (call $equals (local.get $key) (global.get $k4)) (then (return (i32.const 4))))
    (if (call $equals (local.get $key) (global.get $k5)) (then (return (i32.const 5))))
    (if (call $equals (local.get $key) (global.get $k6)) (then (return (i32.const 6))))
    (if (call $equals (local.get $key) (global.get $k7)) (then (return (i32.const 7))))
    (if (call $equals (local.get $key) (global.get $k8)) (then (return (i32.const 8))))
    (if (call $equals (local.get $key) (global.get $k9)) (then (return (i32.const 9))))
    (if (call $equals (local.get $key) (global.get $k10)) (then (return (i32.const 10))))
    (if (call $equals (local.get $key) (global.get $k11)) (then (return (i32.const 11))))
    (if (call $equals (local.get $key) (global.get $k12)) (then (return (i32.const 12))))
    (if (call $equals (local.get $key) (global.get $k13)) (then (return (i32.const 13))))
    (if (call $equals (local.get $key) (global.get $k14)) (then (return (i32.const 14))))
    (if (call $equals (local.get $key) (global.get $k15)) (then (return (i32.const 15))))
    (if (call $equals (local.get $key) (global.get $k16)) (then (return (i32.const 16))))
    (i32.const 0))

  ;; X2: the fourth field times the fifth, each a strict integer of ASCII
  ;; digits, 0 when one is not.
  (func (export "parse") (param $line externref) (result i32)
    (local $n i32) (local $i i32) (local $c i32) (local $field i32)
    (local $value i32) (local $digits i32) (local $quantity i32) (local $cents i32)
    (local.set $n (call $length (local.get $line)))
    (if (i32.gt_u (local.get $n) (i32.const 64))
      (then (return (call $parseBytes (call $copy (local.get $line) (local.get $n))))))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $c (call $at (local.get $line) (local.get $i)))
        (if (i32.eq (local.get $c) (i32.const 44))
          (then
            (if (i32.eq (local.get $field) (i32.const 3))
              (then (local.set $quantity (select (local.get $value) (i32.const 0) (local.get $digits)))))
            (if (i32.eq (local.get $field) (i32.const 4))
              (then (local.set $cents (select (local.get $value) (i32.const 0) (local.get $digits)))
                    (br $done)))
            (local.set $field (i32.add (local.get $field) (i32.const 1)))
            (local.set $value (i32.const 0))
            (local.set $digits (i32.const 1)))
          (else
            (if (i32.ge_u (local.get $field) (i32.const 3))
              (then
                (if (i32.lt_u (i32.sub (local.get $c) (i32.const 48)) (i32.const 10))
                  (then (local.set $value
                    (i32.add (i32.mul (local.get $value) (i32.const 10))
                             (i32.sub (local.get $c) (i32.const 48)))))
                  (else (local.set $digits (i32.const 0))))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.mul (local.get $quantity) (local.get $cents)))

;; X2 beyond B: the same walk over the line's UTF-8 bytes at address 0.
  (func $parseBytes (param $n i32) (result i32)
    (local $i i32) (local $c i32) (local $field i32)
    (local $value i32) (local $digits i32) (local $quantity i32) (local $cents i32)
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $c (i32.load8_u (local.get $i)))
        (if (i32.eq (local.get $c) (i32.const 44))
          (then
            (if (i32.eq (local.get $field) (i32.const 3))
              (then (local.set $quantity (select (local.get $value) (i32.const 0) (local.get $digits)))))
            (if (i32.eq (local.get $field) (i32.const 4))
              (then (local.set $cents (select (local.get $value) (i32.const 0) (local.get $digits)))
                    (br $done)))
            (local.set $field (i32.add (local.get $field) (i32.const 1)))
            (local.set $value (i32.const 0))
            (local.set $digits (i32.const 1)))
          (else
            (if (i32.ge_u (local.get $field) (i32.const 3))
              (then
                (if (i32.lt_u (i32.sub (local.get $c) (i32.const 48)) (i32.const 10))
                  (then (local.set $value
                    (i32.add (i32.mul (local.get $value) (i32.const 10))
                             (i32.sub (local.get $c) (i32.const 48)))))
                  (else (local.set $digits (i32.const 0))))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.mul (local.get $quantity) (local.get $cents)))

  ;; X3: "item-" and 3 to 27 "x", "étiquette-" and 0 to 11 "é".
  (func (export "label") (param $i i32) (result externref)
    (call $concat (global.get $item)
      (call $substring (global.get $xs) (i32.const 0)
        (i32.add (i32.const 3) (i32.rem_s (local.get $i) (i32.const 25))))))
  (func (export "labelFr") (param $i i32) (result externref)
    (call $concat (global.get $etiquette)
      (call $substring (global.get $es) (i32.const 0) (i32.rem_s (local.get $i) (i32.const 12)))))

  ;; X4: ASCII letters in capitals, through one array of UTF-16 units.
  (func (export "shout") (param $text externref) (result externref)
    (local $n i32) (local $i i32) (local $c i32) (local $a (ref null $chars))
    (local.set $n (call $length (local.get $text)))
    (if (i32.gt_u (local.get $n) (i32.const 64))
      (then (return (call $shoutBytes (call $copy (local.get $text) (local.get $n))))))
    (local.set $a (array.new_default $chars (local.get $n)))
    (drop (call $into (local.get $text) (local.get $a) (i32.const 0)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $c (array.get_u $chars (local.get $a) (local.get $i)))
        (if (i32.lt_u (i32.sub (local.get $c) (i32.const 97)) (i32.const 26))
          (then (array.set $chars (local.get $a) (local.get $i)
            (i32.sub (local.get $c) (i32.const 32)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (call $from (local.get $a) (i32.const 0) (local.get $n)))

;; X4 beyond B: ASCII letters in capitals in the bytes at address 0, the
  ;; string given back by the glue's TextDecoder.
  (func $shoutBytes (param $n i32) (result externref)
    (local $i i32) (local $c i32)
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $c (i32.load8_u (local.get $i)))
        (if (i32.lt_u (i32.sub (local.get $c) (i32.const 97)) (i32.const 26))
          (then (i32.store8 (local.get $i) (i32.sub (local.get $c) (i32.const 32)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (call $decode (i32.const 0) (local.get $n)))

  ;; A length in UTF-8 bytes, as Peras's `length`; newlines left out when
  ;; asked, for X5 joined.
  (func $utf8 (param $s externref) (param $skip i32) (result i32)
    (local $n i32) (local $i i32) (local $c i32) (local $bytes i32)
    (local.set $n (call $length (local.get $s)))
    (if (i32.gt_u (local.get $n) (i32.const 64))
      (then
        ;; Beyond B, the bytes copied in, the newlines left out when asked.
        (local.set $n (call $copy (local.get $s) (local.get $n)))
        (block $end
          (loop $byte
            (br_if $end (i32.ge_u (local.get $i) (local.get $n)))
            (local.set $bytes (i32.add (local.get $bytes)
              (i32.ne (i32.load8_u (local.get $i)) (local.get $skip))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $byte)))
        (return (local.get $bytes))))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $c (call $at (local.get $s) (local.get $i)))
        (local.set $bytes (i32.add (local.get $bytes)
          (if (result i32) (i32.lt_u (local.get $c) (i32.const 0x80))
            (then (i32.ne (local.get $c) (local.get $skip)))
            (else (if (result i32) (i32.lt_u (local.get $c) (i32.const 0x800))
              (then (i32.const 2))
              (else (if (result i32) (i32.eq (i32.and (local.get $c) (i32.const 0xfc00)) (i32.const 0xd800))
                (then (local.set $i (i32.add (local.get $i) (i32.const 1))) (i32.const 4))
                (else (i32.const 3)))))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.get $bytes))

  ;; X5: one key; the keys joined by "\n", their lengths without the newlines.
  (func (export "one") (param $key externref) (result i32)
    (call $utf8 (local.get $key) (i32.const -1)))
  (func (export "joined") (param $text externref) (result i32)
    (call $utf8 (local.get $text) (i32.const 10))))
