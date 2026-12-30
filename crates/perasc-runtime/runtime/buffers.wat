;; The buffers of Peras, shared by every allocator: arrays and strings.
;;
;; Included by build.rs into an allocator module, which provides `$alloc`,
;; `$release`, `$raise`, and the globals `$TOO_LARGE` and `$DEEP`.

  ;; Buffers: the arrays and strings of Peras. A buffer is a 16-byte block, its
  ;; header, which keeps the same address when the buffer grows:
  ;;
  ;;   +0 length   +4 capacity, both counted in elements   +8 elements, or 0
  ;;   +12 the size of an element in bytes, plus DEEP when its elements are
  ;;       buffers themselves, which it owns: an array of strings
  ;;
  ;; The elements are a block of their own, `capacity * size` bytes, except
  ;; in a small buffer whose elements are not buffers, a short string: they
  ;; follow its header in the same block, one allocation instead of two, and
  ;; +12 carries INLINE while they are there. When such a buffer grows, its
  ;; elements move to a block of their own, INLINE goes, and the room after
  ;; the header stays unused until the header is released. Every `size` argument below may carry DEEP, and INLINE, which
  ;; `buf_new` ignores; only its low byte is a size.
  ;;
  ;; Its high half counts the places `arr_shift` left empty before the
  ;; elements (decision 0089): the address at +8 has moved past them, and the
  ;; capacity counts from there.

  (global $INLINE i32 (i32.const 0x200))
  ;; An array of views (`str_split_views`): its elements are headers in its
  ;; own block, whose bytes belong to the string it was split from. Releasing
  ;; it releases that block only; a copy of it is an ordinary DEEP array.
  (global $VIEWS i32 (i32.const 0x400))
  ;; An environment of a function value (decision 0026), not a buffer: its
  ;; header is +0 the function's position in the table, +4 how many hold it,
  ;; 0 when it is static, +8 how many of its first slots are buffers it owns
  ;; (decision 0027), +12 SHARED, then its slots, 8 bytes each,
  ;; written when it is made and never after. A copy adds one to its count, a
  ;; release takes one, and the last frees its block; a static one, written
  ;; below the heap when the module is instantiated, is neither counted nor
  ;; freed. It holds only numbers: nothing it holds can keep it alive.
  (global $SHARED i32 (i32.const 0x2000))
  ;; The most bytes of elements kept in the header's block.
  (global $INLINE_MAX i32 (i32.const 256))

  ;; A new, empty buffer with room for `cap` elements of `size` bytes.
  (func $buf_new (export "buf_new") (param $cap i32) (param $size i32) (param $site i32) (result i32)
    (local $h i32) (local $bytes i32)
    (local.set $size (i32.and (local.get $size) (i32.const 0xFDFF)))
    ;; A new array made from an array of views owns its strings.
    (if (i32.and (local.get $size) (global.get $VIEWS))
      (then (local.set $size (i32.or
        (i32.and (local.get $size) (i32.xor (global.get $VIEWS) (i32.const -1)))
        (global.get $DEEP)))))
    (local.set $bytes (call $bytes (local.get $cap) (local.get $size) (local.get $site)))
    (if (i32.and
          (i32.and (i32.ne (local.get $cap) (i32.const 0))
            (i32.le_u (local.get $bytes) (global.get $INLINE_MAX)))
          (i32.eqz (i32.and (local.get $size) (global.get $DEEP))))
      (then
        (local.set $h (call $alloc (i32.add (i32.const 16) (local.get $bytes)) (local.get $site)))
        (i32.store offset=8 (local.get $h) (i32.add (local.get $h) (i32.const 16)))
        (local.set $size (i32.or (local.get $size) (global.get $INLINE))))
      (else
        (local.set $h (call $alloc (i32.const 16) (local.get $site)))
        (i32.store offset=8 (local.get $h)
          (if (result i32) (i32.eqz (local.get $cap))
            (then (i32.const 0))
            (else (call $alloc (local.get $bytes) (local.get $site)))))))
    (i32.store (local.get $h) (i32.const 0))
    (i32.store offset=4 (local.get $h) (local.get $cap))
    (i32.store offset=12 (local.get $h) (local.get $size))
    (local.get $h))

  ;; Whether the elements of `h` follow its header, in its block.
  (func $inline (param $h i32) (result i32)
    (i32.ne (i32.and (i32.load offset=12 (local.get $h)) (global.get $INLINE)) (i32.const 0)))

  ;; `count * size`, or a fault when it exceeds what one block can hold.
  (func $bytes (param $count i32) (param $size i32) (param $site i32) (result i32)
    (local $wide i64)
    (local.set $wide (i64.mul (i64.extend_i32_u (local.get $count))
      (i64.extend_i32_u (i32.and (local.get $size) (i32.const 0xFF)))))
    (if (i64.gt_u (local.get $wide) (i64.const 0x40000000))
      (then (call $raise (global.get $TOO_LARGE) (i32.const 0x40000001) (local.get $site) (i32.const 0))))
    (i32.wrap_i64 (local.get $wide)))

  ;; Makes room for `extra` more elements: the capacity at least doubles, so
  ;; adding elements one by one costs a constant time each, on average.
  (func $buf_reserve (export "buf_reserve") (param $h i32) (param $extra i32) (param $size i32) (param $site i32)
    (local $len i32) (local $cap i32) (local $need i64) (local $new_cap i32) (local $data i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $cap (i32.load offset=4 (local.get $h)))
    (local.set $need (i64.add (i64.extend_i32_u (local.get $len)) (i64.extend_i32_u (local.get $extra))))
    (if (i64.le_u (local.get $need) (i64.extend_i32_u (local.get $cap)))
      (then (return)))
    (if (i64.gt_u (local.get $need) (i64.const 0x40000000))
      (then (call $raise (global.get $TOO_LARGE) (i32.const 0x40000001) (local.get $site) (i32.const 0))))
    (local.set $new_cap (i32.shl (local.get $cap) (i32.const 1)))
    (if (i32.lt_u (local.get $new_cap) (i32.wrap_i64 (local.get $need)))
      (then (local.set $new_cap (i32.wrap_i64 (local.get $need)))))
    (if (i32.lt_u (local.get $new_cap) (i32.const 4))
      (then (local.set $new_cap (i32.const 4))))
    (local.set $data
      (call $alloc (call $bytes (local.get $new_cap) (local.get $size) (local.get $site)) (local.get $site)))
    (if (i32.load offset=8 (local.get $h))
      (then
        (memory.copy (local.get $data) (i32.load offset=8 (local.get $h))
          (call $bytes (local.get $len) (local.get $size) (local.get $site)))
        ;; Elements in the header's block stay there, unused, until the
        ;; header is released; the buffer is no longer INLINE.
        (if (i32.eqz (call $inline (local.get $h)))
          (then (call $release (call $block (local.get $h)) (local.get $site))))
        (i32.store offset=12 (local.get $h)
          (i32.and (i32.load offset=12 (local.get $h)) (i32.const 0xFDFF)))))
    (i32.store offset=4 (local.get $h) (local.get $new_cap))
    (i32.store offset=8 (local.get $h) (local.get $data)))

  ;; Where the block of the elements of `h` starts, before the places
  ;; `arr_shift` left empty.
  (func $block (param $h i32) (result i32)
    (local $shape i32)
    (local.set $shape (i32.load offset=12 (local.get $h)))
    (i32.sub (i32.load offset=8 (local.get $h))
      (i32.mul (i32.shr_u (local.get $shape) (i32.const 16))
        (i32.and (local.get $shape) (i32.const 0xFF)))))

  ;; Releases a buffer: its header first, which catches a buffer released twice
  ;; before its poisoned contents are read, then the buffers it owns, if its
  ;; elements are buffers, then its elements.
  (func $buf_release (export "buf_release") (param $h i32) (param $site i32)
    (local $data i32) (local $len i32) (local $deep i32) (local $i i32) (local $shape i32)
    ;; An environment: one fewer holds it. Released twice, its block holds
    ;; the debug allocator's poison, without SHARED: the release below
    ;; catches it.
    (if (i32.and (i32.load offset=12 (local.get $h)) (global.get $SHARED))
      (then
        (local.set $len (i32.load offset=4 (local.get $h)))
        (if (i32.eqz (local.get $len))
          (then (return)))
        (local.set $len (i32.sub (local.get $len) (i32.const 1)))
        (if (local.get $len)
          (then
            (i32.store offset=4 (local.get $h) (local.get $len))
            (return)))
        ;; The last holder: the buffers it owns, its first slots, go first.
        (local.set $len (i32.load offset=8 (local.get $h)))
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (call $buf_release
              (i32.load offset=16 (i32.add (local.get $h) (i32.shl (local.get $i) (i32.const 3))))
              (local.get $site))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next)))
        (call $release (local.get $h) (local.get $site))
        (return)))
    ;; A map: its header first, which catches a block released twice, then
    ;; its keys and blocks, from what the header held.
    (if (i32.and (i32.load offset=12 (local.get $h)) (global.get $MAP))
      (then
        (local.set $data (i32.load offset=8 (local.get $h)))
        (local.set $len (i32.load offset=4 (local.get $h)))
        (local.set $deep (i32.and (i32.load offset=12 (local.get $h)) (global.get $STRKEY)))
        (local.set $i (i32.load offset=20 (local.get $h)))
        (local.set $shape (i32.load offset=28 (local.get $h)))
        (call $release (local.get $h) (local.get $site))
        (call $map_free (local.get $data) (local.get $len) (local.get $deep) (local.get $i)
          (local.get $shape))
        (return)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $len (i32.load (local.get $h)))
    (local.set $deep (i32.and (i32.load offset=12 (local.get $h)) (global.get $DEEP)))
    ;; Elements in the header's block are released with it.
    (if (i32.eqz (call $inline (local.get $h)))
      (then (local.set $shape (call $block (local.get $h)))))
    (call $release (local.get $h) (local.get $site))
    (if (local.get $deep)
      (then
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (call $buf_release
              (i32.load (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2))))
              (local.get $site))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next)))))
    (if (local.get $shape)
      (then (call $release (local.get $shape) (local.get $site)))))

  ;; A copy of a buffer, with copies of the buffers it owns.
  (func $buf_clone (export "buf_clone") (param $h i32) (param $site i32) (result i32)
    (local $copy i32) (local $len i32) (local $size i32) (local $i i32) (local $at i32)
    ;; An environment is shared: one more holds it, unless it is static.
    (if (i32.and (i32.load offset=12 (local.get $h)) (global.get $SHARED))
      (then
        (local.set $len (i32.load offset=4 (local.get $h)))
        (if (local.get $len)
          (then (i32.store offset=4 (local.get $h) (i32.add (local.get $len) (i32.const 1)))))
        (return (local.get $h))))
    ;; A map: its own copy, keys and values included.
    (if (i32.and (i32.load offset=12 (local.get $h)) (global.get $MAP))
      (then (return (call $map_clone (local.get $h) (local.get $site)))))
    (local.set $len (i32.load (local.get $h)))
    (local.set $size (i32.load offset=12 (local.get $h)))
    (local.set $copy (call $buf_new (local.get $len) (local.get $size) (local.get $site)))
    (if (local.get $len)
      (then
        (memory.copy (i32.load offset=8 (local.get $copy)) (i32.load offset=8 (local.get $h))
          (call $bytes (local.get $len) (local.get $size) (local.get $site)))))
    (i32.store (local.get $copy) (local.get $len))
    (if (i32.and (local.get $size) (i32.or (global.get $DEEP) (global.get $VIEWS)))
      (then
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $at (i32.add (i32.load offset=8 (local.get $copy)) (i32.shl (local.get $i) (i32.const 2))))
            (i32.store (local.get $at) (call $buf_clone (i32.load (local.get $at)) (local.get $site)))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next)))))
    (local.get $copy))

  ;; Strings: buffers of bytes, in UTF-8. Every index and length counts bytes;
  ;; an index that falls inside a character moves back to its start. Each
  ;; function lends its operands and gives a new buffer, owned by the caller.

  ;; A new string of the `len` bytes at `src`.
  (func $str_from (param $src i32) (param $len i32) (result i32)
    (local $h i32)
    (local.set $h (call $buf_new (local.get $len) (i32.const 1) (i32.const 0)))
    (if (local.get $len)
      (then (memory.copy (i32.load offset=8 (local.get $h)) (local.get $src) (local.get $len))))
    (i32.store (local.get $h) (local.get $len))
    (local.get $h))

  ;; Adds the `len` bytes at `src` at the end of the string `h`.
  (func $str_add (param $h i32) (param $src i32) (param $len i32)
    (if (i32.eqz (local.get $len)) (then (return)))
    (call $buf_reserve (local.get $h) (local.get $len) (i32.const 1) (i32.const 0))
    (memory.copy
      (i32.add (i32.load offset=8 (local.get $h)) (i32.load (local.get $h)))
      (local.get $src) (local.get $len))
    (i32.store (local.get $h) (i32.add (i32.load (local.get $h)) (local.get $len))))

  ;; Whether the `n` bytes at `a` and at `b` are the same.
  (func $same (param $a i32) (param $b i32) (param $n i32) (result i32)
    (local $i i32)
    (block $differ
      (loop $next
        (if (i32.ge_u (local.get $i) (local.get $n)) (then (return (i32.const 1))))
        (br_if $differ (i32.ne
          (i32.load8_u (i32.add (local.get $a) (local.get $i)))
          (i32.load8_u (i32.add (local.get $b) (local.get $i)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.const 0))

  ;; Whether byte `i` of the string `h` continues a character.
  (func $continues (param $h i32) (param $i i32) (result i32)
    (i32.eq
      (i32.and (i32.load8_u (i32.add (i32.load offset=8 (local.get $h)) (local.get $i))) (i32.const 0xC0))
      (i32.const 0x80)))

  ;; An index of `h` made valid: negative counts from the end, then clamped
  ;; to the length, then moved back to the start of its character.
  (func $index (param $h i32) (param $i i32) (result i32)
    (local $len i32)
    (local.set $len (i32.load (local.get $h)))
    (if (i32.lt_s (local.get $i) (i32.const 0))
      (then (local.set $i (i32.add (local.get $i) (local.get $len)))))
    (if (i32.lt_s (local.get $i) (i32.const 0)) (then (local.set $i (i32.const 0))))
    (if (i32.gt_s (local.get $i) (local.get $len)) (then (local.set $i (local.get $len))))
    (block $done
      (loop $back
        (br_if $done (i32.or (i32.eqz (local.get $i)) (i32.ge_u (local.get $i) (local.get $len))))
        (br_if $done (i32.eqz (call $continues (local.get $h) (local.get $i))))
        (local.set $i (i32.sub (local.get $i) (i32.const 1)))
        (br $back)))
    (local.get $i))

  ;; The first index at or after `from` where `needle` is in `h`, or -1.
  (func $str_index_of (export "str_index_of") (param $h i32) (param $needle i32) (param $from i32) (result i32)
    (local $len i32) (local $n i32) (local $i i32) (local $data i32) (local $first i32) (local $last i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $n (i32.load (local.get $needle)))
    (local.set $i (local.get $from))
    (if (i32.lt_s (local.get $i) (i32.const 0)) (then (local.set $i (i32.const 0))))
    ;; An empty needle is found where the search starts, if within the text.
    (if (i32.eqz (local.get $n))
      (then (return (select (local.get $i) (i32.const -1)
        (i32.le_u (local.get $i) (local.get $len))))))
    (if (i32.gt_u (local.get $n) (local.get $len)) (then (return (i32.const -1))))
    ;; The last start where the needle fits; its first byte, looked for byte
    ;; by byte, and the rest compared only where it matches.
    (local.set $last (i32.sub (local.get $len) (local.get $n)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $first (i32.load8_u (i32.load offset=8 (local.get $needle))))
    (block $none
      (loop $next
        (br_if $none (i32.gt_u (local.get $i) (local.get $last)))
        (if (i32.eq (i32.load8_u (i32.add (local.get $data) (local.get $i))) (local.get $first))
          (then
            (if (call $same
                  (i32.add (i32.add (local.get $data) (local.get $i)) (i32.const 1))
                  (i32.add (i32.load offset=8 (local.get $needle)) (i32.const 1))
                  (i32.sub (local.get $n) (i32.const 1)))
              (then (return (local.get $i))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.const -1))

  (func (export "str_starts_with") (param $h i32) (param $prefix i32) (result i32)
    (if (result i32) (i32.gt_u (i32.load (local.get $prefix)) (i32.load (local.get $h)))
      (then (i32.const 0))
      (else (call $same (i32.load offset=8 (local.get $h)) (i32.load offset=8 (local.get $prefix))
        (i32.load (local.get $prefix))))))

  (func (export "str_ends_with") (param $h i32) (param $suffix i32) (result i32)
    (local $len i32) (local $n i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $n (i32.load (local.get $suffix)))
    (if (result i32) (i32.gt_u (local.get $n) (local.get $len))
      (then (i32.const 0))
      (else (call $same
        (i32.add (i32.load offset=8 (local.get $h)) (i32.sub (local.get $len) (local.get $n)))
        (i32.load offset=8 (local.get $suffix)) (local.get $n)))))

  ;; The bytes from `start` to `end`.
  (func (export "str_slice") (param $h i32) (param $start i32) (param $end i32) (result i32)
    (local.set $start (call $index (local.get $h) (local.get $start)))
    (local.set $end (call $index (local.get $h) (local.get $end)))
    (if (i32.lt_s (local.get $end) (local.get $start)) (then (local.set $end (local.get $start))))
    (call $str_from (i32.add (i32.load offset=8 (local.get $h)) (local.get $start))
      (i32.sub (local.get $end) (local.get $start))))

  ;; Whether a byte is a space, a tab or a line break.
  (func $blank (param $b i32) (result i32)
    (i32.or (i32.or (i32.eq (local.get $b) (i32.const 32)) (i32.eq (local.get $b) (i32.const 9)))
      (i32.or (i32.eq (local.get $b) (i32.const 10)) (i32.eq (local.get $b) (i32.const 13)))))

  (func (export "str_trim") (param $h i32) (result i32)
    (local $data i32) (local $a i32) (local $b i32)
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $b (i32.load (local.get $h)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $a) (local.get $b)))
        (br_if $done (i32.eqz (call $blank (i32.load8_u (i32.add (local.get $data) (local.get $a))))))
        (local.set $a (i32.add (local.get $a) (i32.const 1)))
        (br $next)))
    (block $done
      (loop $next
        (br_if $done (i32.le_u (local.get $b) (local.get $a)))
        (br_if $done (i32.eqz (call $blank
          (i32.load8_u (i32.add (local.get $data) (i32.sub (local.get $b) (i32.const 1)))))))
        (local.set $b (i32.sub (local.get $b) (i32.const 1)))
        (br $next)))
    (call $str_from (i32.add (local.get $data) (local.get $a)) (i32.sub (local.get $b) (local.get $a))))

  ;; A copy with the ASCII letters from `lo` to `lo + 25` shifted by `by`.
  (func $str_case (param $h i32) (param $lo i32) (param $by i32) (result i32)
    (local $copy i32) (local $at i32) (local $end i32) (local $b i32)
    (local.set $copy (call $str_from (i32.load offset=8 (local.get $h)) (i32.load (local.get $h))))
    (local.set $at (i32.load offset=8 (local.get $copy)))
    (local.set $end (i32.add (local.get $at) (i32.load (local.get $copy))))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $at) (local.get $end)))
        (local.set $b (i32.load8_u (local.get $at)))
        (if (i32.lt_u (i32.sub (local.get $b) (local.get $lo)) (i32.const 26))
          (then (i32.store8 (local.get $at) (i32.add (local.get $b) (local.get $by)))))
        (local.set $at (i32.add (local.get $at) (i32.const 1)))
        (br $next)))
    (local.get $copy))

  (func (export "str_upper") (param $h i32) (result i32)
    (call $str_case (local.get $h) (i32.const 97) (i32.const -32)))

  (func (export "str_lower") (param $h i32) (result i32)
    (call $str_case (local.get $h) (i32.const 65) (i32.const 32)))

  ;; Decision 0087: JavaScript's `encodeURIComponent`. Each byte is kept, a
  ;; letter, a digit or one of -_.!~*'(), a bit of two masks of 64, or written
  ;; `%` and two digits: once to count the bytes, once to write them, with no
  ;; branch on the text, which a processor could not guess.
  (func (export "str_encode_uri") (param $h i32) (result i32)
    (local $at i32) (local $end i32) (local $size i32) (local $out i32) (local $to i32)
    (local $b i32) (local $kept i32) (local $writes i32)
    (loop $pass
      (local.set $at (i32.load offset=8 (local.get $h)))
      (local.set $end (i32.add (local.get $at) (i32.load (local.get $h))))
      (block $done
        (loop $next
          (br_if $done (i32.ge_u (local.get $at) (local.get $end)))
          (local.set $b (i32.load8_u (local.get $at)))
          (local.set $at (i32.add (local.get $at) (i32.const 1)))
          (local.set $kept (i32.and (i32.lt_u (local.get $b) (i32.const 128))
            (i32.wrap_i64 (i64.shr_u
              (select (i64.const 0x3ff678200000000) (i64.const 0x47fffffe87fffffe) (i32.lt_u (local.get $b) (i32.const 64)))
              (i64.extend_i32_u (local.get $b))))))
          (if (local.get $writes)
            (then
              ;; Four bytes at once, the ones past the text written over by
              ;; the next, or in the room kept for them.
              (i32.store (local.get $to) (select
                (local.get $b)
                (i32.or (i32.or (i32.const 37)
                  (i32.shl (call $uri_digit (i32.shr_u (local.get $b) (i32.const 4))) (i32.const 8)))
                  (i32.shl (call $uri_digit (i32.and (local.get $b) (i32.const 15))) (i32.const 16)))
                (local.get $kept)))))
          (local.set $to (i32.add (local.get $to)
            (select (i32.const 1) (i32.const 3) (local.get $kept))))
          (br $next)))
      (if (i32.eqz (local.get $writes))
        (then
          ;; At most three times 2^30: more than one block can hold is refused there.
          (local.set $size (local.get $to))
          (local.set $out (call $buf_new
            (i32.add (local.get $size) (i32.const 3)) (i32.const 1) (i32.const 0)))
          (i32.store (local.get $out) (local.get $size))
          (local.set $to (i32.load offset=8 (local.get $out)))
          (local.set $writes (i32.const 1))
          (br $pass))))
    (local.get $out))

  ;; One digit of 0 to 15, in upper case.
  (func $uri_digit (param $n i32) (result i32)
    (i32.add (local.get $n) (select (i32.const 48) (i32.const 55) (i32.lt_u (local.get $n) (i32.const 10)))))

  (func (export "str_repeat") (param $h i32) (param $n i32) (result i32)
    (local $out i32) (local $i i32) (local $len i32)
    (local.set $len (i32.load (local.get $h)))
    (if (i32.lt_s (local.get $n) (i32.const 0)) (then (local.set $n (i32.const 0))))
    ;; `n * len` bytes; more than one block can hold is refused.
    (if (i64.gt_u (i64.mul (i64.extend_i32_u (local.get $n)) (i64.extend_i32_u (local.get $len)))
          (i64.const 0x40000000))
      (then (call $raise (global.get $TOO_LARGE) (i32.const 0x40000001) (i32.const 0) (i32.const 0))))
    (local.set $out (call $buf_new
      (i32.mul (local.get $n) (local.get $len)) (i32.const 1) (i32.const 0)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (call $str_add (local.get $out) (i32.load offset=8 (local.get $h)) (local.get $len))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.get $out))

  ;; Decision 0074: `missing` bytes of `fill`
  ;; repeated, appended to `out`, the last one cut and the cut moved back to
  ;; the start of a character, as `str_slice` does; nothing when `missing` is
  ;; not positive or `fill` is empty.
  (func $pad_fill (param $out i32) (param $missing i32) (param $fill i32)
    (local $flen i32) (local $data i32) (local $cut i32)
    (local.set $flen (i32.load (local.get $fill)))
    (local.set $data (i32.load offset=8 (local.get $fill)))
    ;; More than one block can hold is refused, as `str_repeat` refuses it.
    (if (i32.gt_s (local.get $missing) (i32.const 0x40000000))
      (then (call $raise (global.get $TOO_LARGE) (i32.const 0x40000001) (i32.const 0) (i32.const 0))))
    (if (i32.or (i32.le_s (local.get $missing) (i32.const 0)) (i32.eqz (local.get $flen)))
      (then (return)))
    ;; Whole fills first.
    (block $whole
      (loop $next
        (br_if $whole (i32.lt_s (local.get $missing) (local.get $flen)))
        (call $str_add (local.get $out) (local.get $data) (local.get $flen))
        (local.set $missing (i32.sub (local.get $missing) (local.get $flen)))
        (br $next)))
    ;; Then less than one fill, moved back while the byte after the cut
    ;; continues a character.
    (local.set $cut (local.get $missing))
    (block $found
      (loop $back
        (br_if $found (i32.eqz (local.get $cut)))
        (br_if $found (i32.ne
          (i32.and (i32.load8_u (i32.add (local.get $data) (local.get $cut))) (i32.const 0xc0))
          (i32.const 0x80)))
        (local.set $cut (i32.sub (local.get $cut) (i32.const 1)))
        (br $back)))
    (call $str_add (local.get $out) (local.get $data) (local.get $cut)))

  ;; `h` padded at its start to `width` bytes with `fill`, appended to `out`.
  (func $str_pad_append (export "str_pad_append")
    (param $out i32) (param $h i32) (param $width i32) (param $fill i32)
    (local $len i32)
    (local.set $len (i32.load (local.get $h)))
    ;; Compared first: a width far below zero must not wrap into a pad.
    (if (i32.gt_s (local.get $width) (local.get $len))
      (then (call $pad_fill (local.get $out) (i32.sub (local.get $width) (local.get $len)) (local.get $fill))))
    (call $str_add (local.get $out) (i32.load offset=8 (local.get $h)) (local.get $len)))

  ;; `h` padded as `str_pad_append` pads it, in a new string of the size.
  (func (export "str_pad_start") (param $h i32) (param $width i32) (param $fill i32) (result i32)
    (local $out i32) (local $cap i32)
    (local.set $cap (i32.load (local.get $h)))
    (if (i32.and (i32.gt_s (local.get $width) (local.get $cap))
          (i32.le_s (local.get $width) (i32.const 0x40000000)))
      (then (local.set $cap (local.get $width))))
    (local.set $out (call $buf_new (local.get $cap) (i32.const 1) (i32.const 0)))
    (call $str_pad_append (local.get $out) (local.get $h) (local.get $width) (local.get $fill))
    (local.get $out))

  ;; `h` with `from` replaced by `to`: the first one, or all when `all`. An
  ;; empty `from` replaces nothing: `str_replace_each` below finds it.
  (func $str_replace_in (param $h i32) (param $from i32) (param $to i32) (param $all i32) (result i32)
    (local $out i32) (local $i i32) (local $at i32) (local $n i32) (local $data i32)
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $n (i32.load (local.get $from)))
    (local.set $out (call $buf_new (i32.load (local.get $h)) (i32.const 1) (i32.const 0)))
    (block $done
      (loop $next
        (br_if $done (i32.eqz (local.get $n)))
        (local.set $at (call $str_index_of (local.get $h) (local.get $from) (local.get $i)))
        (br_if $done (i32.lt_s (local.get $at) (i32.const 0)))
        (call $str_add (local.get $out) (i32.add (local.get $data) (local.get $i))
          (i32.sub (local.get $at) (local.get $i)))
        (call $str_add (local.get $out) (i32.load offset=8 (local.get $to)) (i32.load (local.get $to)))
        (local.set $i (i32.add (local.get $at) (local.get $n)))
        (br_if $next (local.get $all))))
    (call $str_add (local.get $out) (i32.add (local.get $data) (local.get $i))
      (i32.sub (i32.load (local.get $h)) (local.get $i)))
    (local.get $out))

  (func (export "str_replace") (param $h i32) (param $from i32) (param $to i32) (result i32)
    (call $str_replace_in (local.get $h) (local.get $from) (local.get $to) (i32.const 0)))

  (func (export "str_replace_all") (param $h i32) (param $from i32) (param $to i32) (result i32)
    (call $str_replace_in (local.get $h) (local.get $from) (local.get $to) (i32.const 1)))

  ;; The same for a `from` that may be empty, which is then found before each
  ;; character and at the end, as in JavaScript (finding F444). Apart, so that a
  ;; program that writes what it looks for does not carry it (finding F467).
  (func $str_replace_each (param $h i32) (param $from i32) (param $to i32) (param $all i32) (result i32)
    (local $out i32) (local $i i32) (local $at i32) (local $data i32)
    (if (i32.load (local.get $from))
      (then (return (call $str_replace_in (local.get $h) (local.get $from) (local.get $to) (local.get $all)))))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $out (call $buf_new (i32.load (local.get $h)) (i32.const 1) (i32.const 0)))
    (block $done
      (loop $each
        (call $str_add (local.get $out) (i32.load offset=8 (local.get $to)) (i32.load (local.get $to)))
        (local.set $i (local.get $at))
        (br_if $done (i32.or (i32.eqz (local.get $all))
          (i32.ge_u (local.get $at) (i32.load (local.get $h)))))
        (loop $more
          (local.set $at (i32.add (local.get $at) (i32.const 1)))
          (br_if $more (if (result i32) (i32.lt_u (local.get $at) (i32.load (local.get $h)))
            (then (call $continues (local.get $h) (local.get $at)))
            (else (i32.const 0)))))
        (call $str_add (local.get $out) (i32.add (local.get $data) (local.get $i))
          (i32.sub (local.get $at) (local.get $i)))
        (br $each)))
    (call $str_add (local.get $out) (i32.add (local.get $data) (local.get $i))
      (i32.sub (i32.load (local.get $h)) (local.get $i)))
    (local.get $out))

  (func (export "str_replace_any") (param $h i32) (param $from i32) (param $to i32) (result i32)
    (call $str_replace_each (local.get $h) (local.get $from) (local.get $to) (i32.const 0)))

  (func (export "str_replace_all_any") (param $h i32) (param $from i32) (param $to i32) (result i32)
    (call $str_replace_each (local.get $h) (local.get $from) (local.get $to) (i32.const 1)))

  ;; Adds the string `s` at the end of the array of strings `parts`.
  (func $push_part (param $parts i32) (param $s i32)
    (local $len i32)
    (call $buf_reserve (local.get $parts) (i32.const 1) (i32.or (i32.const 4) (global.get $DEEP)) (i32.const 0))
    (local.set $len (i32.load (local.get $parts)))
    (i32.store (i32.add (i32.load offset=8 (local.get $parts)) (i32.shl (local.get $len) (i32.const 2)))
      (local.get $s))
    (i32.store (local.get $parts) (i32.add (local.get $len) (i32.const 1))))

  ;; The parts of `h` between each `separator`; with an empty separator, its
  ;; characters.
  (func (export "str_split") (param $h i32) (param $separator i32) (result i32)
    (local $parts i32) (local $i i32) (local $j i32) (local $at i32) (local $n i32) (local $len i32) (local $data i32)
    (local.set $parts (call $buf_new (i32.const 0) (i32.or (i32.const 4) (global.get $DEEP)) (i32.const 0)))
    (local.set $len (i32.load (local.get $h)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $n (i32.load (local.get $separator)))
    (if (i32.eqz (local.get $n))
      (then
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $j (i32.add (local.get $i) (i32.const 1)))
            (block $end
              (loop $more
                (br_if $end (i32.ge_u (local.get $j) (local.get $len)))
                (br_if $end (i32.eqz (call $continues (local.get $h) (local.get $j))))
                (local.set $j (i32.add (local.get $j) (i32.const 1)))
                (br $more)))
            (call $push_part (local.get $parts)
              (call $str_from (i32.add (local.get $data) (local.get $i)) (i32.sub (local.get $j) (local.get $i))))
            (local.set $i (local.get $j))
            (br $next)))
        (return (local.get $parts))))
    (block $done
      (loop $next
        (local.set $at (call $str_index_of (local.get $h) (local.get $separator) (local.get $i)))
        (br_if $done (i32.lt_s (local.get $at) (i32.const 0)))
        (call $push_part (local.get $parts)
          (call $str_from (i32.add (local.get $data) (local.get $i)) (i32.sub (local.get $at) (local.get $i))))
        (local.set $i (i32.add (local.get $at) (local.get $n)))
        (br $next)))
    (call $push_part (local.get $parts)
      (call $str_from (i32.add (local.get $data) (local.get $i)) (i32.sub (local.get $len) (local.get $i))))
    (local.get $parts))

  ;; The parts of `h` between each `separator`, as `str_split` gives them, but
  ;; as views: one block holds a handle per part, then a 16-byte header per
  ;; part whose bytes are `h`'s own, flagged INLINE so that nothing releases
  ;; them. The array is VIEWS. The compiler gives it only where it proves `h`
  ;; outlives it and does not change meanwhile; a copy of a part, or of the
  ;; array, is an ordinary string. With an empty separator, its characters.
  (func (export "str_split_views") (param $h i32) (param $separator i32) (result i32)
    (local $parts i32) (local $block i32) (local $headers i32) (local $n i32) (local $c i32)
    (local $i i32) (local $j i32) (local $at i32) (local $k i32) (local $len i32) (local $data i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $k (i32.load (local.get $separator)))
    ;; A separator of one byte, the usual case: plain loops over the bytes.
    (if (i32.eq (local.get $k) (i32.const 1))
      (then (return (call $split_byte (local.get $data) (local.get $len)
        (i32.load8_u (i32.load offset=8 (local.get $separator)))))))
    ;; How many parts: the characters, or one more than the separators.
    (if (i32.eqz (local.get $k))
      (then
        (block $counted
          (loop $next
            (br_if $counted (i32.ge_u (local.get $i) (local.get $len)))
            (if (i32.eqz (call $continues (local.get $h) (local.get $i)))
              (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next))))
      (else
        (local.set $n (i32.const 1))
        (block $counted
          (loop $next
            (local.set $at (call $str_index_of (local.get $h) (local.get $separator) (local.get $i)))
            (br_if $counted (i32.lt_s (local.get $at) (i32.const 0)))
            (local.set $n (i32.add (local.get $n) (i32.const 1)))
            (local.set $i (i32.add (local.get $at) (local.get $k)))
            (br $next)))))
    (local.set $parts (call $alloc (i32.const 16) (i32.const 0)))
    (if (local.get $n)
      (then (local.set $block
        (call $alloc (call $bytes (local.get $n) (i32.const 20) (i32.const 0)) (i32.const 0)))))
    (i32.store (local.get $parts) (local.get $n))
    (i32.store offset=4 (local.get $parts) (local.get $n))
    (i32.store offset=8 (local.get $parts) (local.get $block))
    (i32.store offset=12 (local.get $parts) (i32.or (i32.const 4) (global.get $VIEWS)))
    (local.set $headers (i32.add (local.get $block) (i32.shl (local.get $n) (i32.const 2))))
    ;; The same walk again, each part a header.
    (local.set $i (i32.const 0))
    (if (i32.eqz (local.get $k))
      (then
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $j (i32.add (local.get $i) (i32.const 1)))
            (block $end
              (loop $more
                (br_if $end (i32.ge_u (local.get $j) (local.get $len)))
                (br_if $end (i32.eqz (call $continues (local.get $h) (local.get $j))))
                (local.set $j (i32.add (local.get $j) (i32.const 1)))
                (br $more)))
            (call $view (local.get $block) (local.get $headers) (local.get $c)
              (i32.add (local.get $data) (local.get $i)) (i32.sub (local.get $j) (local.get $i)))
            (local.set $c (i32.add (local.get $c) (i32.const 1)))
            (local.set $i (local.get $j))
            (br $next)))
        (return (local.get $parts))))
    (block $done
      (loop $next
        (local.set $at (call $str_index_of (local.get $h) (local.get $separator) (local.get $i)))
        (br_if $done (i32.lt_s (local.get $at) (i32.const 0)))
        (call $view (local.get $block) (local.get $headers) (local.get $c)
          (i32.add (local.get $data) (local.get $i)) (i32.sub (local.get $at) (local.get $i)))
        (local.set $c (i32.add (local.get $c) (i32.const 1)))
        (local.set $i (i32.add (local.get $at) (local.get $k)))
        (br $next)))
    (call $view (local.get $block) (local.get $headers) (local.get $c)
      (i32.add (local.get $data) (local.get $i)) (i32.sub (local.get $len) (local.get $i)))
    (local.get $parts))

  ;; @simd
  ;; `str_split_views` on the `len` bytes at `data`, by the byte `sep`, with
  ;; WebAssembly SIMD: sixteen bytes compared at once, the separators found
  ;; in the bit mask of each sixteen, then the bytes left one at a time.
  (func $split_byte (param $data i32) (param $len i32) (param $sep i32) (result i32)
    (local $parts i32) (local $block i32) (local $hdr i32) (local $handle i32)
    (local $n i32) (local $i i32) (local $start i32) (local $end i32)
    (local $splat v128) (local $m i32) (local $at i32)
    (local.set $end (i32.add (local.get $data) (local.get $len)))
    (local.set $splat (i8x16.splat (local.get $sep)))
    (local.set $n (i32.const 1))
    (local.set $i (local.get $data))
    (block $wide
      (loop $next
        (br_if $wide (i32.gt_u (i32.add (local.get $i) (i32.const 16)) (local.get $end)))
        (local.set $n (i32.add (local.get $n)
          (i32.popcnt (i8x16.bitmask (i8x16.eq (v128.load align=1 (local.get $i)) (local.get $splat))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $next)))
    (block $counted
      (loop $next
        (br_if $counted (i32.ge_u (local.get $i) (local.get $end)))
        (if (i32.eq (i32.load8_u (local.get $i)) (local.get $sep))
          (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    ;; One block: the array's header, a handle per part, then the parts'
    ;; headers; INLINE, so that releasing the array releases it whole.
    (local.set $parts (call $alloc
      (i32.add (i32.const 16) (call $bytes (local.get $n) (i32.const 20) (i32.const 0))) (i32.const 0)))
    (local.set $block (i32.add (local.get $parts) (i32.const 16)))
    (i32.store (local.get $parts) (local.get $n))
    (i32.store offset=4 (local.get $parts) (local.get $n))
    (i32.store offset=8 (local.get $parts) (local.get $block))
    (i32.store offset=12 (local.get $parts)
      (i32.or (i32.or (i32.const 4) (global.get $VIEWS)) (global.get $INLINE)))
    (local.set $handle (local.get $block))
    (local.set $hdr (i32.add (local.get $block) (i32.shl (local.get $n) (i32.const 2))))
    (local.set $start (local.get $data))
    (local.set $i (local.get $data))
    (block $wide
      (loop $next
        (br_if $wide (i32.gt_u (i32.add (local.get $i) (i32.const 16)) (local.get $end)))
        (local.set $m (i8x16.bitmask (i8x16.eq (v128.load align=1 (local.get $i)) (local.get $splat))))
        ;; Each separator of the sixteen, lowest first, ends a part.
        (block $chunk
          (loop $bit
            (br_if $chunk (i32.eqz (local.get $m)))
            (local.set $at (i32.add (local.get $i) (i32.ctz (local.get $m))))
            (i32.store (local.get $hdr) (i32.sub (local.get $at) (local.get $start)))
            (i32.store offset=4 (local.get $hdr) (i32.sub (local.get $at) (local.get $start)))
            (i32.store offset=8 (local.get $hdr) (local.get $start))
            (i32.store offset=12 (local.get $hdr) (i32.or (i32.const 1) (global.get $INLINE)))
            (i32.store (local.get $handle) (local.get $hdr))
            (local.set $handle (i32.add (local.get $handle) (i32.const 4)))
            (local.set $hdr (i32.add (local.get $hdr) (i32.const 16)))
            (local.set $start (i32.add (local.get $at) (i32.const 1)))
            (local.set $m (i32.and (local.get $m) (i32.sub (local.get $m) (i32.const 1))))
            (br $bit)))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $next)))
    ;; The bytes left, and the last part, which ends at the end.
    (block $done
      (loop $next
        (if (i32.or (i32.ge_u (local.get $i) (local.get $end))
              (i32.eq (i32.load8_u (local.get $i)) (local.get $sep)))
          (then
            (i32.store (local.get $hdr) (i32.sub (local.get $i) (local.get $start)))
            (i32.store offset=4 (local.get $hdr) (i32.sub (local.get $i) (local.get $start)))
            (i32.store offset=8 (local.get $hdr) (local.get $start))
            (i32.store offset=12 (local.get $hdr) (i32.or (i32.const 1) (global.get $INLINE)))
            (i32.store (local.get $handle) (local.get $hdr))
            (local.set $handle (i32.add (local.get $handle) (i32.const 4)))
            (local.set $hdr (i32.add (local.get $hdr) (i32.const 16)))
            (br_if $done (i32.ge_u (local.get $i) (local.get $end)))
            (local.set $start (i32.add (local.get $i) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.get $parts))

  ;; @scalar
  ;; `str_split_views` on the `len` bytes at `data`, by the byte `sep`: the
  ;; separators counted in one loop, then the parts filled in another.
  (func $split_byte (param $data i32) (param $len i32) (param $sep i32) (result i32)
    (local $parts i32) (local $block i32) (local $hdr i32) (local $handle i32)
    (local $n i32) (local $i i32) (local $start i32) (local $end i32)
    (local.set $end (i32.add (local.get $data) (local.get $len)))
    (local.set $n (i32.const 1))
    (local.set $i (local.get $data))
    (block $counted
      (loop $next
        (br_if $counted (i32.ge_u (local.get $i) (local.get $end)))
        (if (i32.eq (i32.load8_u (local.get $i)) (local.get $sep))
          (then (local.set $n (i32.add (local.get $n) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    ;; One block: the array's header, a handle per part, then the parts'
    ;; headers; INLINE, so that releasing the array releases it whole.
    (local.set $parts (call $alloc
      (i32.add (i32.const 16) (call $bytes (local.get $n) (i32.const 20) (i32.const 0))) (i32.const 0)))
    (local.set $block (i32.add (local.get $parts) (i32.const 16)))
    (i32.store (local.get $parts) (local.get $n))
    (i32.store offset=4 (local.get $parts) (local.get $n))
    (i32.store offset=8 (local.get $parts) (local.get $block))
    (i32.store offset=12 (local.get $parts)
      (i32.or (i32.or (i32.const 4) (global.get $VIEWS)) (global.get $INLINE)))
    ;; Handles at the start of the block, headers after them.
    (local.set $handle (local.get $block))
    (local.set $hdr (i32.add (local.get $block) (i32.shl (local.get $n) (i32.const 2))))
    (local.set $start (local.get $data))
    (local.set $i (local.get $data))
    (block $done
      (loop $next
        (if (i32.or (i32.ge_u (local.get $i) (local.get $end))
              (i32.eq (i32.load8_u (local.get $i)) (local.get $sep)))
          (then
            (i32.store (local.get $hdr) (i32.sub (local.get $i) (local.get $start)))
            (i32.store offset=4 (local.get $hdr) (i32.sub (local.get $i) (local.get $start)))
            (i32.store offset=8 (local.get $hdr) (local.get $start))
            (i32.store offset=12 (local.get $hdr) (i32.or (i32.const 1) (global.get $INLINE)))
            (i32.store (local.get $handle) (local.get $hdr))
            (local.set $handle (i32.add (local.get $handle) (i32.const 4)))
            (local.set $hdr (i32.add (local.get $hdr) (i32.const 16)))
            (br_if $done (i32.ge_u (local.get $i) (local.get $end)))
            (local.set $start (i32.add (local.get $i) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.get $parts))

  ;; @end

  ;; A view to walk the parts of `h` one at a time, without an array of them
  ;; (decision 0014): one 16-byte header whose bytes are `h`'s own, flagged
  ;; INLINE so that releasing it releases the header alone. Empty at first.
  (func (export "str_cursor") (param $h i32) (result i32)
    (local $c i32)
    (local.set $c (call $alloc (i32.const 16) (i32.const 0)))
    (i32.store (local.get $c) (i32.const 0))
    (i32.store offset=4 (local.get $c) (i32.const 0))
    (i32.store offset=8 (local.get $c) (i32.load offset=8 (local.get $h)))
    (i32.store offset=12 (local.get $c) (i32.or (i32.const 1) (global.get $INLINE)))
    (local.get $c))

;; @simd
  ;; The first index at or after `from`, below `len`, where the bytes at
  ;; `data` hold `byte`, or -1: sixteen bytes compared at once while sixteen
  ;; are left, then one at a time (decision 0016, technique 5).
  (func $find_byte (param $data i32) (param $from i32) (param $len i32) (param $byte i32) (result i32)
    (local $i i32) (local $splat v128) (local $m i32)
    (local.set $i (local.get $from))
    (local.set $splat (i8x16.splat (local.get $byte)))
    (block $wide
      (loop $next
        (br_if $wide (i32.gt_u (i32.add (local.get $i) (i32.const 16)) (local.get $len)))
        (local.set $m (i8x16.bitmask (i8x16.eq
          (v128.load align=1 (i32.add (local.get $data) (local.get $i))) (local.get $splat))))
        (if (local.get $m)
          (then (return (i32.add (local.get $i) (i32.ctz (local.get $m))))))
        (local.set $i (i32.add (local.get $i) (i32.const 16)))
        (br $next)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.eq (i32.load8_u (i32.add (local.get $data) (local.get $i))) (local.get $byte))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.const -1))

  ;; @scalar
  ;; The first index at or after `from`, below `len`, where the bytes at
  ;; `data` hold `byte`, or -1: one byte at a time.
  (func $find_byte (param $data i32) (param $from i32) (param $len i32) (param $byte i32) (result i32)
    (local $i i32)
    (local.set $i (local.get $from))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (if (i32.eq (i32.load8_u (i32.add (local.get $data) (local.get $i))) (local.get $byte))
          (then (return (local.get $i))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.const -1))

  ;; @end

  ;; `str_next_part` with an empty separator: points the view `c` at the
  ;; character of `h` at `from`, its lead byte and its continuation bytes, and
  ;; gives where the next one starts, or -1 after the last. A function of its
  ;; own, small enough for the engine to inline into the loop (decision 0016).
  (func (export "str_next_char") (param $h i32) (param $separator i32) (param $c i32) (param $from i32) (result i32)
    (local $len i32) (local $data i32) (local $end i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $end (i32.add (local.get $from) (i32.const 1)))
    (block $whole
      (loop $more
        (br_if $whole (i32.ge_u (local.get $end) (local.get $len)))
        (br_if $whole
          (i32.ne
            (i32.and (i32.load8_u (i32.add (local.get $data) (local.get $end))) (i32.const 192))
            (i32.const 128)))
        (local.set $end (i32.add (local.get $end) (i32.const 1)))
        (br $more)))
    (i32.store (local.get $c) (i32.sub (local.get $end) (local.get $from)))
    (i32.store offset=4 (local.get $c) (i32.sub (local.get $end) (local.get $from)))
    (i32.store offset=8 (local.get $c) (i32.add (local.get $data) (local.get $from)))
    (select (local.get $end) (i32.const -1) (i32.lt_u (local.get $end) (local.get $len))))

  ;; Points the view `c` at the part of `h` from `from` to the next
  ;; `separator`, or to the end; gives where the next part starts, or -1 when
  ;; this one is the last. A separator of one byte, the usual case, is looked
  ;; for by `$find_byte`. An empty separator gives the characters one by one, as
  ;; `split("")` does: a lead byte and its continuation bytes (F207).
  (func (export "str_next_part") (param $h i32) (param $separator i32) (param $c i32) (param $from i32) (result i32)
    (local $len i32) (local $data i32) (local $k i32) (local $at i32) (local $end i32) (local $next i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $k (i32.load (local.get $separator)))
    (local.set $at (i32.const -1))
    (if (i32.eqz (local.get $k))
      (then
        (local.set $end (i32.add (local.get $from) (i32.const 1)))
        (block $whole
          (loop $more
            (br_if $whole (i32.ge_u (local.get $end) (local.get $len)))
            (br_if $whole
              (i32.ne
                (i32.and (i32.load8_u (i32.add (local.get $data) (local.get $end))) (i32.const 192))
                (i32.const 128)))
            (local.set $end (i32.add (local.get $end) (i32.const 1)))
            (br $more)))
        (i32.store (local.get $c) (i32.sub (local.get $end) (local.get $from)))
        (i32.store offset=4 (local.get $c) (i32.sub (local.get $end) (local.get $from)))
        (i32.store offset=8 (local.get $c) (i32.add (local.get $data) (local.get $from)))
        (return (select (local.get $end) (i32.const -1) (i32.lt_u (local.get $end) (local.get $len))))))
    (if (i32.eq (local.get $k) (i32.const 1))
      (then
        (local.set $at (call $find_byte (local.get $data) (local.get $from) (local.get $len)
          (i32.load8_u (i32.load offset=8 (local.get $separator))))))
      (else (local.set $at (call $str_index_of (local.get $h) (local.get $separator) (local.get $from)))))
    (if (i32.lt_s (local.get $at) (i32.const 0))
      (then
        (local.set $end (local.get $len))
        (local.set $next (i32.const -1)))
      (else
        (local.set $end (local.get $at))
        (local.set $next (i32.add (local.get $at) (local.get $k)))))
    (i32.store (local.get $c) (i32.sub (local.get $end) (local.get $from)))
    (i32.store offset=4 (local.get $c) (i32.sub (local.get $end) (local.get $from)))
    (i32.store offset=8 (local.get $c) (i32.add (local.get $data) (local.get $from)))
    (local.get $next))

  ;; The decimal number `h` writes, as `parseF64` reads it: a sign or none,
  ;; digits with at most one point and at least one digit, then `e` or `E`, a
  ;; sign or none and digits; NaN for any other text, which no text accepted
  ;; can write. Correctly rounded, as JavaScript's `Number`: exactly here
  ;; when the digits fit in 53 bits and the power of ten is at most 22, one
  ;; operation on two exact values (Clinger, 1990); by the host's `Number`
  ;; otherwise, on the text this has checked.
  (func $str_parse_float (export "str_parse_float") (param $h i32) (result f64)
    (local $len i32) (local $data i32) (local $i i32) (local $c i32) (local $d i32)
    (local $negative i32) (local $m i64) (local $seen i32) (local $dropped i32)
    (local $point i32) (local $exp i32) (local $e i32) (local $eneg i32) (local $edigits i32)
    (local $x f64) (local $p f64) (local $k i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (if (i32.lt_u (local.get $i) (local.get $len))
      (then
        (local.set $c (i32.load8_u (local.get $data)))
        (if (i32.or (i32.eq (local.get $c) (i32.const 43)) (i32.eq (local.get $c) (i32.const 45)))
          (then
            (local.set $negative (i32.eq (local.get $c) (i32.const 45)))
            (local.set $i (i32.const 1))))))
    ;; The mantissa: up to 18 significant digits kept exactly, the others
    ;; only noted, as a change of the exponent before the point.
    (block $mantissa
      (loop $next
        (br_if $mantissa (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $c (i32.load8_u (i32.add (local.get $data) (local.get $i))))
        (if (i32.eq (local.get $c) (i32.const 46))
          (then
            (if (local.get $point) (then (return (f64.const nan))))
            (local.set $point (i32.const 1))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next)))
        (local.set $d (i32.sub (local.get $c) (i32.const 48)))
        (br_if $mantissa (i32.gt_u (local.get $d) (i32.const 9)))
        (local.set $seen (i32.const 1))
        (if (i64.lt_u (local.get $m) (i64.const 100000000000000000))
          (then
            (local.set $m (i64.add (i64.mul (local.get $m) (i64.const 10)) (i64.extend_i32_u (local.get $d))))
            (if (local.get $point) (then (local.set $exp (i32.sub (local.get $exp) (i32.const 1))))))
          (else
            (if (local.get $d) (then (local.set $dropped (i32.const 1))))
            (if (i32.eqz (local.get $point)) (then (local.set $exp (i32.add (local.get $exp) (i32.const 1)))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (if (i32.eqz (local.get $seen)) (then (return (f64.const nan))))
    ;; The exponent.
    (if (i32.lt_u (local.get $i) (local.get $len))
      (then
        (local.set $c (i32.load8_u (i32.add (local.get $data) (local.get $i))))
        (if (i32.eqz (i32.or (i32.eq (local.get $c) (i32.const 101)) (i32.eq (local.get $c) (i32.const 69))))
          (then (return (f64.const nan))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (if (i32.lt_u (local.get $i) (local.get $len))
          (then
            (local.set $c (i32.load8_u (i32.add (local.get $data) (local.get $i))))
            (if (i32.or (i32.eq (local.get $c) (i32.const 43)) (i32.eq (local.get $c) (i32.const 45)))
              (then
                (local.set $eneg (i32.eq (local.get $c) (i32.const 45)))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))))))
        (block $exponent
          (loop $next
            (br_if $exponent (i32.ge_u (local.get $i) (local.get $len)))
            (local.set $d (i32.sub (i32.load8_u (i32.add (local.get $data) (local.get $i))) (i32.const 48)))
            (if (i32.gt_u (local.get $d) (i32.const 9)) (then (return (f64.const nan))))
            (if (i32.lt_u (local.get $e) (i32.const 100000))
              (then (local.set $e (i32.add (i32.mul (local.get $e) (i32.const 10)) (local.get $d)))))
            (local.set $edigits (i32.const 1))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next)))
        (if (i32.eqz (local.get $edigits)) (then (return (f64.const nan))))
        (local.set $exp (i32.add (local.get $exp)
          (select (i32.sub (i32.const 0) (local.get $e)) (local.get $e) (local.get $eneg))))))
    (if (i64.eqz (local.get $m))
      (then (return (select (f64.const -0) (f64.const 0) (local.get $negative)))))
    ;; Exact here: the digits and the power of ten are both exact, and one
    ;; operation on them rounds once, as IEEE 754 does.
    (if (i32.and
          (i32.and (i32.eqz (local.get $dropped)) (i64.le_u (local.get $m) (i64.const 9007199254740992)))
          (i32.and (i32.ge_s (local.get $exp) (i32.const -22)) (i32.le_s (local.get $exp) (i32.const 22))))
      (then
        (local.set $x (f64.convert_i64_u (local.get $m)))
        (local.set $p (f64.const 1))
        (local.set $k (select (i32.sub (i32.const 0) (local.get $exp)) (local.get $exp)
          (i32.lt_s (local.get $exp) (i32.const 0))))
        (block $done
          (loop $next
            (br_if $done (i32.eqz (local.get $k)))
            (local.set $p (f64.mul (local.get $p) (f64.const 10)))
            (local.set $k (i32.sub (local.get $k) (i32.const 1)))
            (br $next)))
        (local.set $x (select (f64.div (local.get $x) (local.get $p)) (f64.mul (local.get $x) (local.get $p))
          (i32.lt_s (local.get $exp) (i32.const 0))))
        (return (select (f64.neg (local.get $x)) (local.get $x) (local.get $negative)))))
    (call $float_parse (local.get $data) (local.get $len)))

  ;; Part `c` of an array of views: a header for the `len` bytes at `at`,
  ;; and its handle.
  (func $view (param $block i32) (param $headers i32) (param $c i32) (param $at i32) (param $len i32)
    (local $hdr i32)
    (local.set $hdr (i32.add (local.get $headers) (i32.shl (local.get $c) (i32.const 4))))
    (i32.store (local.get $hdr) (local.get $len))
    (i32.store offset=4 (local.get $hdr) (local.get $len))
    (i32.store offset=8 (local.get $hdr) (local.get $at))
    (i32.store offset=12 (local.get $hdr) (i32.or (i32.const 1) (global.get $INLINE)))
    (i32.store (i32.add (local.get $block) (i32.shl (local.get $c) (i32.const 2))) (local.get $hdr)))

  ;; The strings of an array, with `separator` between each two.
  (func (export "arr_join") (param $parts i32) (param $separator i32) (result i32)
    (local $out i32) (local $i i32) (local $s i32)
    (local.set $out (call $buf_new (i32.const 0) (i32.const 1) (i32.const 0)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (i32.load (local.get $parts))))
        (if (local.get $i)
          (then (call $str_add (local.get $out) (i32.load offset=8 (local.get $separator))
            (i32.load (local.get $separator)))))
        (local.set $s (i32.load (i32.add (i32.load offset=8 (local.get $parts)) (i32.shl (local.get $i) (i32.const 2)))))
        (call $str_add (local.get $out) (i32.load offset=8 (local.get $s)) (i32.load (local.get $s)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.get $out))

  ;; Arrays, by column: a buffer of elements of `size` bytes, each column of
  ;; an array of structures on its own. A column of buffers (DEEP) owns them:
  ;; a new column gets copies.

  ;; The size of an element of `h`, in bytes.
  (func $element_size (param $h i32) (result i32)
    (i32.and (i32.load offset=12 (local.get $h)) (i32.const 0xFF)))

  ;; Each buffer of a new DEEP column replaced by a copy of it.
  (func $own_copies (param $h i32)
    (local $i i32) (local $at i32)
    (if (i32.eqz (i32.and (i32.load offset=12 (local.get $h)) (global.get $DEEP))) (then (return)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (i32.load (local.get $h))))
        (local.set $at (i32.add (i32.load offset=8 (local.get $h)) (i32.shl (local.get $i) (i32.const 2))))
        (i32.store (local.get $at) (call $buf_clone (i32.load (local.get $at)) (i32.const 0)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next))))

  ;; An index of an array made valid: negative from the end, then clamped.
  (func $clamp_index (param $len i32) (param $i i32) (result i32)
    (if (i32.lt_s (local.get $i) (i32.const 0))
      (then (local.set $i (i32.add (local.get $i) (local.get $len)))))
    (if (i32.lt_s (local.get $i) (i32.const 0)) (then (local.set $i (i32.const 0))))
    (if (i32.gt_s (local.get $i) (local.get $len)) (then (local.set $i (local.get $len))))
    (local.get $i))

  ;; A new column with the elements from `start` to `end`.
  (func (export "arr_slice") (param $h i32) (param $start i32) (param $end i32) (result i32)
    (local $len i32) (local $es i32) (local $n i32) (local $out i32)
    (local.set $len (i32.load (local.get $h)))
    (local.set $es (call $element_size (local.get $h)))
    (local.set $start (call $clamp_index (local.get $len) (local.get $start)))
    (local.set $end (call $clamp_index (local.get $len) (local.get $end)))
    (if (i32.lt_s (local.get $end) (local.get $start)) (then (local.set $end (local.get $start))))
    (local.set $n (i32.sub (local.get $end) (local.get $start)))
    (local.set $out (call $buf_new (local.get $n) (i32.load offset=12 (local.get $h)) (i32.const 0)))
    (if (local.get $n)
      (then (memory.copy (i32.load offset=8 (local.get $out))
        (i32.add (i32.load offset=8 (local.get $h)) (i32.mul (local.get $start) (local.get $es)))
        (i32.mul (local.get $n) (local.get $es)))))
    (i32.store (local.get $out) (local.get $n))
    (call $own_copies (local.get $out))
    (local.get $out))

  ;; A new column with the elements of `a`, then those of `b`.
  (func (export "arr_concat") (param $a i32) (param $b i32) (result i32)
    (local $la i32) (local $lb i32) (local $es i32) (local $out i32)
    (local.set $la (i32.load (local.get $a)))
    (local.set $lb (i32.load (local.get $b)))
    (local.set $es (call $element_size (local.get $a)))
    (local.set $out (call $buf_new (i32.add (local.get $la) (local.get $lb))
      (i32.load offset=12 (local.get $a)) (i32.const 0)))
    (if (local.get $la)
      (then (memory.copy (i32.load offset=8 (local.get $out)) (i32.load offset=8 (local.get $a))
        (i32.mul (local.get $la) (local.get $es)))))
    (if (local.get $lb)
      (then (memory.copy
        (i32.add (i32.load offset=8 (local.get $out)) (i32.mul (local.get $la) (local.get $es)))
        (i32.load offset=8 (local.get $b)) (i32.mul (local.get $lb) (local.get $es)))))
    (i32.store (local.get $out) (i32.add (local.get $la) (local.get $lb)))
    (call $own_copies (local.get $out))
    (local.get $out))

  ;; Swaps the elements at `i` and `j` of `h`, of `es` bytes: 1, 4 or 8.
  (func $swap (param $h i32) (param $i i32) (param $j i32) (param $es i32)
    (local $a i32) (local $b i32) (local $t i64)
    (local.set $a (i32.add (i32.load offset=8 (local.get $h)) (i32.mul (local.get $i) (local.get $es))))
    (local.set $b (i32.add (i32.load offset=8 (local.get $h)) (i32.mul (local.get $j) (local.get $es))))
    (if (i32.eq (local.get $es) (i32.const 8))
      (then
        (local.set $t (i64.load (local.get $a)))
        (i64.store (local.get $a) (i64.load (local.get $b)))
        (i64.store (local.get $b) (local.get $t))
        (return)))
    (if (i32.eq (local.get $es) (i32.const 4))
      (then
        (local.set $t (i64.extend_i32_u (i32.load (local.get $a))))
        (i32.store (local.get $a) (i32.load (local.get $b)))
        (i32.store (local.get $b) (i32.wrap_i64 (local.get $t)))
        (return)))
    ;; An `i16` or a `u16` (decision 0024).
    (if (i32.eq (local.get $es) (i32.const 2))
      (then
        (local.set $t (i64.extend_i32_u (i32.load16_u (local.get $a))))
        (i32.store16 (local.get $a) (i32.load16_u (local.get $b)))
        (i32.store16 (local.get $b) (i32.wrap_i64 (local.get $t)))
        (return)))
    (local.set $t (i64.extend_i32_u (i32.load8_u (local.get $a))))
    (i32.store8 (local.get $a) (i32.load8_u (local.get $b)))
    (i32.store8 (local.get $b) (i32.wrap_i64 (local.get $t))))

  ;; Keeps, in place and in order, the elements of `h` whose flag in `flags`,
  ;; an array of booleans as long, is set; releases the buffers among the
  ;; others when `h` owns them; shortens `h` to what it kept.
  (func (export "arr_keep") (param $h i32) (param $flags i32)
    (local $n i32) (local $i i32) (local $w i32) (local $es i32) (local $data i32)
    (local $f i32) (local $deep i32)
    (local.set $n (i32.load (local.get $h)))
    (local.set $es (call $element_size (local.get $h)))
    (local.set $deep (i32.and (i32.load offset=12 (local.get $h)) (global.get $DEEP)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $f (i32.load offset=8 (local.get $flags)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (if (i32.load (i32.add (local.get $f) (i32.shl (local.get $i) (i32.const 2))))
          (then
            (if (i32.ne (local.get $w) (local.get $i))
              (then (memory.copy
                (i32.add (local.get $data) (i32.mul (local.get $w) (local.get $es)))
                (i32.add (local.get $data) (i32.mul (local.get $i) (local.get $es)))
                (local.get $es))))
            (local.set $w (i32.add (local.get $w) (i32.const 1))))
          (else
            (if (local.get $deep)
              (then (call $buf_release
                (i32.load (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2))))
                (i32.const 0))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.store (local.get $h) (local.get $w)))

  ;; Reverses the elements of `h` in place.
  (func (export "arr_reverse") (param $h i32)
    (local $i i32) (local $j i32) (local $es i32)
    (local.set $es (call $element_size (local.get $h)))
    (local.set $j (i32.sub (i32.load (local.get $h)) (i32.const 1)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_s (local.get $i) (local.get $j)))
        (call $swap (local.get $h) (local.get $i) (local.get $j) (local.get $es))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (local.set $j (i32.sub (local.get $j) (i32.const 1)))
        (br $next))))

  ;; Sorting. Each number becomes a key, an unsigned integer in the same
  ;; order; the keys are sorted, then turned back into numbers. The order is
  ;; JavaScript's for typed arrays: -0 before +0, and every NaN last, whatever
  ;; its sign; a NaN comes back as the canonical one, as WebAssembly does not
  ;; fix the bits of a NaN either.

  ;; Decision 0089. The first element, taken already, goes: its place is
  ;; left empty. The elements move down over the empty places only when no
  ;; room is left at the end and these are a quarter of them, so that each
  ;; moves a few times on average.
  (func (export "arr_shift") (param $h i32)
    (local $shape i32) (local $len i32) (local $cap i32)
    (local.set $shape (i32.add (i32.load offset=12 (local.get $h)) (i32.const 0x10000)))
    (local.set $len (i32.sub (i32.load (local.get $h)) (i32.const 1)))
    (local.set $cap (i32.sub (i32.load offset=4 (local.get $h)) (i32.const 1)))
    (i32.store (local.get $h) (local.get $len))
    (i32.store offset=4 (local.get $h) (local.get $cap))
    (i32.store offset=8 (local.get $h) (i32.add (i32.load offset=8 (local.get $h))
      (i32.and (local.get $shape) (i32.const 0xFF))))
    (i32.store offset=12 (local.get $h) (local.get $shape))
    (if (i32.or
          (i32.ge_u (local.get $shape) (i32.const 0xFFFF0000))
          (i32.and (i32.eq (local.get $cap) (local.get $len))
            (i32.ge_u (i32.shr_u (local.get $shape) (i32.const 14)) (local.get $len))))
      (then (call $arr_slide (local.get $h) (i32.const 0)))))

  ;; Moves the elements of `h` within its block, to leave `empty` places
  ;; before them.
  (func $arr_slide (param $h i32) (param $empty i32)
    (local $shape i32) (local $block i32) (local $size i32)
    (local.set $shape (i32.load offset=12 (local.get $h)))
    (local.set $size (i32.and (local.get $shape) (i32.const 0xFF)))
    (local.set $block (i32.add (call $block (local.get $h))
      (i32.mul (local.get $empty) (local.get $size))))
    (memory.copy (local.get $block) (i32.load offset=8 (local.get $h))
      (i32.mul (i32.load (local.get $h)) (local.get $size)))
    (i32.store offset=8 (local.get $h) (local.get $block))
    (i32.store offset=4 (local.get $h) (i32.sub
      (i32.add (i32.load offset=4 (local.get $h)) (i32.shr_u (local.get $shape) (i32.const 16)))
      (local.get $empty)))
    (i32.store offset=12 (local.get $h) (i32.or
      (i32.and (local.get $shape) (i32.const 0xFFFF))
      (i32.shl (local.get $empty) (i32.const 16)))))

  ;; The last element, one there is, goes first, into an empty place before
  ;; the others; with none, they all move once to leave there the room there
  ;; is. Its own place, at the end, is room for the next.
  (func (export "arr_front") (param $h i32)
    (local $size i32) (local $data i32) (local $room i32)
    (local.set $size (i32.and (i32.load offset=12 (local.get $h)) (i32.const 0xFF)))
    (if (i32.lt_u (i32.load offset=12 (local.get $h)) (i32.const 0x10000))
      (then
        (call $buf_reserve (local.get $h) (i32.const 1) (local.get $size) (i32.const 0))
        (local.set $room (i32.sub (i32.load offset=4 (local.get $h)) (i32.load (local.get $h))))
        (call $arr_slide (local.get $h)
          (select (local.get $room) (i32.const 0xFFFF)
            (i32.lt_u (local.get $room) (i32.const 0xFFFF))))))
    (local.set $data (i32.sub (i32.load offset=8 (local.get $h)) (local.get $size)))
    (local.set $room
      (i32.add (local.get $data) (i32.mul (i32.load (local.get $h)) (local.get $size))))
    ;; Four bytes by a load: a copy that short costs an engine a call.
    (if (i32.eq (local.get $size) (i32.const 4))
      (then (i32.store (local.get $data) (i32.load (local.get $room))))
      (else (memory.copy (local.get $data) (local.get $room) (local.get $size))))
    (i32.store offset=4 (local.get $h) (i32.add (i32.load offset=4 (local.get $h)) (i32.const 1)))
    (i32.store offset=8 (local.get $h) (local.get $data))
    (i32.store offset=12 (local.get $h)
      (i32.sub (i32.load offset=12 (local.get $h)) (i32.const 0x10000))))

  ;; The key of a 32-bit number: the sign bit flipped for an integer; for a
  ;; float, every bit flipped when it is negative, else the sign bit, and the
  ;; largest key for a NaN.
  (func $key32 (param $x i32) (param $float i32) (result i32)
    (if (i32.eqz (local.get $float))
      (then (return (i32.xor (local.get $x) (i32.const 0x80000000)))))
    (if (i32.gt_u (i32.and (local.get $x) (i32.const 0x7fffffff)) (i32.const 0x7f800000))
      (then (return (i32.const -1))))
    (if (result i32) (i32.lt_s (local.get $x) (i32.const 0))
      (then (i32.xor (local.get $x) (i32.const -1)))
      (else (i32.xor (local.get $x) (i32.const 0x80000000)))))

  (func $unkey32 (param $k i32) (param $float i32) (result i32)
    (if (i32.eqz (local.get $float))
      (then (return (i32.xor (local.get $k) (i32.const 0x80000000)))))
    (if (i32.eq (local.get $k) (i32.const -1))
      (then (return (i32.const 0x7fc00000))))
    ;; The sign bit set: the number was positive.
    (if (result i32) (i32.lt_s (local.get $k) (i32.const 0))
      (then (i32.xor (local.get $k) (i32.const 0x80000000)))
      (else (i32.xor (local.get $k) (i32.const -1)))))

  (func $key64 (param $x i64) (param $float i32) (result i64)
    (if (i32.eqz (local.get $float))
      (then (return (i64.xor (local.get $x) (i64.const 0x8000000000000000)))))
    (if (i64.gt_u (i64.and (local.get $x) (i64.const 0x7fffffffffffffff))
          (i64.const 0x7ff0000000000000))
      (then (return (i64.const -1))))
    (if (result i64) (i64.lt_s (local.get $x) (i64.const 0))
      (then (i64.xor (local.get $x) (i64.const -1)))
      (else (i64.xor (local.get $x) (i64.const 0x8000000000000000)))))

  (func $unkey64 (param $k i64) (param $float i32) (result i64)
    (if (i32.eqz (local.get $float))
      (then (return (i64.xor (local.get $k) (i64.const 0x8000000000000000)))))
    (if (i64.eq (local.get $k) (i64.const -1))
      (then (return (i64.const 0x7ff8000000000000))))
    (if (result i64) (i64.lt_s (local.get $k) (i64.const 0))
      (then (i64.xor (local.get $k) (i64.const 0x8000000000000000)))
      (else (i64.xor (local.get $k) (i64.const -1)))))

  ;; Insertion sort of the `n` keys at `data`: for a few keys, where counting
  ;; costs more than it saves.
  (func $insert32 (param $data i32) (param $n i32)
    (local $i i32) (local $at i32) (local $k i32) (local $prev i32)
    (local.set $i (i32.const 1))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $at (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2))))
        (local.set $k (i32.load (local.get $at)))
        (block $placed
          (loop $shift
            (br_if $placed (i32.eq (local.get $at) (local.get $data)))
            (local.set $prev (i32.load (i32.sub (local.get $at) (i32.const 4))))
            (br_if $placed (i32.le_u (local.get $prev) (local.get $k)))
            (i32.store (local.get $at) (local.get $prev))
            (local.set $at (i32.sub (local.get $at) (i32.const 4)))
            (br $shift)))
        (i32.store (local.get $at) (local.get $k))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next))))

  (func $insert64 (param $data i32) (param $n i32)
    (local $i i32) (local $at i32) (local $k i64) (local $prev i64)
    (local.set $i (i32.const 1))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $at (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 3))))
        (local.set $k (i64.load (local.get $at)))
        (block $placed
          (loop $shift
            (br_if $placed (i32.eq (local.get $at) (local.get $data)))
            (local.set $prev (i64.load (i32.sub (local.get $at) (i32.const 8))))
            (br_if $placed (i64.le_u (local.get $prev) (local.get $k)))
            (i64.store (local.get $at) (local.get $prev))
            (local.set $at (i32.sub (local.get $at) (i32.const 8)))
            (br $shift)))
        (i64.store (local.get $at) (local.get $k))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next))))

  ;; LSD radix sort of the `n` keys at `data`, 3 digits of 11 bits, through a
  ;; scratch block as large, plus 3 tables of 2048 counts. A digit that is
  ;; the same in every key, as the high bits of small numbers, is skipped.
  (func $radix32 (param $data i32) (param $n i32)
    (local $block i32) (local $counts i32) (local $src i32) (local $dst i32)
    (local $i i32) (local $d i32) (local $b i32) (local $at i32) (local $sum i32) (local $c i32)
    (local $shift i32) (local $k i32) (local $bytes i32)
    (local.set $bytes (call $bytes (local.get $n) (i32.const 4) (i32.const 0)))
    (local.set $block (call $alloc
      (i32.add (local.get $bytes) (i32.const 24576)) (i32.const 0)))
    (local.set $counts (i32.add (local.get $block) (local.get $bytes)))
    (memory.fill (local.get $counts) (i32.const 0) (i32.const 24576))
    ;; Every digit's counts, in one reading of the keys.
    (local.set $i (i32.const 0))
    (block $counted
      (loop $next
        (br_if $counted (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i32.load (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2)))))
        (local.set $d (i32.const 0))
        (block $digits
          (loop $digit
            (br_if $digits (i32.ge_u (local.get $d) (i32.const 3)))
            (local.set $at (i32.add
              (i32.add (local.get $counts) (i32.shl (local.get $d) (i32.const 13)))
              (i32.shl (i32.and (i32.shr_u (local.get $k) (i32.mul (local.get $d) (i32.const 11))) (i32.const 2047)) (i32.const 2))))
            (i32.store (local.get $at) (i32.add (i32.load (local.get $at)) (i32.const 1)))
            (local.set $d (i32.add (local.get $d) (i32.const 1)))
            (br $digit)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.set $src (local.get $data))
    (local.set $dst (local.get $block))
    (local.set $d (i32.const 0))
    (block $passes
      (loop $pass
        (br_if $passes (i32.ge_u (local.get $d) (i32.const 3)))
        (local.set $shift (i32.mul (local.get $d) (i32.const 11)))
        (local.set $counts (i32.add (local.get $block)
          (i32.add (local.get $bytes) (i32.shl (local.get $d) (i32.const 13)))))
        ;; Skipped when one bucket holds every key.
        (if (i32.ne (local.get $n)
              (i32.load (i32.add (local.get $counts)
                (i32.shl (i32.and (i32.shr_u (i32.load (local.get $src)) (local.get $shift)) (i32.const 2047)) (i32.const 2)))))
          (then
            ;; Where each bucket starts.
            (local.set $sum (i32.const 0))
            (local.set $b (i32.const 0))
            (block $starts
              (loop $start
                (br_if $starts (i32.ge_u (local.get $b) (i32.const 2048)))
                (local.set $at (i32.add (local.get $counts) (i32.shl (local.get $b) (i32.const 2))))
                (local.set $c (i32.load (local.get $at)))
                (i32.store (local.get $at) (local.get $sum))
                (local.set $sum (i32.add (local.get $sum) (local.get $c)))
                (local.set $b (i32.add (local.get $b) (i32.const 1)))
                (br $start)))
            ;; Each key to its bucket, in order: the sort is stable.
            (local.set $i (i32.const 0))
            (block $moved
              (loop $move
                (br_if $moved (i32.ge_u (local.get $i) (local.get $n)))
                (local.set $k (i32.load (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 2)))))
                (local.set $at (i32.add (local.get $counts)
                  (i32.shl (i32.and (i32.shr_u (local.get $k) (local.get $shift)) (i32.const 2047)) (i32.const 2))))
                (local.set $c (i32.load (local.get $at)))
                (i32.store (local.get $at) (i32.add (local.get $c) (i32.const 1)))
                (i32.store (i32.add (local.get $dst) (i32.shl (local.get $c) (i32.const 2))) (local.get $k))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br $move)))
            (local.set $c (local.get $src))
            (local.set $src (local.get $dst))
            (local.set $dst (local.get $c))))
        (local.set $d (i32.add (local.get $d) (i32.const 1)))
        (br $pass)))
    (if (i32.ne (local.get $src) (local.get $data))
      (then (memory.copy (local.get $data) (local.get $src) (local.get $bytes))))
    (call $release (local.get $block) (i32.const 0)))

  ;; LSD radix sort of the `n` keys at `data`, 6 digits of 11 bits, through a
  ;; scratch block as large, plus 6 tables of 2048 counts. A digit that is
  ;; the same in every key, as the high bits of small numbers, is skipped.
  (func $radix64 (param $data i32) (param $n i32)
    (local $block i32) (local $counts i32) (local $src i32) (local $dst i32)
    (local $i i32) (local $d i32) (local $b i32) (local $at i32) (local $sum i32) (local $c i32)
    (local $shift i32) (local $k i64) (local $bytes i32)
    (local.set $bytes (call $bytes (local.get $n) (i32.const 8) (i32.const 0)))
    (local.set $block (call $alloc
      (i32.add (local.get $bytes) (i32.const 49152)) (i32.const 0)))
    (local.set $counts (i32.add (local.get $block) (local.get $bytes)))
    (memory.fill (local.get $counts) (i32.const 0) (i32.const 49152))
    ;; Every digit's counts, in one reading of the keys.
    (local.set $i (i32.const 0))
    (block $counted
      (loop $next
        (br_if $counted (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i64.load (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 3)))))
        (local.set $d (i32.const 0))
        (block $digits
          (loop $digit
            (br_if $digits (i32.ge_u (local.get $d) (i32.const 6)))
            (local.set $at (i32.add
              (i32.add (local.get $counts) (i32.shl (local.get $d) (i32.const 13)))
              (i32.shl (i32.wrap_i64 (i64.and (i64.shr_u (local.get $k) (i64.extend_i32_u (i32.mul (local.get $d) (i32.const 11)))) (i64.const 2047))) (i32.const 2))))
            (i32.store (local.get $at) (i32.add (i32.load (local.get $at)) (i32.const 1)))
            (local.set $d (i32.add (local.get $d) (i32.const 1)))
            (br $digit)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.set $src (local.get $data))
    (local.set $dst (local.get $block))
    (local.set $d (i32.const 0))
    (block $passes
      (loop $pass
        (br_if $passes (i32.ge_u (local.get $d) (i32.const 6)))
        (local.set $shift (i32.mul (local.get $d) (i32.const 11)))
        (local.set $counts (i32.add (local.get $block)
          (i32.add (local.get $bytes) (i32.shl (local.get $d) (i32.const 13)))))
        ;; Skipped when one bucket holds every key.
        (if (i32.ne (local.get $n)
              (i32.load (i32.add (local.get $counts)
                (i32.shl (i32.wrap_i64 (i64.and (i64.shr_u (i64.load (local.get $src)) (i64.extend_i32_u (local.get $shift))) (i64.const 2047))) (i32.const 2)))))
          (then
            ;; Where each bucket starts.
            (local.set $sum (i32.const 0))
            (local.set $b (i32.const 0))
            (block $starts
              (loop $start
                (br_if $starts (i32.ge_u (local.get $b) (i32.const 2048)))
                (local.set $at (i32.add (local.get $counts) (i32.shl (local.get $b) (i32.const 2))))
                (local.set $c (i32.load (local.get $at)))
                (i32.store (local.get $at) (local.get $sum))
                (local.set $sum (i32.add (local.get $sum) (local.get $c)))
                (local.set $b (i32.add (local.get $b) (i32.const 1)))
                (br $start)))
            ;; Each key to its bucket, in order: the sort is stable.
            (local.set $i (i32.const 0))
            (block $moved
              (loop $move
                (br_if $moved (i32.ge_u (local.get $i) (local.get $n)))
                (local.set $k (i64.load (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 3)))))
                (local.set $at (i32.add (local.get $counts)
                  (i32.shl (i32.wrap_i64 (i64.and (i64.shr_u (local.get $k) (i64.extend_i32_u (local.get $shift))) (i64.const 2047))) (i32.const 2))))
                (local.set $c (i32.load (local.get $at)))
                (i32.store (local.get $at) (i32.add (local.get $c) (i32.const 1)))
                (i64.store (i32.add (local.get $dst) (i32.shl (local.get $c) (i32.const 3))) (local.get $k))
                (local.set $i (i32.add (local.get $i) (i32.const 1)))
                (br $move)))
            (local.set $c (local.get $src))
            (local.set $src (local.get $dst))
            (local.set $dst (local.get $c))))
        (local.set $d (i32.add (local.get $d) (i32.const 1)))
        (br $pass)))
    (if (i32.ne (local.get $src) (local.get $data))
      (then (memory.copy (local.get $data) (local.get $src) (local.get $bytes))))
    (call $release (local.get $block) (i32.const 0)))

  ;; Sorts the numbers of `h` in increasing order, in place. `kind`'s low two
  ;; bits are 0 for `i32`, 1 `i64`, 2 `f32`, 3 `f64`; 4 is added for an
  ;; unsigned integer, 8 for elements of one byte and 16 for two (decision
  ;; 0024, `Elem::sort_kind`). Below 64 numbers, an insertion sort; above, a
  ;; radix sort in a constant number of passes, time n.
  (func (export "arr_sort") (param $h i32) (param $kind i32)
    (local $n i32) (local $data i32) (local $float i32)
    (local.set $n (i32.load (local.get $h)))
    (if (i32.lt_u (local.get $n) (i32.const 2)) (then (return)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (if (i32.and (local.get $kind) (i32.const 24))
      (then (return (call $sort_narrow (local.get $data) (local.get $n) (local.get $kind)))))
    (local.set $float (i32.ge_u (i32.and (local.get $kind) (i32.const 3)) (i32.const 2)))
    ;; An unsigned integer turned signed in the same order, and back.
    (if (i32.and (local.get $kind) (i32.const 1))
      (then (call $sort64 (local.get $data) (local.get $n) (local.get $float)
        (if (result i64) (i32.and (local.get $kind) (i32.const 4))
          (then (i64.const 0x8000000000000000)) (else (i64.const 0)))))
      (else (call $sort32 (local.get $data) (local.get $n) (local.get $float)
        (if (result i32) (i32.and (local.get $kind) (i32.const 4))
          (then (i32.const 0x80000000)) (else (i32.const 0)))))))

  ;; The `n` numbers of 8 bytes at `data`, sorted in place: each made a key,
  ;; its bits first flipped by `flip`, the keys sorted, then made numbers.
  (func $sort64 (param $data i32) (param $n i32) (param $float i32) (param $flip i64)
    (local $i i32) (local $at i32)
    (block $keyed
      (loop $next
        (br_if $keyed (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $at (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 3))))
        (i64.store (local.get $at)
          (call $key64 (i64.xor (i64.load (local.get $at)) (local.get $flip)) (local.get $float)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (if (i32.lt_u (local.get $n) (i32.const 64))
      (then (call $insert64 (local.get $data) (local.get $n)))
      (else (call $radix64 (local.get $data) (local.get $n))))
    (local.set $i (i32.const 0))
    (block $back
      (loop $next
        (br_if $back (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $at (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 3))))
        (i64.store (local.get $at)
          (i64.xor (call $unkey64 (i64.load (local.get $at)) (local.get $float)) (local.get $flip)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next))))

  ;; The `n` numbers of 4 bytes at `data`, sorted in place, as `$sort64`.
  (func $sort32 (param $data i32) (param $n i32) (param $float i32) (param $flip i32)
    (local $i i32) (local $at i32)
    (block $keyed
      (loop $next
        (br_if $keyed (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $at (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2))))
        (i32.store (local.get $at)
          (call $key32 (i32.xor (i32.load (local.get $at)) (local.get $flip)) (local.get $float)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (if (i32.lt_u (local.get $n) (i32.const 64))
      (then (call $insert32 (local.get $data) (local.get $n)))
      (else (call $radix32 (local.get $data) (local.get $n))))
    (local.set $i (i32.const 0))
    (block $back
      (loop $next
        (br_if $back (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $at (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2))))
        (i32.store (local.get $at)
          (i32.xor (call $unkey32 (i32.load (local.get $at)) (local.get $float)) (local.get $flip)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next))))

  ;; The element `i` of one or two bytes at `data`, of `kind` (see
  ;; `arr_sort`), as an `i32` extended as its type reads it: signed or not,
  ;; every value compares as a signed `i32` in its own order.
  (func $narrow_at (param $data i32) (param $i i32) (param $kind i32) (result i32)
    (if (result i32) (i32.and (local.get $kind) (i32.const 8))
      (then (if (result i32) (i32.and (local.get $kind) (i32.const 4))
        (then (i32.load8_u (i32.add (local.get $data) (local.get $i))))
        (else (i32.load8_s (i32.add (local.get $data) (local.get $i))))))
      (else (if (result i32) (i32.and (local.get $kind) (i32.const 4))
        (then (i32.load16_u (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 1)))))
        (else (i32.load16_s (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 1)))))))))

  ;; Sorts `n` elements of one or two bytes: widened to `i32`s in a block of
  ;; their own, sorted there, then stored back at their width.
  (func $sort_narrow (param $data i32) (param $n i32) (param $kind i32)
    (local $wide i32) (local $i i32) (local $x i32)
    (local.set $wide (call $alloc (call $bytes (local.get $n) (i32.const 4) (i32.const 0)) (i32.const 0)))
    (block $widened
      (loop $next
        (br_if $widened (i32.ge_u (local.get $i) (local.get $n)))
        (i32.store (i32.add (local.get $wide) (i32.shl (local.get $i) (i32.const 2)))
          (call $narrow_at (local.get $data) (local.get $i) (local.get $kind)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (call $sort32 (local.get $wide) (local.get $n) (i32.const 0) (i32.const 0))
    (local.set $i (i32.const 0))
    (block $back
      (loop $next
        (br_if $back (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $x (i32.load (i32.add (local.get $wide) (i32.shl (local.get $i) (i32.const 2)))))
        (if (i32.and (local.get $kind) (i32.const 8))
          (then (i32.store8 (i32.add (local.get $data) (local.get $i)) (local.get $x)))
          (else (i32.store16 (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 1))) (local.get $x))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (call $release (local.get $wide) (i32.const 0)))

  ;; `sortBy`: the indices of the keys of `h` in order, a new array of `i32`.
  ;; `kind` is that of `arr_sort`, or 32 for strings. Numbers
  ;; become keys of 64 bits in the order of `sort()`, every bit flipped when
  ;; `desc`, then a radix sort carries their indices: equal keys keep their
  ;; order either way. Strings are merged by their bytes, UTF-8, the order of
  ;; their code points.
  (func (export "arr_sort_index") (param $h i32) (param $kind i32) (param $desc i32) (result i32)
    (local $n i32) (local $out i32) (local $idx i32) (local $i i32)
    (local.set $n (i32.load (local.get $h)))
    (local.set $out (call $buf_new (local.get $n) (i32.const 4) (i32.const 0)))
    (i32.store (local.get $out) (local.get $n))
    (local.set $idx (i32.load offset=8 (local.get $out)))
    (block $filled
      (loop $next
        (br_if $filled (i32.ge_u (local.get $i) (local.get $n)))
        (i32.store (i32.add (local.get $idx) (i32.shl (local.get $i) (i32.const 2))) (local.get $i))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (if (i32.lt_u (local.get $n) (i32.const 2)) (then (return (local.get $out))))
    (if (i32.eq (local.get $kind) (i32.const 32))
      (then (call $merge_strings (i32.load offset=8 (local.get $h)) (local.get $idx) (local.get $n) (local.get $desc)))
      (else (call $radix_index (i32.load offset=8 (local.get $h)) (local.get $idx) (local.get $n) (local.get $kind) (local.get $desc))))
    (local.get $out))

;; The key of the number at `i` of `data`, of the `kind` of `arr_sort`: an
  ;; unsigned integer of 64 bits in the same order.
  (func $sort_key (param $data i32) (param $i i32) (param $kind i32) (result i64)
    (local $float i32)
    (if (i32.and (local.get $kind) (i32.const 24))
      (then (return (i64.extend_i32_u (call $key32
        (call $narrow_at (local.get $data) (local.get $i) (local.get $kind)) (i32.const 0))))))
    (local.set $float (i32.ge_u (i32.and (local.get $kind) (i32.const 3)) (i32.const 2)))
    (if (result i64) (i32.and (local.get $kind) (i32.const 1))
      (then (call $key64
        (i64.xor
          (i64.load (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 3))))
          (if (result i64) (i32.and (local.get $kind) (i32.const 4))
            (then (i64.const 0x8000000000000000)) (else (i64.const 0))))
        (local.get $float)))
      (else (i64.extend_i32_u (call $key32
        (i32.xor
          (i32.load (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2))))
          (if (result i32) (i32.and (local.get $kind) (i32.const 4))
            (then (i32.const 0x80000000)) (else (i32.const 0))))
        (local.get $float))))))

  ;; Radix sort of the keys of `data`, carrying the indices at `idx`: 8 digits
  ;; of 8 bits, a digit the same in every key skipped. Below 64, an insertion
  ;; sort. Stable: equal keys keep the order of their indices.
  (func $radix_index (param $data i32) (param $idx i32) (param $n i32) (param $kind i32) (param $desc i32)
    (local $block i32) (local $keys i32) (local $keys2 i32) (local $idx2 i32) (local $counts i32)
    (local $i i32) (local $j i32) (local $d i32) (local $b i32) (local $at i32) (local $sum i32) (local $c i32)
    (local $k i64) (local $x i32) (local $shift i64) (local $t i32) (local $flip i64)
    (local.set $flip (if (result i64) (local.get $desc) (then (i64.const -1)) (else (i64.const 0))))
    ;; keys, keys2: n * 8 bytes each; idx2: n * 4; counts: 8 tables of 256.
    (local.set $block (call $alloc
      (i32.add (call $bytes (local.get $n) (i32.const 20) (i32.const 0)) (i32.const 8192)) (i32.const 0)))
    (local.set $keys (local.get $block))
    (local.set $keys2 (i32.add (local.get $keys) (i32.shl (local.get $n) (i32.const 3))))
    (local.set $idx2 (i32.add (local.get $keys2) (i32.shl (local.get $n) (i32.const 3))))
    (local.set $counts (i32.add (local.get $idx2) (i32.shl (local.get $n) (i32.const 2))))
    (memory.fill (local.get $counts) (i32.const 0) (i32.const 8192))
    (local.set $i (i32.const 0))
    (block $keyed
      (loop $next
        (br_if $keyed (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $k (i64.xor (call $sort_key (local.get $data) (local.get $i) (local.get $kind)) (local.get $flip)))
        (i64.store (i32.add (local.get $keys) (i32.shl (local.get $i) (i32.const 3))) (local.get $k))
        (local.set $d (i32.const 0))
        (block $digits
          (loop $digit
            (br_if $digits (i32.ge_u (local.get $d) (i32.const 8)))
            (local.set $at (i32.add
              (i32.add (local.get $counts) (i32.shl (local.get $d) (i32.const 10)))
              (i32.shl (i32.wrap_i64 (i64.and
                (i64.shr_u (local.get $k) (i64.extend_i32_u (i32.shl (local.get $d) (i32.const 3))))
                (i64.const 255))) (i32.const 2))))
            (i32.store (local.get $at) (i32.add (i32.load (local.get $at)) (i32.const 1)))
            (local.set $d (i32.add (local.get $d) (i32.const 1)))
            (br $digit)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (if (i32.lt_u (local.get $n) (i32.const 64))
      (then
        ;; Insertion sort of the pairs: a key moves past greater keys only.
        (local.set $i (i32.const 1))
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
            (local.set $k (i64.load (i32.add (local.get $keys) (i32.shl (local.get $i) (i32.const 3)))))
            (local.set $x (i32.load (i32.add (local.get $idx) (i32.shl (local.get $i) (i32.const 2)))))
            (local.set $j (local.get $i))
            (block $placed
              (loop $shift_up
                (br_if $placed (i32.eqz (local.get $j)))
                (br_if $placed (i64.le_u
                  (i64.load (i32.add (local.get $keys) (i32.shl (i32.sub (local.get $j) (i32.const 1)) (i32.const 3))))
                  (local.get $k)))
                (i64.store (i32.add (local.get $keys) (i32.shl (local.get $j) (i32.const 3)))
                  (i64.load (i32.add (local.get $keys) (i32.shl (i32.sub (local.get $j) (i32.const 1)) (i32.const 3)))))
                (i32.store (i32.add (local.get $idx) (i32.shl (local.get $j) (i32.const 2)))
                  (i32.load (i32.add (local.get $idx) (i32.shl (i32.sub (local.get $j) (i32.const 1)) (i32.const 2)))))
                (local.set $j (i32.sub (local.get $j) (i32.const 1)))
                (br $shift_up)))
            (i64.store (i32.add (local.get $keys) (i32.shl (local.get $j) (i32.const 3))) (local.get $k))
            (i32.store (i32.add (local.get $idx) (i32.shl (local.get $j) (i32.const 2))) (local.get $x))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next))))
      (else
        (local.set $d (i32.const 0))
        (block $passes
          (loop $pass
            (br_if $passes (i32.ge_u (local.get $d) (i32.const 8)))
            (local.set $shift (i64.extend_i32_u (i32.shl (local.get $d) (i32.const 3))))
            (local.set $c (i32.add (local.get $counts) (i32.shl (local.get $d) (i32.const 10))))
            ;; Skipped when one bucket holds every key.
            (if (i32.ne (local.get $n)
                  (i32.load (i32.add (local.get $c)
                    (i32.shl (i32.wrap_i64 (i64.and (i64.shr_u (i64.load (local.get $keys)) (local.get $shift)) (i64.const 255))) (i32.const 2)))))
              (then
                (local.set $sum (i32.const 0))
                (local.set $b (i32.const 0))
                (block $starts
                  (loop $start
                    (br_if $starts (i32.ge_u (local.get $b) (i32.const 256)))
                    (local.set $at (i32.add (local.get $c) (i32.shl (local.get $b) (i32.const 2))))
                    (local.set $t (i32.load (local.get $at)))
                    (i32.store (local.get $at) (local.get $sum))
                    (local.set $sum (i32.add (local.get $sum) (local.get $t)))
                    (local.set $b (i32.add (local.get $b) (i32.const 1)))
                    (br $start)))
                (local.set $i (i32.const 0))
                (block $moved
                  (loop $move
                    (br_if $moved (i32.ge_u (local.get $i) (local.get $n)))
                    (local.set $k (i64.load (i32.add (local.get $keys) (i32.shl (local.get $i) (i32.const 3)))))
                    (local.set $at (i32.add (local.get $c)
                      (i32.shl (i32.wrap_i64 (i64.and (i64.shr_u (local.get $k) (local.get $shift)) (i64.const 255))) (i32.const 2))))
                    (local.set $t (i32.load (local.get $at)))
                    (i32.store (local.get $at) (i32.add (local.get $t) (i32.const 1)))
                    (i64.store (i32.add (local.get $keys2) (i32.shl (local.get $t) (i32.const 3))) (local.get $k))
                    (i32.store (i32.add (local.get $idx2) (i32.shl (local.get $t) (i32.const 2)))
                      (i32.load (i32.add (local.get $idx) (i32.shl (local.get $i) (i32.const 2)))))
                    (local.set $i (i32.add (local.get $i) (i32.const 1)))
                    (br $move)))
                (local.set $t (local.get $keys))
                (local.set $keys (local.get $keys2))
                (local.set $keys2 (local.get $t))
                (local.set $t (local.get $idx))
                (local.set $idx (local.get $idx2))
                (local.set $idx2 (local.get $t))))
            (local.set $d (i32.add (local.get $d) (i32.const 1)))
            (br $pass)))
        ;; After an odd number of passes, the indices are in the scratch.
        (if (i32.and (i32.ge_u (local.get $idx) (local.get $block))
              (i32.lt_u (local.get $idx) (local.get $counts)))
          (then (memory.copy (local.get $idx2) (local.get $idx) (i32.shl (local.get $n) (i32.const 2)))))))
    (call $release (local.get $block) (i32.const 0)))

  ;; How the bytes of the strings `a` and `b` compare: negative, 0, positive.
  (func $str_cmp (param $a i32) (param $b i32) (result i32)
    (local $na i32) (local $nb i32) (local $n i32) (local $pa i32) (local $pb i32) (local $i i32) (local $x i32) (local $y i32)
    (local.set $na (i32.load (local.get $a)))
    (local.set $nb (i32.load (local.get $b)))
    (local.set $n (select (local.get $na) (local.get $nb) (i32.lt_u (local.get $na) (local.get $nb))))
    (local.set $pa (i32.load offset=8 (local.get $a)))
    (local.set $pb (i32.load offset=8 (local.get $b)))
    (block $end
      (loop $next
        (br_if $end (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $x (i32.load8_u (i32.add (local.get $pa) (local.get $i))))
        (local.set $y (i32.load8_u (i32.add (local.get $pb) (local.get $i))))
        (if (i32.ne (local.get $x) (local.get $y))
          (then (return (i32.sub (local.get $x) (local.get $y)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.sub (local.get $na) (local.get $nb)))

  ;; Bottom-up merge sort of the indices at `idx` by the strings of `data`
  ;; they point to: stable, a left one taken first when equal.
  (func $merge_strings (param $data i32) (param $idx i32) (param $n i32) (param $desc i32)
    (local $tmp i32) (local $src i32) (local $dst i32) (local $width i32) (local $lo i32)
    (local $mid i32) (local $hi i32) (local $i i32) (local $j i32) (local $k i32) (local $c i32) (local $t i32)
    (local $a i32) (local $b i32)
    (local.set $tmp (call $alloc (call $bytes (local.get $n) (i32.const 4) (i32.const 0)) (i32.const 0)))
    (local.set $src (local.get $idx))
    (local.set $dst (local.get $tmp))
    (local.set $width (i32.const 1))
    (block $sorted
      (loop $round
        (br_if $sorted (i32.ge_u (local.get $width) (local.get $n)))
        (local.set $lo (i32.const 0))
        (block $merged
          (loop $run
            (br_if $merged (i32.ge_u (local.get $lo) (local.get $n)))
            (local.set $mid (i32.add (local.get $lo) (local.get $width)))
            (if (i32.gt_u (local.get $mid) (local.get $n)) (then (local.set $mid (local.get $n))))
            (local.set $hi (i32.add (local.get $mid) (local.get $width)))
            (if (i32.gt_u (local.get $hi) (local.get $n)) (then (local.set $hi (local.get $n))))
            (local.set $i (local.get $lo))
            (local.set $j (local.get $mid))
            (local.set $k (local.get $lo))
            (block $out
              (loop $take
                (br_if $out (i32.ge_u (local.get $k) (local.get $hi)))
                (local.set $a (i32.load (i32.add (local.get $src) (i32.shl (local.get $i) (i32.const 2)))))
                (local.set $b (i32.load (i32.add (local.get $src) (i32.shl (local.get $j) (i32.const 2)))))
                ;; The left one, unless the left run is done or the right one
                ;; comes strictly before it.
                (local.set $t (i32.const 1))
                (if (i32.ge_u (local.get $i) (local.get $mid))
                  (then (local.set $t (i32.const 0)))
                  (else (if (i32.lt_u (local.get $j) (local.get $hi))
                    (then
                      (local.set $c (call $str_cmp
                        (i32.load (i32.add (local.get $data) (i32.shl (local.get $a) (i32.const 2))))
                        (i32.load (i32.add (local.get $data) (i32.shl (local.get $b) (i32.const 2))))))
                      (if (local.get $desc) (then (local.set $c (i32.sub (i32.const 0) (local.get $c)))))
                      (if (i32.gt_s (local.get $c) (i32.const 0)) (then (local.set $t (i32.const 0))))))))
                (if (local.get $t)
                  (then
                    (i32.store (i32.add (local.get $dst) (i32.shl (local.get $k) (i32.const 2))) (local.get $a))
                    (local.set $i (i32.add (local.get $i) (i32.const 1))))
                  (else
                    (i32.store (i32.add (local.get $dst) (i32.shl (local.get $k) (i32.const 2))) (local.get $b))
                    (local.set $j (i32.add (local.get $j) (i32.const 1)))))
                (local.set $k (i32.add (local.get $k) (i32.const 1)))
                (br $take)))
            (local.set $lo (local.get $hi))
            (br $run)))
        (local.set $t (local.get $src))
        (local.set $src (local.get $dst))
        (local.set $dst (local.get $t))
        (local.set $width (i32.shl (local.get $width) (i32.const 1)))
        (br $round)))
    (if (i32.ne (local.get $src) (local.get $idx))
      (then (memory.copy (local.get $idx) (local.get $src) (i32.shl (local.get $n) (i32.const 2)))))
    (call $release (local.get $tmp) (i32.const 0)))

  ;; Puts the element at `order[i]` of `h` at `i`, in place, through a copy.
  (func (export "arr_permute") (param $h i32) (param $order i32)
    (local $n i32) (local $size i32) (local $data i32) (local $tmp i32) (local $ix i32) (local $i i32) (local $from i32)
    (local.set $n (i32.load (local.get $h)))
    (if (i32.lt_u (local.get $n) (i32.const 2)) (then (return)))
    (local.set $size (i32.and (i32.load offset=12 (local.get $h)) (i32.const 255)))
    (local.set $data (i32.load offset=8 (local.get $h)))
    (local.set $ix (i32.load offset=8 (local.get $order)))
    (local.set $tmp (call $alloc (call $bytes (local.get $n) (local.get $size) (i32.const 0)) (i32.const 0)))
    (memory.copy (local.get $tmp) (local.get $data) (i32.mul (local.get $n) (local.get $size)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $from (i32.load (i32.add (local.get $ix) (i32.shl (local.get $i) (i32.const 2)))))
        (if (i32.eq (local.get $size) (i32.const 8))
          (then (i64.store (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 3)))
            (i64.load (i32.add (local.get $tmp) (i32.shl (local.get $from) (i32.const 3))))))
          (else (if (i32.eq (local.get $size) (i32.const 4))
            (then (i32.store (i32.add (local.get $data) (i32.shl (local.get $i) (i32.const 2)))
              (i32.load (i32.add (local.get $tmp) (i32.shl (local.get $from) (i32.const 2))))))
            (else (memory.copy
              (i32.add (local.get $data) (i32.mul (local.get $i) (local.get $size)))
              (i32.add (local.get $tmp) (i32.mul (local.get $from) (local.get $size)))
              (local.get $size))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (call $release (local.get $tmp) (i32.const 0)))

  ;; The index of the first string of `h` equal to `s`, or -1.
  (func (export "arr_index_of_str") (param $h i32) (param $s i32) (result i32)
    (local $i i32) (local $e i32)
    (block $none
      (loop $next
        (br_if $none (i32.ge_u (local.get $i) (i32.load (local.get $h))))
        (local.set $e (i32.load (i32.add (i32.load offset=8 (local.get $h)) (i32.shl (local.get $i) (i32.const 2)))))
        (if (i32.eq (i32.load (local.get $e)) (i32.load (local.get $s)))
          (then (if (call $same (i32.load offset=8 (local.get $e)) (i32.load offset=8 (local.get $s)) (i32.load (local.get $s)))
            (then (return (local.get $i))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.const -1))

  ;; Numbers and booleans as text, and text as integers.

  ;; The decimal digits of `x`, after `-` when it is negative: written from
  ;; the end of a 20-byte block, the longest an `i64` needs, then moved to
  ;; its start.
  (func $fmt_int (export "fmt_int") (param $x i64) (result i32)
    (local $h i32) (local $p i32) (local $end i32) (local $neg i32) (local $n i32)
    (local.set $h (call $buf_new (i32.const 20) (i32.const 1) (i32.const 0)))
    (local.set $end (i32.add (i32.load offset=8 (local.get $h)) (i32.const 20)))
    (local.set $p (local.get $end))
    ;; The magnitude, unsigned: right for the smallest `i64` too.
    (if (i64.lt_s (local.get $x) (i64.const 0))
      (then
        (local.set $neg (i32.const 1))
        (local.set $x (i64.sub (i64.const 0) (local.get $x)))))
    (loop $digit
      (local.set $p (i32.sub (local.get $p) (i32.const 1)))
      (i32.store8 (local.get $p)
        (i32.add (i32.const 48) (i32.wrap_i64 (i64.rem_u (local.get $x) (i64.const 10)))))
      (local.set $x (i64.div_u (local.get $x) (i64.const 10)))
      (br_if $digit (i64.ne (local.get $x) (i64.const 0))))
    (if (local.get $neg)
      (then
        (local.set $p (i32.sub (local.get $p) (i32.const 1)))
        (i32.store8 (local.get $p) (i32.const 45))))
    (local.set $n (i32.sub (local.get $end) (local.get $p)))
    (memory.copy (i32.load offset=8 (local.get $h)) (local.get $p) (local.get $n))
    (i32.store (local.get $h) (local.get $n))
    (local.get $h))

  ;; The number of bytes `fmt_int` writes for `x`: its digits, and `-` before
  ;; them when it is negative (decision 0017).
  (func $fmt_int_len (export "fmt_int_len") (param $x i64) (result i32)
    (local $n i32)
    (local.set $n (i32.const 1))
    (if (i64.lt_s (local.get $x) (i64.const 0))
      (then
        (local.set $n (i32.const 2))
        ;; The magnitude, unsigned: right for the smallest `i64` too.
        (local.set $x (i64.sub (i64.const 0) (local.get $x)))))
    (block $done
      (loop $more
        (br_if $done (i64.lt_u (local.get $x) (i64.const 10)))
        (local.set $x (i64.div_u (local.get $x) (i64.const 10)))
        (local.set $n (i32.add (local.get $n) (i32.const 1)))
        (br $more)))
    (local.get $n))

  ;; The digits of `x` appended to the string `h`, written from their end,
  ;; with no string of their own: a template's integers (decision 0017).
  ;; Room is made when the string has too little, which a template sized by
  ;; `fmt_int_len` never needs.
  (func $fmt_int_append (export "fmt_int_append") (param $h i32) (param $x i64)
    (local $n i32) (local $p i32) (local $neg i32)
    (local.set $n (call $fmt_int_len (local.get $x)))
    (call $buf_reserve (local.get $h) (local.get $n) (i32.const 1) (i32.const 0))
    (local.set $p (i32.add (i32.load offset=8 (local.get $h))
      (i32.add (i32.load (local.get $h)) (local.get $n))))
    (i32.store (local.get $h) (i32.add (i32.load (local.get $h)) (local.get $n)))
    (if (i64.lt_s (local.get $x) (i64.const 0))
      (then
        (local.set $neg (i32.const 1))
        (local.set $x (i64.sub (i64.const 0) (local.get $x)))))
    (loop $digit
      (local.set $p (i32.sub (local.get $p) (i32.const 1)))
      (i32.store8 (local.get $p)
        (i32.add (i32.const 48) (i32.wrap_i64 (i64.rem_u (local.get $x) (i64.const 10)))))
      (local.set $x (i64.div_u (local.get $x) (i64.const 10)))
      (br_if $digit (i64.ne (local.get $x) (i64.const 0))))
    (if (local.get $neg)
      (then (i32.store8 (i32.sub (local.get $p) (i32.const 1)) (i32.const 45)))))

  ;; The digits of `x`, its sign among them, padded at their start to `width`
  ;; bytes with `fill`, appended to `out`, with no string of their own:
  ;; decision 0074's p3i. The integer comes last, `(i32, i32, i32, i64)`, a
  ;; signature the runtime already has (F327), written after `$sort64`, its
  ;; first, so that the runtime's types keep their order (F355).
  (func (export "fmt_int_pad_append")
    (param $out i32) (param $width i32) (param $fill i32) (param $x i64)
    (local $len i32)
    (local.set $len (call $fmt_int_len (local.get $x)))
    (if (i32.gt_s (local.get $width) (local.get $len))
      (then (call $pad_fill (local.get $out) (i32.sub (local.get $width) (local.get $len)) (local.get $fill))))
    (call $fmt_int_append (local.get $out) (local.get $x)))

  ;; The digits of `x` read as unsigned, a `u64` (decision 0024): `fmt_int`
  ;; without its sign.
  (func (export "fmt_uint") (param $x i64) (result i32)
    (local $h i32) (local $p i32) (local $end i32) (local $n i32)
    (local.set $h (call $buf_new (i32.const 20) (i32.const 1) (i32.const 0)))
    (local.set $end (i32.add (i32.load offset=8 (local.get $h)) (i32.const 20)))
    (local.set $p (local.get $end))
    (loop $digit
      (local.set $p (i32.sub (local.get $p) (i32.const 1)))
      (i32.store8 (local.get $p)
        (i32.add (i32.const 48) (i32.wrap_i64 (i64.rem_u (local.get $x) (i64.const 10)))))
      (local.set $x (i64.div_u (local.get $x) (i64.const 10)))
      (br_if $digit (i64.ne (local.get $x) (i64.const 0))))
    (local.set $n (i32.sub (local.get $end) (local.get $p)))
    (memory.copy (i32.load offset=8 (local.get $h)) (local.get $p) (local.get $n))
    (i32.store (local.get $h) (local.get $n))
    (local.get $h))

  ;; The number of bytes `fmt_uint` writes for `x`.
  (func $fmt_uint_len (export "fmt_uint_len") (param $x i64) (result i32)
    (local $n i32)
    (local.set $n (i32.const 1))
    (block $done
      (loop $more
        (br_if $done (i64.lt_u (local.get $x) (i64.const 10)))
        (local.set $x (i64.div_u (local.get $x) (i64.const 10)))
        (local.set $n (i32.add (local.get $n) (i32.const 1)))
        (br $more)))
    (local.get $n))

  ;; The digits of `x`, read as unsigned, appended to the string `h`.
  (func (export "fmt_uint_append") (param $h i32) (param $x i64)
    (local $n i32) (local $p i32)
    (local.set $n (call $fmt_uint_len (local.get $x)))
    (call $buf_reserve (local.get $h) (local.get $n) (i32.const 1) (i32.const 0))
    (local.set $p (i32.add (i32.load offset=8 (local.get $h))
      (i32.add (i32.load (local.get $h)) (local.get $n))))
    (i32.store (local.get $h) (i32.add (i32.load (local.get $h)) (local.get $n)))
    (loop $digit
      (local.set $p (i32.sub (local.get $p) (i32.const 1)))
      (i32.store8 (local.get $p)
        (i32.add (i32.const 48) (i32.wrap_i64 (i64.rem_u (local.get $x) (i64.const 10)))))
      (local.set $x (i64.div_u (local.get $x) (i64.const 10)))
      (br_if $digit (i64.ne (local.get $x) (i64.const 0)))))

  ;; `true` or `false`, their bytes stored as one word, little-endian.
  (func (export "fmt_bool") (param $b i32) (result i32)
    (local $h i32) (local $at i32)
    (local.set $h (call $buf_new (i32.const 5) (i32.const 1) (i32.const 0)))
    (local.set $at (i32.load offset=8 (local.get $h)))
    (if (local.get $b)
      (then
        (i32.store (local.get $at) (i32.const 0x65757274))
        (i32.store (local.get $h) (i32.const 4)))
      (else
        (i32.store (local.get $at) (i32.const 0x736c6166))
        (i32.store8 offset=4 (local.get $at) (i32.const 0x65))
        (i32.store (local.get $h) (i32.const 5))))
    (local.get $h))

  ;; `x` as text, written by the host into a new string: `-1.2345678901234567e-308`,
  ;; 24 bytes, and `-0.0000012345678901234567`, 25, are the longest. `single`
  ;; is 0 for an `f64`, 1 for an `f32`, `2 + d` for `x.toFixed(d)`: at most a
  ;; sign, 21 digits, a point and `d` decimals, below 1e21, where it stops.
  (func (export "fmt_float") (param $x f64) (param $single i32) (result i32)
    (local $h i32)
    (local.set $h (call $buf_new
      (i32.add (i32.const 32) (select (i32.sub (local.get $single) (i32.const 2)) (i32.const 0)
        (i32.ge_s (local.get $single) (i32.const 2))))
      (i32.const 1) (i32.const 0)))
    (i32.store (local.get $h)
      (call $float_text (local.get $x) (local.get $single) (i32.load offset=8 (local.get $h))))
    (local.get $h))

    ;; Where the digits of `h` start: after a sign, if any. `$negative` says
  ;; which sign.
  (global $negative (mut i32) (i32.const 0))
  (func $digits_from (param $h i32) (result i32)
    (local $c i32)
    (global.set $negative (i32.const 0))
    (if (i32.eqz (i32.load (local.get $h))) (then (return (i32.const 0))))
    (local.set $c (i32.load8_u (i32.load offset=8 (local.get $h))))
    (global.set $negative (i32.eq (local.get $c) (i32.const 45)))
    (i32.or (global.get $negative) (i32.eq (local.get $c) (i32.const 43))))

  ;; Whether buffers `a` and `b` hold the same elements, by `==` on each
  ;; (decision 0021, finding F305): `shape`'s low four bits say their kind,
  ;; 1 a byte, 2 an `i32`, 3 an `i64`, 4 an `f32`, 5 an `f64`, 6 a `bool`,
  ;; 7 a handle, whose buffers are compared with the shape's next four bits,
  ;; 8 an integer of two bytes (decision 0024).
  ;; Bytes and integers compare as bytes; floats as floats, NaN unequal to
  ;; itself and 0 equal to -0.
  (func $buf_equal (export "buf_equal") (param $a i32) (param $b i32) (param $shape i32) (result i32)
    (local $n i32) (local $kind i32) (local $da i32) (local $db i32) (local $i i32)
    (local.set $n (i32.load (local.get $a)))
    (if (i32.ne (local.get $n) (i32.load (local.get $b))) (then (return (i32.const 0))))
    (local.set $kind (i32.and (local.get $shape) (i32.const 0xf)))
    (local.set $da (i32.load offset=8 (local.get $a)))
    (local.set $db (i32.load offset=8 (local.get $b)))
    (if (i32.eq (local.get $kind) (i32.const 1))
      (then (return (call $same (local.get $da) (local.get $db) (local.get $n)))))
    (if (i32.or (i32.eq (local.get $kind) (i32.const 2)) (i32.eq (local.get $kind) (i32.const 6)))
      (then (return (call $same (local.get $da) (local.get $db) (i32.shl (local.get $n) (i32.const 2))))))
    (if (i32.eq (local.get $kind) (i32.const 3))
      (then (return (call $same (local.get $da) (local.get $db) (i32.shl (local.get $n) (i32.const 3))))))
    (if (i32.eq (local.get $kind) (i32.const 8))
      (then (return (call $same (local.get $da) (local.get $db) (i32.shl (local.get $n) (i32.const 1))))))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (if (i32.eq (local.get $kind) (i32.const 4))
          (then
            (if (f32.ne
                  (f32.load (i32.add (local.get $da) (i32.shl (local.get $i) (i32.const 2))))
                  (f32.load (i32.add (local.get $db) (i32.shl (local.get $i) (i32.const 2)))))
              (then (return (i32.const 0))))))
        (if (i32.eq (local.get $kind) (i32.const 5))
          (then
            (if (f64.ne
                  (f64.load (i32.add (local.get $da) (i32.shl (local.get $i) (i32.const 3))))
                  (f64.load (i32.add (local.get $db) (i32.shl (local.get $i) (i32.const 3)))))
              (then (return (i32.const 0))))))
        (if (i32.eq (local.get $kind) (i32.const 7))
          (then
            (if (i32.eqz (call $buf_equal
                  (i32.load (i32.add (local.get $da) (i32.shl (local.get $i) (i32.const 2))))
                  (i32.load (i32.add (local.get $db) (i32.shl (local.get $i) (i32.const 2))))
                  (i32.shr_u (local.get $shape) (i32.const 4))))
              (then (return (i32.const 0))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (i32.const 1))

  ;; `x % y` on floats, exactly as JavaScript's `%` and C's `fmod`: the
  ;; remainder of `x / y` with the sign of `x`, computed on the bits of both,
  ;; as musl's `fmod` does (decision 0021, finding F304). NaN when `y` is
  ;; zero or NaN or `x` is infinite or NaN; `x` itself when `|x| < |y|`.
  (func (export "f64_rem") (param $x f64) (param $y f64) (result f64)
    (local $ux i64) (local $uy i64) (local $ex i64) (local $ey i64) (local $sx i64) (local $i i64)
    (local.set $ux (i64.reinterpret_f64 (local.get $x)))
    (local.set $uy (i64.reinterpret_f64 (local.get $y)))
    (local.set $ex (i64.and (i64.shr_u (local.get $ux) (i64.const 52)) (i64.const 0x7ff)))
    (local.set $ey (i64.and (i64.shr_u (local.get $uy) (i64.const 52)) (i64.const 0x7ff)))
    (local.set $sx (i64.shr_u (local.get $ux) (i64.const 63)))
    (if (i32.or (i32.or
          (i64.eqz (i64.shl (local.get $uy) (i64.const 1)))
          (f64.ne (local.get $y) (local.get $y)))
          (i64.eq (local.get $ex) (i64.const 0x7ff)))
      (then (return (f64.div (f64.mul (local.get $x) (local.get $y)) (f64.mul (local.get $x) (local.get $y))))))
    (if (i64.le_u (i64.shl (local.get $ux) (i64.const 1)) (i64.shl (local.get $uy) (i64.const 1)))
      (then
        (if (i64.eq (i64.shl (local.get $ux) (i64.const 1)) (i64.shl (local.get $uy) (i64.const 1)))
          (then (return (f64.mul (f64.const 0) (local.get $x)))))
        (return (local.get $x))))
    ;; Each significand normalized, its implicit bit set.
    (if (i64.eqz (local.get $ex))
      (then
        (local.set $i (i64.shl (local.get $ux) (i64.const 12)))
        (block $done
          (loop $more
            (br_if $done (i64.ne (i64.shr_u (local.get $i) (i64.const 63)) (i64.const 0)))
            (local.set $ex (i64.sub (local.get $ex) (i64.const 1)))
            (local.set $i (i64.shl (local.get $i) (i64.const 1)))
            (br $more)))
        (local.set $ux (i64.shl (local.get $ux) (i64.add (i64.sub (i64.const 0) (local.get $ex)) (i64.const 1)))))
      (else
        (local.set $ux (i64.and (local.get $ux) (i64.const 0x000fffffffffffff)))
        (local.set $ux (i64.or (local.get $ux) (i64.const 0x0010000000000000)))))
    (if (i64.eqz (local.get $ey))
      (then
        (local.set $i (i64.shl (local.get $uy) (i64.const 12)))
        (block $done
          (loop $more
            (br_if $done (i64.ne (i64.shr_u (local.get $i) (i64.const 63)) (i64.const 0)))
            (local.set $ey (i64.sub (local.get $ey) (i64.const 1)))
            (local.set $i (i64.shl (local.get $i) (i64.const 1)))
            (br $more)))
        (local.set $uy (i64.shl (local.get $uy) (i64.add (i64.sub (i64.const 0) (local.get $ey)) (i64.const 1)))))
      (else
        (local.set $uy (i64.and (local.get $uy) (i64.const 0x000fffffffffffff)))
        (local.set $uy (i64.or (local.get $uy) (i64.const 0x0010000000000000)))))
    ;; `x mod y`, one bit of the quotient at a time.
    (block $reduced
      (loop $step
        (br_if $reduced (i64.le_s (local.get $ex) (local.get $ey)))
        (local.set $i (i64.sub (local.get $ux) (local.get $uy)))
        (if (i64.eqz (i64.shr_u (local.get $i) (i64.const 63)))
          (then
            (if (i64.eqz (local.get $i)) (then (return (f64.mul (f64.const 0) (local.get $x)))))
            (local.set $ux (local.get $i))))
        (local.set $ux (i64.shl (local.get $ux) (i64.const 1)))
        (local.set $ex (i64.sub (local.get $ex) (i64.const 1)))
        (br $step)))
    (local.set $i (i64.sub (local.get $ux) (local.get $uy)))
    (if (i64.eqz (i64.shr_u (local.get $i) (i64.const 63)))
      (then
        (if (i64.eqz (local.get $i)) (then (return (f64.mul (f64.const 0) (local.get $x)))))
        (local.set $ux (local.get $i))))
    (block $normal
      (loop $shift
        (br_if $normal (i64.ne (i64.shr_u (local.get $ux) (i64.const 52)) (i64.const 0)))
        (local.set $ux (i64.shl (local.get $ux) (i64.const 1)))
        (local.set $ex (i64.sub (local.get $ex) (i64.const 1)))
        (br $shift)))
    ;; The result scaled back, a subnormal one shifted.
    (if (i64.gt_s (local.get $ex) (i64.const 0))
      (then
        (local.set $ux (i64.sub (local.get $ux) (i64.const 0x0010000000000000)))
        (local.set $ux (i64.or (local.get $ux) (i64.shl (local.get $ex) (i64.const 52)))))
      (else
        (local.set $ux (i64.shr_u (local.get $ux) (i64.add (i64.sub (i64.const 0) (local.get $ex)) (i64.const 1))))))
    (f64.reinterpret_i64 (i64.or (local.get $ux) (i64.shl (local.get $sx) (i64.const 63)))))

  ;; Whether the byte at `at` continues a UTF-8 sequence: 80 to BF.
  (func $utf8_cont (param $at i32) (result i32)
    (i32.eq (i32.and (i32.load8_u (local.get $at)) (i32.const 0xC0)) (i32.const 0x80)))

  ;; The length of the UTF-8 sequence at `at`, before `end`, or 0 when it is
  ;; not one: the Unicode Standard, chapter 3, table 3-7. No C0, C1 or F5 to
  ;; FF; no overlong form; no surrogate, ED A0 to ED BF; nothing above
  ;; U+10FFFF; nothing cut short (decision 0020).
  (func $utf8_one (param $at i32) (param $end i32) (result i32)
    (local $b i32) (local $c i32) (local $n i32) (local $low i32) (local $high i32)
    (local.set $b (i32.load8_u (local.get $at)))
    (if (i32.lt_u (local.get $b) (i32.const 0x80)) (then (return (i32.const 1))))
    (if (i32.lt_u (local.get $b) (i32.const 0xC2)) (then (return (i32.const 0))))
    (local.set $low (i32.const 0x80))
    (local.set $high (i32.const 0xBF))
    (if (i32.lt_u (local.get $b) (i32.const 0xE0))
      (then (local.set $n (i32.const 2)))
      (else
        (if (i32.lt_u (local.get $b) (i32.const 0xF0))
          (then
            (local.set $n (i32.const 3))
            (if (i32.eq (local.get $b) (i32.const 0xE0)) (then (local.set $low (i32.const 0xA0))))
            (if (i32.eq (local.get $b) (i32.const 0xED)) (then (local.set $high (i32.const 0x9F)))))
          (else
            (if (i32.ge_u (local.get $b) (i32.const 0xF5)) (then (return (i32.const 0))))
            (local.set $n (i32.const 4))
            (if (i32.eq (local.get $b) (i32.const 0xF0)) (then (local.set $low (i32.const 0x90))))
            (if (i32.eq (local.get $b) (i32.const 0xF4)) (then (local.set $high (i32.const 0x8F))))))))
    (if (i32.gt_u (i32.add (local.get $at) (local.get $n)) (local.get $end)) (then (return (i32.const 0))))
    ;; The second byte in its range, then each further byte a continuation.
    (local.set $c (i32.load8_u offset=1 (local.get $at)))
    (if (i32.or (i32.lt_u (local.get $c) (local.get $low)) (i32.gt_u (local.get $c) (local.get $high)))
      (then (return (i32.const 0))))
    (if (i32.ge_u (local.get $n) (i32.const 3))
      (then
        (if (i32.eqz (call $utf8_cont (i32.add (local.get $at) (i32.const 2))))
          (then (return (i32.const 0))))))
    (if (i32.eq (local.get $n) (i32.const 4))
      (then
        (if (i32.eqz (call $utf8_cont (i32.add (local.get $at) (i32.const 3))))
          (then (return (i32.const 0))))))
    (local.get $n))

  ;; @simd
  ;; Whether the `len` bytes at `at` are UTF-8 (decision 0020): sixteen bytes
  ;; at a time while none has its high bit set, ASCII, then one sequence at a
  ;; time, as `new TextDecoder("utf-8", { fatal: true })` accepts them.
  (func $is_utf8 (param $at i32) (param $len i32) (result i32)
    (local $i i32) (local $end i32) (local $n i32)
    (local.set $i (local.get $at))
    (local.set $end (i32.add (local.get $at) (local.get $len)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $end)))
        (if (i32.le_u (i32.add (local.get $i) (i32.const 16)) (local.get $end))
          (then
            (if (i32.eqz (i8x16.bitmask (v128.load align=1 (local.get $i))))
              (then
                (local.set $i (i32.add (local.get $i) (i32.const 16)))
                (br $next)))))
        (local.set $n (call $utf8_one (local.get $i) (local.get $end)))
        (if (i32.eqz (local.get $n)) (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (local.get $n)))
        (br $next)))
    (i32.const 1))
  ;; @scalar
  (func $is_utf8 (param $at i32) (param $len i32) (result i32)
    (local $i i32) (local $end i32) (local $n i32)
    (local.set $i (local.get $at))
    (local.set $end (i32.add (local.get $at) (local.get $len)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $end)))
        (local.set $n (call $utf8_one (local.get $i) (local.get $end)))
        (if (i32.eqz (local.get $n)) (then (return (i32.const 0))))
        (local.set $i (i32.add (local.get $i) (local.get $n)))
        (br $next)))
    (i32.const 1))
  ;; @end

  ;; Whether the string `h` is UTF-8: the check of a text the loader copied
  ;; in as bytes (decision 0020).
  (func (export "str_check_utf8") (param $h i32) (result i32)
    (call $is_utf8 (i32.load offset=8 (local.get $h)) (i32.load (local.get $h))))

  ;; Whether `h` is a sign or none, then at least one decimal digit, and
  ;; nothing else, in the range of a signed integer of `bits` bits: up to
  ;; 2^(bits-1) - 1, or 2^(bits-1) after `-`. The value it read is kept in
  ;; `$int_value` for `str_parse_int`, which the lowering calls right after:
  ;; the digits are read once (decision 0014, finding F201).
  (global $int_value (mut i64) (i64.const 0))
  (func (export "str_is_int") (param $h i32) (param $bits i32) (result i32)
    (local $len i32) (local $at i32) (local $i i32) (local $c i32)
    (local $limit i64) (local $tenth i64) (local $last i64) (local $mag i64) (local $d i64)
    (local.set $len (i32.load (local.get $h)))
    (local.set $at (i32.load offset=8 (local.get $h)))
    (local.set $i (call $digits_from (local.get $h)))
    (if (i32.ge_u (local.get $i) (local.get $len)) (then (return (i32.const 0))))
    (local.set $limit (i64.add
      (i64.sub
        (i64.shl (i64.const 1) (i64.extend_i32_u (i32.sub (local.get $bits) (i32.const 1))))
        (i64.const 1))
      (i64.extend_i32_u (global.get $negative))))
    ;; `mag * 10 + d` is above the limit exactly when `mag` is above a tenth of
    ;; it, or equal and `d` above its last digit: one division, not one per digit.
    (local.set $tenth (i64.div_u (local.get $limit) (i64.const 10)))
    (local.set $last (i64.rem_u (local.get $limit) (i64.const 10)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $len)))
        (local.set $c (i32.sub
          (i32.load8_u (i32.add (local.get $at) (local.get $i))) (i32.const 48)))
        (if (i32.gt_u (local.get $c) (i32.const 9)) (then (return (i32.const 0))))
        (local.set $d (i64.extend_i32_u (local.get $c)))
        (if (i64.ge_u (local.get $mag) (local.get $tenth))
          (then
            (if (i32.or
                  (i64.gt_u (local.get $mag) (local.get $tenth))
                  (i64.gt_u (local.get $d) (local.get $last)))
              (then (return (i32.const 0))))))
        (local.set $mag (i64.add (i64.mul (local.get $mag) (i64.const 10)) (local.get $d)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (global.set $int_value
      (select (i64.sub (i64.const 0) (local.get $mag)) (local.get $mag) (global.get $negative)))
    (i32.const 1))

  ;; The integer `h` writes, which `str_is_int` accepted just before: the value
  ;; it read.
  (func (export "str_parse_int") (param $h i32) (result i64)
    (global.get $int_value))

  ;; Maps and sets (decision 0005): in insertion order, CPython's compact
  ;; layout, hashed with SipHash-1-3 under a secret key. A map is a 32-byte
  ;; header; `size` reads its +0, as an array's length:
  ;;
  ;;   +0 live entries   +4 entries used, removed ones included   +8 the entries
  ;;   +12 MAP, plus STRKEY when its keys are strings it owns   +16 room for entries
  ;;   +20 the index   +24 its slots minus one, a power of two minus one
  ;;   +28 its shape: the number of value slots in the low byte, and above it
  ;;       one bit per slot that holds a buffer the map owns
  ;;
  ;; An entry is 16 bytes and 8 per value slot, in insertion order: +0 the
  ;; low 32 bits of its key's hash, +4 1 while it is live, +8 its key, an
  ;; integer as an i64 or a string's handle, +16 its value slots, the scalars
  ;; of the value, each in 64 bits. A set has none. An index slot holds 0 when
  ;; empty, -1 where an entry was removed, otherwise the entry's number plus
  ;; one. The index is at most two thirds full, removed slots included: it is
  ;; rebuilt, and the entries packed, when the entries are full.
  (global $MAP i32 (i32.const 0x800))
  (global $STRKEY i32 (i32.const 0x1000))
  ;; SipHash-1-3's key, set once by the loader with `map_seed` from
  ;; crypto.getRandomValues; fixed until then, for tests.
  (global $k0 (mut i64) (i64.const 0x0706050403020100))
  (global $k1 (mut i64) (i64.const 0x0f0e0d0c0b0a0908))

  (func (export "map_seed") (param $a i64) (param $b i64)
    (global.set $k0 (local.get $a))
    (global.set $k1 (local.get $b)))

  ;; SipHash-1-3 of `len` bytes at `at`.
  (func $sip_bytes (export "map_sip") (param $at i32) (param $len i32) (result i64)
    (local $i i32) (local $last i64) (local $j i32) (local $m i64)
    (local $v0 i64) (local $v1 i64) (local $v2 i64) (local $v3 i64)
    (local.set $v0 (i64.xor (global.get $k0) (i64.const 0x736f6d6570736575)))
    (local.set $v1 (i64.xor (global.get $k1) (i64.const 0x646f72616e646f6d)))
    (local.set $v2 (i64.xor (global.get $k0) (i64.const 0x6c7967656e657261)))
    (local.set $v3 (i64.xor (global.get $k1) (i64.const 0x7465646279746573)))
    (block $done
      (loop $next
        (br_if $done (i32.gt_u (i32.add (local.get $i) (i32.const 8)) (local.get $len)))
        (local.set $m (i64.load (i32.add (local.get $at) (local.get $i))))
        (local.set $v3 (i64.xor (local.get $v3) (local.get $m)))
        (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
        (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
        (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
        (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
        (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
        (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
        (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
        (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
        (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
        (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
        (local.set $v0 (i64.xor (local.get $v0) (local.get $m)))
        (local.set $i (i32.add (local.get $i) (i32.const 8)))
        (br $next)))
    (local.set $last (i64.shl (i64.extend_i32_u (local.get $len)) (i64.const 56)))
    (block $tail
      (loop $byte
        (br_if $tail (i32.ge_u (i32.add (local.get $i) (local.get $j)) (local.get $len)))
        (local.set $last (i64.or (local.get $last)
          (i64.shl
            (i64.extend_i32_u (i32.load8_u (i32.add (local.get $at) (i32.add (local.get $i) (local.get $j)))))
            (i64.extend_i32_u (i32.shl (local.get $j) (i32.const 3))))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $byte)))
    (local.set $v3 (i64.xor (local.get $v3) (local.get $last)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (local.set $v0 (i64.xor (local.get $v0) (local.get $last)))
    (local.set $v2 (i64.xor (local.get $v2) (i64.const 0xff)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (i64.xor (i64.xor (local.get $v0) (local.get $v1)) (i64.xor (local.get $v2) (local.get $v3))))

  ;; SipHash-1-3 of an integer key's 8 bytes, little-endian: the same as
  ;; `$sip_bytes` over them.
  ;; SipHash-1-3 of an integer key, its 8 bytes then the length word: the
  ;; state in locals, every round written out, so that the engine keeps it in
  ;; registers; with the state in globals, each round went through memory.
  (func $sip_int (param $x i64) (result i64)
    (local $v0 i64) (local $v1 i64) (local $v2 i64) (local $v3 i64)
    (local.set $v0 (i64.xor (global.get $k0) (i64.const 0x736f6d6570736575)))
    (local.set $v1 (i64.xor (global.get $k1) (i64.const 0x646f72616e646f6d)))
    (local.set $v2 (i64.xor (global.get $k0) (i64.const 0x6c7967656e657261)))
    (local.set $v3 (i64.xor (global.get $k1) (i64.const 0x7465646279746573)))
    (local.set $v3 (i64.xor (local.get $v3) (local.get $x)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (local.set $v0 (i64.xor (local.get $v0) (local.get $x)))
    (local.set $v3 (i64.xor (local.get $v3) (i64.const 0x0800000000000000)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (local.set $v0 (i64.xor (local.get $v0) (i64.const 0x0800000000000000)))
    (local.set $v2 (i64.xor (local.get $v2) (i64.const 0xff)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 13)) (local.get $v0)))
    (local.set $v0 (i64.rotl (local.get $v0) (i64.const 32)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 16)) (local.get $v2)))
    (local.set $v0 (i64.add (local.get $v0) (local.get $v3)))
    (local.set $v3 (i64.xor (i64.rotl (local.get $v3) (i64.const 21)) (local.get $v0)))
    (local.set $v2 (i64.add (local.get $v2) (local.get $v1)))
    (local.set $v1 (i64.xor (i64.rotl (local.get $v1) (i64.const 17)) (local.get $v2)))
    (local.set $v2 (i64.rotl (local.get $v2) (i64.const 32)))
    (i64.xor (i64.xor (local.get $v0) (local.get $v1)) (i64.xor (local.get $v2) (local.get $v3))))

  (func $map_strings (param $m i32) (result i32)
    (i32.ne (i32.and (i32.load offset=12 (local.get $m)) (global.get $STRKEY)) (i32.const 0)))

  (func $map_hash (param $m i32) (param $key i64) (result i32)
    (local $s i32)
    (if (result i32) (call $map_strings (local.get $m))
      (then
        (local.set $s (i32.wrap_i64 (local.get $key)))
        (i32.wrap_i64 (call $sip_bytes (i32.load offset=8 (local.get $s)) (i32.load (local.get $s)))))
      (else (i32.wrap_i64 (call $sip_int (local.get $key))))))

  (func $map_same (param $m i32) (param $a i64) (param $b i64) (result i32)
    (local $x i32) (local $y i32)
    (if (result i32) (call $map_strings (local.get $m))
      (then
        (local.set $x (i32.wrap_i64 (local.get $a)))
        (local.set $y (i32.wrap_i64 (local.get $b)))
        (if (result i32) (i32.ne (i32.load (local.get $x)) (i32.load (local.get $y)))
          (then (i32.const 0))
          (else (call $same (i32.load offset=8 (local.get $x)) (i32.load offset=8 (local.get $y))
            (i32.load (local.get $x))))))
      (else (i64.eq (local.get $a) (local.get $b)))))

  ;; The address of the index slot that holds `key`, or 0.
  (func $map_slot (param $m i32) (param $hash i32) (param $key i64) (result i32)
    (local $index i32) (local $mask i32) (local $s i32) (local $slot i32) (local $at i32)
    (local.set $index (i32.load offset=20 (local.get $m)))
    (if (i32.eqz (local.get $index)) (then (return (i32.const 0))))
    (local.set $mask (i32.load offset=24 (local.get $m)))
    (local.set $s (i32.and (local.get $hash) (local.get $mask)))
    (loop $probe
      (local.set $at (i32.add (local.get $index) (i32.shl (local.get $s) (i32.const 2))))
      (local.set $slot (i32.load (local.get $at)))
      (if (i32.eqz (local.get $slot)) (then (return (i32.const 0))))
      (if (i32.gt_s (local.get $slot) (i32.const 0))
        (then
          (local.set $slot (call $map_entry (local.get $m) (i32.sub (local.get $slot) (i32.const 1))))
          (if (i32.and
                (i32.eq (i32.load (local.get $slot)) (local.get $hash))
                (call $map_same (local.get $m) (i64.load offset=8 (local.get $slot)) (local.get $key)))
            (then (return (local.get $at))))))
      (local.set $s (i32.and (i32.add (local.get $s) (i32.const 1)) (local.get $mask)))
      (br $probe))
    (i32.const 0))

  ;; The size of an entry of a map of this shape.
  (func $map_stride (param $shape i32) (result i32)
    (i32.add (i32.const 16) (i32.shl (i32.and (local.get $shape) (i32.const 0xff)) (i32.const 3))))

  ;; The address of entry `e`.
  (func $map_entry (param $m i32) (param $e i32) (result i32)
    (i32.add (i32.load offset=8 (local.get $m))
      (i32.mul (local.get $e) (call $map_stride (i32.load offset=28 (local.get $m))))))

  ;; Releases the buffers the value slots of `entry` own.
  (func $map_release_values (param $shape i32) (param $entry i32)
    (local $owned i32) (local $at i32)
    (local.set $owned (i32.shr_u (local.get $shape) (i32.const 8)))
    (local.set $at (i32.add (local.get $entry) (i32.const 16)))
    (block $done
      (loop $next
        (br_if $done (i32.eqz (local.get $owned)))
        (if (i32.and (local.get $owned) (i32.const 1))
          (then (call $buf_release (i32.wrap_i64 (i64.load (local.get $at))) (i32.const 0))))
        (local.set $owned (i32.shr_u (local.get $owned) (i32.const 1)))
        (local.set $at (i32.add (local.get $at) (i32.const 8)))
        (br $next))))

  ;; Puts entry `e` into the index, in the first free slot from its hash.
  (func $map_place (param $m i32) (param $e i32)
    (local $mask i32) (local $s i32) (local $at i32)
    (local.set $mask (i32.load offset=24 (local.get $m)))
    (local.set $s (i32.and (i32.load (call $map_entry (local.get $m) (local.get $e))) (local.get $mask)))
    (loop $probe
      (local.set $at (i32.add (i32.load offset=20 (local.get $m)) (i32.shl (local.get $s) (i32.const 2))))
      (if (i32.gt_s (i32.load (local.get $at)) (i32.const 0))
        (then
          (local.set $s (i32.and (i32.add (local.get $s) (i32.const 1)) (local.get $mask)))
          (br $probe))))
    (i32.store (local.get $at) (i32.add (local.get $e) (i32.const 1))))

  ;; Room for twice the live entries, at least 4: the live ones packed, in
  ;; order, and a new index, at most two thirds full.
  (func $map_grow (param $m i32)
    (local $live i32) (local $cap i32) (local $slots i32) (local $old i32) (local $used i32)
    (local $entries i32) (local $index i32) (local $i i32) (local $n i32) (local $from i32)
    (local $stride i32)
    (local.set $stride (call $map_stride (i32.load offset=28 (local.get $m))))
    (local.set $live (i32.load (local.get $m)))
    (local.set $used (i32.load offset=4 (local.get $m)))
    (local.set $old (i32.load offset=8 (local.get $m)))
    (local.set $cap (select (i32.shl (local.get $live) (i32.const 1)) (i32.const 4)
      (i32.gt_u (local.get $live) (i32.const 2))))
    (local.set $slots (i32.const 8))
    (block $big
      (loop $double
        (br_if $big (i32.ge_u (i32.mul (local.get $slots) (i32.const 2)) (i32.mul (local.get $cap) (i32.const 3))))
        (local.set $slots (i32.shl (local.get $slots) (i32.const 1)))
        (br $double)))
    (local.set $entries (call $alloc (i32.mul (local.get $cap) (local.get $stride)) (i32.const 0)))
    (local.set $index (call $alloc (i32.shl (local.get $slots) (i32.const 2)) (i32.const 0)))
    (memory.fill (local.get $index) (i32.const 0) (i32.shl (local.get $slots) (i32.const 2)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $used)))
        (local.set $from (i32.add (local.get $old) (i32.mul (local.get $i) (local.get $stride))))
        (if (i32.load offset=4 (local.get $from))
          (then
            (memory.copy (i32.add (local.get $entries) (i32.mul (local.get $n) (local.get $stride)))
              (local.get $from) (local.get $stride))
            (local.set $n (i32.add (local.get $n) (i32.const 1)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (if (local.get $old) (then (call $release (local.get $old) (i32.const 0))))
    (if (i32.load offset=20 (local.get $m))
      (then (call $release (i32.load offset=20 (local.get $m)) (i32.const 0))))
    (i32.store offset=4 (local.get $m) (local.get $n))
    (i32.store offset=8 (local.get $m) (local.get $entries))
    (i32.store offset=16 (local.get $m) (local.get $cap))
    (i32.store offset=20 (local.get $m) (local.get $index))
    (i32.store offset=24 (local.get $m) (i32.sub (local.get $slots) (i32.const 1)))
    (local.set $i (i32.const 0))
    (block $placed
      (loop $place
        (br_if $placed (i32.ge_u (local.get $i) (local.get $n)))
        (call $map_place (local.get $m) (local.get $i))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $place))))

  ;; A new, empty map; `strings` when its keys are strings it owns, `shape`
  ;; its value slots and those that own a buffer.
  (func (export "map_new") (param $strings i32) (param $shape i32) (result i32)
    (local $m i32)
    (local.set $m (call $alloc (i32.const 32) (i32.const 0)))
    (memory.fill (local.get $m) (i32.const 0) (i32.const 32))
    (i32.store offset=12 (local.get $m)
      (i32.or (global.get $MAP) (select (global.get $STRKEY) (i32.const 0) (local.get $strings))))
    (i32.store offset=28 (local.get $m) (local.get $shape))
    (local.get $m))

  ;; The entry of `key`, or -1.
  (func $map_find (param $m i32) (param $key i64) (result i32)
    (local $at i32)
    (local.set $at (call $map_slot (local.get $m) (call $map_hash (local.get $m) (local.get $key)) (local.get $key)))
    (if (result i32) (local.get $at)
      (then (i32.sub (i32.load (local.get $at)) (i32.const 1)))
      (else (i32.const -1))))

  (func (export "map_find_i") (param $m i32) (param $key i64) (result i32)
    (call $map_find (local.get $m) (local.get $key)))

  (func (export "map_find_s") (param $m i32) (param $key i32) (result i32)
    (call $map_find (local.get $m) (i64.extend_i32_u (local.get $key))))

  ;; The entry of `key`, the key taken, made when it is not there: a string
  ;; key already there is released, the one in the map stays, and the
  ;; buffers its value owned are released, for the new value to be stored.
  ;; A new entry's value slots are zero.
  ;; With `lent`, the string key is only lent: the map keeps a copy of it
  ;; when the key is new, and leaves it alone when it is there already, as
  ;; `m.set(word.copy(), …)` asks, with no copy made then released.
  (func $map_put (param $m i32) (param $key i64) (param $lent i32) (result i32)
    (local $hash i32) (local $at i32) (local $e i32) (local $entry i32)
    (local.set $hash (call $map_hash (local.get $m) (local.get $key)))
    (local.set $at (call $map_slot (local.get $m) (local.get $hash) (local.get $key)))
    (if (local.get $at)
      (then
        (local.set $e (i32.sub (i32.load (local.get $at)) (i32.const 1)))
        (call $map_release_values (i32.load offset=28 (local.get $m))
          (call $map_entry (local.get $m) (local.get $e)))
        (if (i32.and (call $map_strings (local.get $m)) (i32.eqz (local.get $lent)))
          (then (call $buf_release (i32.wrap_i64 (local.get $key)) (i32.const 0))))
        (return (local.get $e))))
    (if (local.get $lent)
      (then (local.set $key (i64.extend_i32_u
        (call $buf_clone (i32.wrap_i64 (local.get $key)) (i32.const 0))))))
    (if (i32.ge_u (i32.load offset=4 (local.get $m)) (i32.load offset=16 (local.get $m)))
      (then (call $map_grow (local.get $m))))
    (local.set $e (i32.load offset=4 (local.get $m)))
    (local.set $entry (call $map_entry (local.get $m) (local.get $e)))
    (i32.store (local.get $entry) (local.get $hash))
    (i32.store offset=4 (local.get $entry) (i32.const 1))
    (i64.store offset=8 (local.get $entry) (local.get $key))
    (memory.fill (i32.add (local.get $entry) (i32.const 16)) (i32.const 0)
      (i32.sub (call $map_stride (i32.load offset=28 (local.get $m))) (i32.const 16)))
    (i32.store offset=4 (local.get $m) (i32.add (local.get $e) (i32.const 1)))
    (i32.store (local.get $m) (i32.add (i32.load (local.get $m)) (i32.const 1)))
    (call $map_place (local.get $m) (local.get $e))
    (local.get $e))

  (func (export "map_put_i") (param $m i32) (param $key i64) (result i32)
    (call $map_put (local.get $m) (local.get $key) (i32.const 0)))

  (func (export "map_put_s") (param $m i32) (param $key i32) (result i32)
    (call $map_put (local.get $m) (i64.extend_i32_u (local.get $key)) (i32.const 0)))

  (func (export "map_put_s_lent") (param $m i32) (param $key i32) (result i32)
    (call $map_put (local.get $m) (i64.extend_i32_u (local.get $key)) (i32.const 1)))

  ;; `map_put` when a lookup of `key` gave entry `e`, -1 when it was missing,
  ;; with nothing changed since (decision 0017): the old value's buffers and
  ;; a string key released, without looking the key up again. An entry that
  ;; does not hold the key, which the compiler should never give, is looked
  ;; up as usual.
  (func $map_put_at (param $m i32) (param $e i32) (param $key i64) (param $lent i32) (result i32)
    (local $entry i32)
    (if (i32.and
          (i32.ge_s (local.get $e) (i32.const 0))
          (i32.lt_u (local.get $e) (i32.load offset=4 (local.get $m))))
      (then
        (local.set $entry (call $map_entry (local.get $m) (local.get $e)))
        (if (i32.and
              (i32.load offset=4 (local.get $entry))
              (call $map_same (local.get $m) (i64.load offset=8 (local.get $entry)) (local.get $key)))
          (then
            (call $map_release_values (i32.load offset=28 (local.get $m)) (local.get $entry))
            (if (i32.and (call $map_strings (local.get $m)) (i32.eqz (local.get $lent)))
              (then (call $buf_release (i32.wrap_i64 (local.get $key)) (i32.const 0))))
            (return (local.get $e))))))
    (call $map_put (local.get $m) (local.get $key) (local.get $lent)))

  (func (export "map_put_at_i") (param $m i32) (param $e i32) (param $key i64) (result i32)
    (call $map_put_at (local.get $m) (local.get $e) (local.get $key) (i32.const 0)))

  (func (export "map_put_at_s") (param $m i32) (param $e i32) (param $key i32) (result i32)
    (call $map_put_at (local.get $m) (local.get $e) (i64.extend_i32_u (local.get $key)) (i32.const 0)))

  (func (export "map_put_at_s_lent") (param $m i32) (param $e i32) (param $key i32) (result i32)
    (call $map_put_at (local.get $m) (local.get $e) (i64.extend_i32_u (local.get $key)) (i32.const 1)))

  ;; The address of value slot `slot` of entry `e`.
  (func $map_at (param $m i32) (param $e i32) (param $slot i32) (result i32)
    (i32.add (call $map_entry (local.get $m) (local.get $e))
      (i32.add (i32.const 16) (i32.shl (local.get $slot) (i32.const 3)))))

  ;; Stores a scalar of a value: an integer or a boolean widened to an i64,
  ;; a float as an f64, a buffer the map now owns.
  (func (export "map_store") (param $m i32) (param $e i32) (param $slot i32) (param $v i64)
    (i64.store (call $map_at (local.get $m) (local.get $e) (local.get $slot)) (local.get $v)))

  (func (export "map_store_f") (param $m i32) (param $e i32) (param $slot i32) (param $v f64)
    (f64.store (call $map_at (local.get $m) (local.get $e) (local.get $slot)) (local.get $v)))

  (func (export "map_store_h") (param $m i32) (param $e i32) (param $slot i32) (param $v i32)
    (i64.store (call $map_at (local.get $m) (local.get $e) (local.get $slot))
      (i64.extend_i32_u (local.get $v))))

  ;; A scalar of the value of entry `e`; a buffer, lent.
  (func (export "map_value") (param $m i32) (param $e i32) (param $slot i32) (result i64)
    (i64.load (call $map_at (local.get $m) (local.get $e) (local.get $slot))))

  (func (export "map_value_f") (param $m i32) (param $e i32) (param $slot i32) (result f64)
    (f64.load (call $map_at (local.get $m) (local.get $e) (local.get $slot))))

  (func (export "map_value_h") (param $m i32) (param $e i32) (param $slot i32) (result i32)
    (i32.load (call $map_at (local.get $m) (local.get $e) (local.get $slot))))

  ;; A buffer of entry `e`, lent, or the fallback, lent, when there is no
  ;; entry: `m.get(k).unwrapOr("none")` read without a copy (decision 0069).
  (func (export "map_value_or_h") (param $m i32) (param $e i32) (param $slot i32) (param $fallback i32) (result i32)
    (if (result i32) (i32.lt_s (local.get $e) (i32.const 0))
      (then (local.get $fallback))
      (else (i32.load (call $map_at (local.get $m) (local.get $e) (local.get $slot))))))

  ;; The buffer of a slot, taken: the slot still names it until a store
  ;; replaces it, before the map is read again (decision 0050).
  (func (export "map_take_h") (param $m i32) (param $e i32) (param $slot i32) (result i32)
    (i32.load (call $map_at (local.get $m) (local.get $e) (local.get $slot))))

  ;; The first live entry from `e` on, or -1 past the last: `for…of` walks
  ;; the entries in insertion order, stepping over removed ones. The loop
  ;; cannot change the map, so the entries stay where they are.
  (func (export "map_next") (param $m i32) (param $e i32) (result i32)
    (local $used i32)
    (local.set $used (i32.load offset=4 (local.get $m)))
    (block $done
      (loop $scan
        (br_if $done (i32.ge_u (local.get $e) (local.get $used)))
        (if (i32.load offset=4 (call $map_entry (local.get $m) (local.get $e)))
          (then (return (local.get $e))))
        (local.set $e (i32.add (local.get $e) (i32.const 1)))
        (br $scan)))
    (i32.const -1))

  ;; The key of entry `e`: an integer, or a string's handle, lent.
  (func (export "map_key_i") (param $m i32) (param $e i32) (result i64)
    (i64.load offset=8 (call $map_entry (local.get $m) (local.get $e))))

  (func (export "map_key_s") (param $m i32) (param $e i32) (result i32)
    (i32.wrap_i64 (i64.load offset=8 (call $map_entry (local.get $m) (local.get $e)))))

  ;; Removes `key`: 1 if it was there. Its slot becomes -1, its entry dead,
  ;; and a string key is released.
  (func $map_delete (param $m i32) (param $key i64) (result i32)
    (local $at i32) (local $entry i32)
    (local.set $at (call $map_slot (local.get $m) (call $map_hash (local.get $m) (local.get $key)) (local.get $key)))
    (if (i32.eqz (local.get $at)) (then (return (i32.const 0))))
    (local.set $entry (call $map_entry (local.get $m) (i32.sub (i32.load (local.get $at)) (i32.const 1))))
    (i32.store offset=4 (local.get $entry) (i32.const 0))
    (i32.store (local.get $at) (i32.const -1))
    (i32.store (local.get $m) (i32.sub (i32.load (local.get $m)) (i32.const 1)))
    (if (call $map_strings (local.get $m))
      (then (call $buf_release (i32.wrap_i64 (i64.load offset=8 (local.get $entry))) (i32.const 0))))
    (call $map_release_values (i32.load offset=28 (local.get $m)) (local.get $entry))
    (i32.const 1))

  (func (export "map_delete_i") (param $m i32) (param $key i64) (result i32)
    (call $map_delete (local.get $m) (local.get $key)))

  (func (export "map_delete_s") (param $m i32) (param $key i32) (result i32)
    (call $map_delete (local.get $m) (i64.extend_i32_u (local.get $key))))

  ;; Releases a map's parts: the `used` entries at `entries`, their string
  ;; keys when `strings`, the buffers their values own by `shape`, and the
  ;; index.
  (func $map_free (param $entries i32) (param $used i32) (param $strings i32) (param $index i32)
    (param $shape i32)
    (local $i i32) (local $entry i32)
    (if (i32.or (local.get $strings) (i32.shr_u (local.get $shape) (i32.const 8)))
      (then
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $i) (local.get $used)))
            (local.set $entry (i32.add (local.get $entries)
              (i32.mul (local.get $i) (call $map_stride (local.get $shape)))))
            (if (i32.load offset=4 (local.get $entry))
              (then
                (if (local.get $strings)
                  (then (call $buf_release (i32.wrap_i64 (i64.load offset=8 (local.get $entry))) (i32.const 0))))
                (call $map_release_values (local.get $shape) (local.get $entry))))
            (local.set $i (i32.add (local.get $i) (i32.const 1)))
            (br $next)))))
    (if (local.get $entries) (then (call $release (local.get $entries) (i32.const 0))))
    (if (local.get $index) (then (call $release (local.get $index) (i32.const 0)))))

;; A copy of map `m`: its header, entries and index, then a copy of each
  ;; string key and of each buffer a value owns, for live entries.
  (func $map_clone (param $m i32) (param $site i32) (result i32)
    (local $copy i32) (local $shape i32) (local $stride i32) (local $bytes i32)
    (local $i i32) (local $used i32) (local $entry i32) (local $owned i32) (local $at i32)
    (local.set $copy (call $alloc (i32.const 32) (local.get $site)))
    (memory.copy (local.get $copy) (local.get $m) (i32.const 32))
    (local.set $shape (i32.load offset=28 (local.get $m)))
    (local.set $stride (call $map_stride (local.get $shape)))
    (local.set $used (i32.load offset=4 (local.get $m)))
    (if (i32.eqz (i32.load offset=8 (local.get $m))) (then (return (local.get $copy))))
    (local.set $bytes (i32.mul (i32.load offset=16 (local.get $m)) (local.get $stride)))
    (i32.store offset=8 (local.get $copy) (call $alloc (local.get $bytes) (local.get $site)))
    (memory.copy (i32.load offset=8 (local.get $copy)) (i32.load offset=8 (local.get $m)) (local.get $bytes))
    (local.set $bytes (i32.shl (i32.add (i32.load offset=24 (local.get $m)) (i32.const 1)) (i32.const 2)))
    (i32.store offset=20 (local.get $copy) (call $alloc (local.get $bytes) (local.get $site)))
    (memory.copy (i32.load offset=20 (local.get $copy)) (i32.load offset=20 (local.get $m)) (local.get $bytes))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $used)))
        (local.set $entry (call $map_entry (local.get $copy) (local.get $i)))
        (if (i32.load offset=4 (local.get $entry))
          (then
            (if (call $map_strings (local.get $m))
              (then
                (i64.store offset=8 (local.get $entry)
                  (i64.extend_i32_u (call $buf_clone
                    (i32.wrap_i64 (i64.load offset=8 (local.get $entry))) (local.get $site))))))
            (local.set $owned (i32.shr_u (local.get $shape) (i32.const 8)))
            (local.set $at (i32.add (local.get $entry) (i32.const 16)))
            (block $values
              (loop $value
                (br_if $values (i32.eqz (local.get $owned)))
                (if (i32.and (local.get $owned) (i32.const 1))
                  (then
                    (i64.store (local.get $at)
                      (i64.extend_i32_u (call $buf_clone
                        (i32.wrap_i64 (i64.load (local.get $at))) (local.get $site))))))
                (local.set $owned (i32.shr_u (local.get $owned) (i32.const 1)))
                (local.set $at (i32.add (local.get $at) (i32.const 8)))
                (br $value)))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (local.get $copy))

  ;; Empties the map: its string keys released, its blocks given back.
  (func $map_clear (export "map_clear") (param $m i32)
    (call $map_free (i32.load offset=8 (local.get $m)) (i32.load offset=4 (local.get $m))
      (call $map_strings (local.get $m)) (i32.load offset=20 (local.get $m))
      (i32.load offset=28 (local.get $m)))
    (i32.store (local.get $m) (i32.const 0))
    (i32.store offset=4 (local.get $m) (i32.const 0))
    (i32.store offset=8 (local.get $m) (i32.const 0))
    (i32.store offset=16 (local.get $m) (i32.const 0))
    (i32.store offset=20 (local.get $m) (i32.const 0))
    (i32.store offset=24 (local.get $m) (i32.const 0)))

  ;; A shared value (decision 0032, option r1) of `bytes` bytes that only
  ;; this holder holds: the same block when it is the only one; otherwise a
  ;; copy, the buffers it owns copied and the shared values it holds held
  ;; once more by `buf_clone`, and one fewer holding the original, which
  ;; others still hold.
  (func $shared_unique (export "shared_unique") (param $bytes i32) (param $h i32) (result i32)
    (local $copy i32) (local $n i32) (local $i i32) (local $at i32)
    (if (i32.eq (i32.load offset=4 (local.get $h)) (i32.const 1))
      (then (return (local.get $h))))
    (local.set $copy (call $alloc (local.get $bytes) (i32.const 0)))
    (memory.copy (local.get $copy) (local.get $h) (local.get $bytes))
    (i32.store offset=4 (local.get $copy) (i32.const 1))
    (local.set $n (i32.load offset=8 (local.get $h)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (local.set $at (i32.add (i32.add (local.get $copy) (i32.const 16))
          (i32.shl (local.get $i) (i32.const 3))))
        (i32.store (local.get $at) (call $buf_clone (i32.load (local.get $at)) (i32.const 0)))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $next)))
    (call $buf_release (local.get $h) (i32.const 0))
    (local.get $copy))

  ;; The shared value held at slot `slot` of the shared value `env`, made
  ;; the holder's own where it is held.
  (func (export "shared_unique_slot") (param $bytes i32) (param $env i32) (param $slot i32)
    (local $at i32)
    (local.set $at (i32.add (i32.add (local.get $env) (i32.const 16))
      (i32.shl (local.get $slot) (i32.const 3))))
    (i32.store (local.get $at) (call $shared_unique (local.get $bytes) (i32.load (local.get $at)))))

  ;; The shared value held at element `i` of a column of handles, made the
  ;; holder's own where it is held.
  (func (export "shared_unique_elem") (param $bytes i32) (param $column i32) (param $i i32)
    (local $at i32)
    (local.set $at (i32.add (i32.load offset=8 (local.get $column))
      (i32.shl (local.get $i) (i32.const 2))))
    (i32.store (local.get $at) (call $shared_unique (local.get $bytes) (i32.load (local.get $at)))))

  ;; JSON in owned modules (decision 0067, j1w, prototype). A read keeps its
  ;; state in a cursor, a string of 64 bytes that `json_open` makes and the
  ;; reader releases; at its elements:
  ;;
  ;;   +0 the next byte   +4 the end of the text   +8 its first byte
  ;;   +12 1 once the read failed   +16 1 when a value is not as its type
  ;;   says, 2 when the text is not JSON   +20 the message, a string, or 0
  ;;   +24 the path, a string, or 0   +28 the first byte of the name just
  ;;   read   +32 its length   +36 the byte after it   +40 the bytes of the
  ;;   pieces of messages   +48 a header of 16 bytes, for `str_parse_float`
  ;;
  ;; The pieces, a literal the reader gives: "expected " at 0, ", found " at
  ;; 9, ": " at 17, "the value" at 19, "the text: not JSON, " at 28,
  ;; "nothing" at 48, "..." at 55, "a value" at 58, "unexpected end" at 65,
  ;; "unexpected text at byte " at 79, "[]" at 103. Once a read failed, every
  ;; function does nothing and gives zero, false or an empty string, so that
  ;; the reader's loops end.


  ;; Steps over blanks. A byte above 32 is no blank: compact JSON leaves at
  ;; once, nothing stored; the blanks are tested here, not by a call, a call
  ;; for each byte costing the scanner its time (decision 0067, L2).
  (func $j_ws (param $c i32)
    (local $at i32) (local $end i32) (local $b i32)
    (local.set $at (i32.load (local.get $c)))
    (local.set $end (i32.load offset=4 (local.get $c)))
    (if (i32.ge_u (local.get $at) (local.get $end)) (then (return)))
    (if (i32.gt_u (i32.load8_u (local.get $at)) (i32.const 32)) (then (return)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $at) (local.get $end)))
        (local.set $b (i32.load8_u (local.get $at)))
        (br_if $done (i32.eqz (i32.or
          (i32.or (i32.eq (local.get $b) (i32.const 32)) (i32.eq (local.get $b) (i32.const 9)))
          (i32.or (i32.eq (local.get $b) (i32.const 10)) (i32.eq (local.get $b) (i32.const 13))))))
        (local.set $at (i32.add (local.get $at) (i32.const 1)))
        (br $next)))
    (i32.store (local.get $c) (local.get $at)))

  ;; The text is not JSON: where the cursor is.
  (func $j_bad_text (param $c i32) (result i32)
    (if (i32.eqz (i32.load offset=12 (local.get $c)))
      (then
        (i32.store offset=12 (local.get $c) (i32.const 1))
        (i32.store offset=16 (local.get $c) (i32.const 2))))
    (i32.const 0))


  ;; The end of the number at the cursor, as JSON writes one, or 0.
  (func $j_num_end (param $c i32) (result i32)
    (local $p i32) (local $end i32) (local $b i32)
    (local.set $p (i32.load (local.get $c)))
    (local.set $end (i32.load offset=4 (local.get $c)))
    (if (i32.and (i32.lt_u (local.get $p) (local.get $end))
          (i32.eq (i32.load8_u (local.get $p)) (i32.const 45)))
      (then (local.set $p (i32.add (local.get $p) (i32.const 1)))))
    (if (i32.ge_u (local.get $p) (local.get $end)) (then (return (i32.const 0))))
    (local.set $b (i32.load8_u (local.get $p)))
    (if (i32.eq (local.get $b) (i32.const 48))
      (then (local.set $p (i32.add (local.get $p) (i32.const 1))))
      (else
        (if (i32.eqz (i32.lt_u (i32.sub (local.get $b) (i32.const 48)) (i32.const 10))) (then (return (i32.const 0))))
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $p) (local.get $end)))
            (br_if $done (i32.eqz (i32.lt_u (i32.sub (i32.load8_u (local.get $p)) (i32.const 48)) (i32.const 10))))
            (local.set $p (i32.add (local.get $p) (i32.const 1)))
            (br $next)))))
    (if (i32.and (i32.lt_u (local.get $p) (local.get $end))
          (i32.eq (i32.load8_u (local.get $p)) (i32.const 46)))
      (then
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (if (i32.or (i32.ge_u (local.get $p) (local.get $end))
              (i32.eqz (i32.lt_u (i32.sub (i32.load8_u (local.get $p)) (i32.const 48)) (i32.const 10))))
          (then (return (i32.const 0))))
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $p) (local.get $end)))
            (br_if $done (i32.eqz (i32.lt_u (i32.sub (i32.load8_u (local.get $p)) (i32.const 48)) (i32.const 10))))
            (local.set $p (i32.add (local.get $p) (i32.const 1)))
            (br $next)))))
    (if (i32.and (i32.lt_u (local.get $p) (local.get $end))
          (i32.eq (i32.or (i32.load8_u (local.get $p)) (i32.const 32)) (i32.const 101)))
      (then
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (if (i32.lt_u (local.get $p) (local.get $end))
          (then
            (local.set $b (i32.load8_u (local.get $p)))
            (if (i32.or (i32.eq (local.get $b) (i32.const 43)) (i32.eq (local.get $b) (i32.const 45)))
              (then (local.set $p (i32.add (local.get $p) (i32.const 1)))))))
        (if (i32.or (i32.ge_u (local.get $p) (local.get $end))
              (i32.eqz (i32.lt_u (i32.sub (i32.load8_u (local.get $p)) (i32.const 48)) (i32.const 10))))
          (then (return (i32.const 0))))
        (block $done
          (loop $next
            (br_if $done (i32.ge_u (local.get $p) (local.get $end)))
            (br_if $done (i32.eqz (i32.lt_u (i32.sub (i32.load8_u (local.get $p)) (i32.const 48)) (i32.const 10))))
            (local.set $p (i32.add (local.get $p) (i32.const 1)))
            (br $next)))))
    (local.get $p))

  ;; The number from the cursor to `e`, read as `str_parse_float` reads one.
  (func $j_number (param $c i32) (param $e i32) (result f64)
    (i32.store offset=48 (local.get $c) (i32.sub (local.get $e) (i32.load (local.get $c))))
    (i32.store offset=56 (local.get $c) (i32.load (local.get $c)))
    (call $str_parse_float (i32.add (local.get $c) (i32.const 48))))

  ;; Steps over the string at the cursor, its `"` included; 0 when it is not
  ;; one as JSON writes it.
  (func $j_skip_str (param $c i32) (result i32)
    (local $at i32) (local $end i32) (local $b i32) (local $k i32)
    (local.set $at (i32.add (i32.load (local.get $c)) (i32.const 1)))
    (local.set $end (i32.load offset=4 (local.get $c)))
    (block $bad
      (loop $next
        (br_if $bad (i32.ge_u (local.get $at) (local.get $end)))
        (local.set $b (i32.load8_u (local.get $at)))
        (if (i32.eq (local.get $b) (i32.const 34))
          (then
            (i32.store (local.get $c) (i32.add (local.get $at) (i32.const 1)))
            (return (i32.const 1))))
        (br_if $bad (i32.lt_u (local.get $b) (i32.const 32)))
        (if (i32.eq (local.get $b) (i32.const 92))
          (then
            (local.set $at (i32.add (local.get $at) (i32.const 1)))
            (br_if $bad (i32.ge_u (local.get $at) (local.get $end)))
            (local.set $b (i32.load8_u (local.get $at)))
            (if (i32.eq (local.get $b) (i32.const 117))
              (then
                (br_if $bad (i32.gt_u (i32.add (local.get $at) (i32.const 5)) (local.get $end)))
                (local.set $k (i32.const 1))
                (block $hex
                  (loop $digit
                    (br_if $hex (i32.gt_u (local.get $k) (i32.const 4)))
                    (br_if $bad (i32.lt_s
                      (call $j_hex (i32.load8_u (i32.add (local.get $at) (local.get $k)))) (i32.const 0)))
                    (local.set $k (i32.add (local.get $k) (i32.const 1)))
                    (br $digit)))
                (local.set $at (i32.add (local.get $at) (i32.const 5)))
                (br $next)))
            ;; " \ / b f n r t
            (br_if $bad (i32.eqz (i32.or (i32.or
              (i32.or (i32.eq (local.get $b) (i32.const 34)) (i32.eq (local.get $b) (i32.const 92)))
              (i32.or (i32.eq (local.get $b) (i32.const 47)) (i32.eq (local.get $b) (i32.const 98))))
              (i32.or
                (i32.or (i32.eq (local.get $b) (i32.const 102)) (i32.eq (local.get $b) (i32.const 110)))
                (i32.or (i32.eq (local.get $b) (i32.const 114)) (i32.eq (local.get $b) (i32.const 116)))))))))
        (local.set $at (i32.add (local.get $at) (i32.const 1)))
        (br $next)))
    (i32.store (local.get $c) (local.get $at))
    (call $j_bad_text (local.get $c)))

  ;; A hexadecimal digit's value, or -1.
  (func $j_hex (param $b i32) (result i32)
    (if (i32.lt_u (i32.sub (local.get $b) (i32.const 48)) (i32.const 10)) (then (return (i32.sub (local.get $b) (i32.const 48)))))
    (local.set $b (i32.or (local.get $b) (i32.const 32)))
    (if (i32.lt_u (i32.sub (local.get $b) (i32.const 97)) (i32.const 6))
      (then (return (i32.sub (local.get $b) (i32.const 87)))))
    (i32.const -1))

  ;; Whether the 4 bytes at the cursor are `word`, little-endian.
  (func $j_word (param $c i32) (param $word i32) (result i32)
    (i32.and
      (i32.le_u (i32.add (i32.load (local.get $c)) (i32.const 4)) (i32.load offset=4 (local.get $c)))
      (i32.eq (i32.load (i32.load (local.get $c))) (local.get $word))))

  ;; Steps over the value at the cursor, checking that it is JSON; 0 when it
  ;; is not, the text then marked as not JSON where the cursor stopped.
  (func $j_skip (param $c i32) (param $depth i32) (result i32)
    (local $b i32) (local $e i32) (local $close i32)
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (i32.gt_u (local.get $depth) (i32.const 512)) (then (return (call $j_bad_text (local.get $c)))))
    (local.set $b (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))))
    (if (i32.eq (local.get $b) (i32.const 34)) (then (return (call $j_skip_str (local.get $c)))))
    (if (i32.or (i32.eq (local.get $b) (i32.const 123)) (i32.eq (local.get $b) (i32.const 91)))
      (then
        (local.set $close (i32.add (local.get $b) (i32.const 2)))
        (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 1)))
        (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
        (if (i32.eq (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))) (local.get $close))
          (then
            (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 1)))
            (return (i32.const 1))))
        (loop $member
          (if (i32.eq (local.get $b) (i32.const 123))
            (then
              (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
              (if (i32.ne (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))) (i32.const 34))
                (then (return (call $j_bad_text (local.get $c)))))
              (if (i32.eqz (call $j_skip_str (local.get $c))) (then (return (i32.const 0))))
              (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
              (if (i32.ne (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))) (i32.const 58))
                (then (return (call $j_bad_text (local.get $c)))))
              (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 1)))))
          (if (i32.eqz (call $j_skip (local.get $c) (i32.add (local.get $depth) (i32.const 1))))
            (then (return (i32.const 0))))
          (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
          (local.set $e (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))))
          (if (i32.eq (local.get $e) (i32.const 44))
            (then
              (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 1)))
              (br $member))))
        (if (i32.ne (local.get $e) (local.get $close)) (then (return (call $j_bad_text (local.get $c)))))
        (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 1)))
        (return (i32.const 1))))
    ;; true, false, null
    (if (i32.or (call $j_word (local.get $c) (i32.const 0x65757274))
          (call $j_word (local.get $c) (i32.const 0x6c6c756e)))
      (then
        (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 4)))
        (return (i32.const 1))))
    (if (i32.and (call $j_word (local.get $c) (i32.const 0x736c6166))
          (i32.lt_u (i32.add (i32.load (local.get $c)) (i32.const 4)) (i32.load offset=4 (local.get $c))))
      (then
        (if (i32.eq (i32.load8_u offset=4 (i32.load (local.get $c))) (i32.const 101))
          (then
            (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 5)))
            (return (i32.const 1))))))
    (local.set $e (call $j_num_end (local.get $c)))
    (if (local.get $e)
      (then
        (i32.store (local.get $c) (local.get $e))
        (return (i32.const 1))))
    (call $j_bad_text (local.get $c)))

  (func (export "json_open") (param $text i32) (param $pieces i32) (result i32)
    (local $cur i32) (local $c i32)
    (local.set $cur (call $buf_new (i32.const 64) (i32.const 1) (i32.const 0)))
    (i32.store (local.get $cur) (i32.const 64))
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (memory.fill (local.get $c) (i32.const 0) (i32.const 64))
    (i32.store (local.get $c) (i32.load offset=8 (local.get $text)))
    (i32.store offset=4 (local.get $c)
      (i32.add (i32.load offset=8 (local.get $text)) (i32.load (local.get $text))))
    (i32.store offset=8 (local.get $c) (i32.load offset=8 (local.get $text)))
    (i32.store offset=40 (local.get $c) (i32.load offset=8 (local.get $pieces)))
    (local.get $cur))

  (func (export "json_eat") (param $cur i32) (param $ch i32) (result i32)
    (local $c i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return (i32.const 0))))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (i32.ne (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))) (local.get $ch)) (then (return (i32.const 0))))
    (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 1)))
    (i32.const 1))

  ;; Whether a string is at the cursor: its bytes noted as the name, the
  ;; cursor left before it.
  (func $j_name (param $c i32) (result i32)
    (local $save i32)
    (if (i32.load offset=12 (local.get $c)) (then (return (i32.const 0))))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (i32.ne (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))) (i32.const 34)) (then (return (i32.const 0))))
    (local.set $save (i32.load (local.get $c)))
    (if (i32.eqz (call $j_skip_str (local.get $c))) (then (return (i32.const 0))))
    (i32.store offset=28 (local.get $c) (i32.add (local.get $save) (i32.const 1)))
    (i32.store offset=32 (local.get $c)
      (i32.sub (i32.sub (i32.load (local.get $c)) (local.get $save)) (i32.const 2)))
    (i32.store offset=36 (local.get $c) (i32.load (local.get $c)))
    (i32.store (local.get $c) (local.get $save))
    (i32.const 1))
  (func (export "json_name") (param $cur i32) (result i32)
    (call $j_name (i32.load offset=8 (local.get $cur))))

  (func (export "json_take") (param $cur i32)
    (local $c i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return)))
    (i32.store (local.get $c) (i32.load offset=36 (local.get $c))))

  ;; A key and its `:`.
  (func (export "json_key") (param $cur i32) (result i32)
    (local $c i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.eqz (call $j_name (local.get $c)))
      (then (return (call $j_bad_text (local.get $c)))))
    (i32.store (local.get $c) (i32.load offset=36 (local.get $c)))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (i32.ne (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))) (i32.const 58))
      (then (return (call $j_bad_text (local.get $c)))))
    (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 1)))
    (i32.const 1))

  (func (export "json_key_is") (param $cur i32) (param $name i32) (result i32)
    (local $c i32) (local $n i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (local.set $n (i32.load (local.get $name)))
    (if (i32.ne (i32.load offset=32 (local.get $c)) (local.get $n)) (then (return (i32.const 0))))
    (call $same (i32.load offset=28 (local.get $c)) (i32.load offset=8 (local.get $name)) (local.get $n)))

  ;; Adds piece `at`, `n` bytes, to the string `h`.
  (func $j_piece (param $c i32) (param $h i32) (param $at i32) (param $n i32)
    (call $str_add (local.get $h) (i32.add (i32.load offset=40 (local.get $c)) (local.get $at)) (local.get $n)))

  ;; The value at the cursor is not `what`: "expected what, found value".
  (func $j_expected (param $c i32) (param $what i32)
    (local $start i32) (local $n i32) (local $msg i32)
    (if (i32.load offset=12 (local.get $c)) (then (return)))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (local.set $start (i32.load (local.get $c)))
    (if (i32.eqz (call $j_skip (local.get $c) (i32.const 0))) (then (return)))
    (local.set $n (i32.sub (i32.load (local.get $c)) (local.get $start)))
    (local.set $msg (call $str_from (i32.load offset=40 (local.get $c)) (i32.const 9)))
    (call $str_add (local.get $msg) (i32.load offset=8 (local.get $what)) (i32.load (local.get $what)))
    (call $j_piece (local.get $c) (local.get $msg) (i32.const 9) (i32.const 8))
    (if (i32.gt_u (local.get $n) (i32.const 40))
      (then
        (call $str_add (local.get $msg) (local.get $start) (i32.const 37))
        (call $j_piece (local.get $c) (local.get $msg) (i32.const 55) (i32.const 3)))
      (else (call $str_add (local.get $msg) (local.get $start) (local.get $n))))
    (i32.store (local.get $c) (local.get $start))
    (i32.store offset=12 (local.get $c) (i32.const 1))
    (i32.store offset=16 (local.get $c) (i32.const 1))
    (i32.store offset=20 (local.get $c) (local.get $msg)))
  (func (export "json_expected") (param $cur i32) (param $what i32)
    (call $j_expected (i32.load offset=8 (local.get $cur)) (local.get $what)))

  ;; A field `name` that is not in the object.
  (func (export "json_missing") (param $cur i32) (param $name i32)
    (local $c i32) (local $msg i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return)))
    (local.set $msg (call $str_from (i32.load offset=40 (local.get $c)) (i32.const 9)))
    (call $j_piece (local.get $c) (local.get $msg) (i32.const 58) (i32.const 7))
    (call $j_piece (local.get $c) (local.get $msg) (i32.const 9) (i32.const 8))
    (call $j_piece (local.get $c) (local.get $msg) (i32.const 48) (i32.const 7))
    (i32.store offset=12 (local.get $c) (i32.const 1))
    (i32.store offset=16 (local.get $c) (i32.const 1))
    (i32.store offset=20 (local.get $c) (local.get $msg))
    (i32.store offset=24 (local.get $c)
      (call $str_from (i32.load offset=8 (local.get $name)) (i32.load (local.get $name)))))

  ;; A number, `what` when there is none.
  (func (export "json_float") (param $cur i32) (param $what i32) (result f64)
    (local $c i32) (local $b i32) (local $e i32) (local $x f64)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return (f64.const 0))))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (local.set $b (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))))
    (if (i32.or (i32.eq (local.get $b) (i32.const 45)) (i32.lt_u (i32.sub (local.get $b) (i32.const 48)) (i32.const 10)))
      (then
        (local.set $e (call $j_num_end (local.get $c)))
        (if (i32.eqz (local.get $e))
          (then (drop (call $j_bad_text (local.get $c))) (return (f64.const 0))))
        (local.set $x (call $j_number (local.get $c) (local.get $e)))
        (i32.store (local.get $c) (local.get $e))
        (return (local.get $x))))
    (call $j_expected (local.get $c) (local.get $what))
    (f64.const 0))

  ;; An integer of the type `code` names, read as a number is, `what`
  ;; otherwise: 0 i32, 1 i8, 2 i16, 3 u8, 4 u16, 5 u32, 6 i64 (to 2^53 - 1).
  ;; A code, not two bounds: `(i32, i32, i32) -> f64` is a signature the
  ;; runtime has already, and every module keeps the runtime's types.
  (func (export "json_int") (param $cur i32) (param $what i32) (param $code i32) (result f64)
    (local $c i32) (local $b i32) (local $e i32) (local $x f64) (local $lo f64) (local $hi f64)
    (local.set $lo (f64.const -2147483648))
    (local.set $hi (f64.const 2147483647))
    (if (i32.eq (local.get $code) (i32.const 1))
      (then (local.set $lo (f64.const -128)) (local.set $hi (f64.const 127))))
    (if (i32.eq (local.get $code) (i32.const 2))
      (then (local.set $lo (f64.const -32768)) (local.set $hi (f64.const 32767))))
    (if (i32.eq (local.get $code) (i32.const 3))
      (then (local.set $lo (f64.const 0)) (local.set $hi (f64.const 255))))
    (if (i32.eq (local.get $code) (i32.const 4))
      (then (local.set $lo (f64.const 0)) (local.set $hi (f64.const 65535))))
    (if (i32.eq (local.get $code) (i32.const 5))
      (then (local.set $lo (f64.const 0)) (local.set $hi (f64.const 4294967295))))
    (if (i32.eq (local.get $code) (i32.const 6))
      (then (local.set $lo (f64.const -9007199254740991)) (local.set $hi (f64.const 9007199254740991))))
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return (f64.const 0))))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (local.set $b (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))))
    (if (i32.or (i32.eq (local.get $b) (i32.const 45)) (i32.lt_u (i32.sub (local.get $b) (i32.const 48)) (i32.const 10)))
      (then
        (local.set $e (call $j_num_end (local.get $c)))
        (if (i32.eqz (local.get $e))
          (then (drop (call $j_bad_text (local.get $c))) (return (f64.const 0))))
        (local.set $x (call $j_number (local.get $c) (local.get $e)))
        (if (i32.and (f64.eq (f64.trunc (local.get $x)) (local.get $x))
              (i32.and (f64.ge (local.get $x) (local.get $lo)) (f64.le (local.get $x) (local.get $hi))))
          (then
            (i32.store (local.get $c) (local.get $e))
            (return (f64.add (local.get $x) (f64.const 0)))))))
    (call $j_expected (local.get $c) (local.get $what))
    (f64.const 0))

  (func (export "json_bool") (param $cur i32) (param $what i32) (result i32)
    (local $c i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return (i32.const 0))))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (call $j_word (local.get $c) (i32.const 0x65757274))
      (then
        (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 4)))
        (return (i32.const 1))))
    (if (i32.and (call $j_word (local.get $c) (i32.const 0x736c6166))
          (i32.lt_u (i32.add (i32.load (local.get $c)) (i32.const 4)) (i32.load offset=4 (local.get $c))))
      (then
        (if (i32.eq (i32.load8_u offset=4 (i32.load (local.get $c))) (i32.const 101))
          (then
            (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 5)))
            (return (i32.const 0))))))
    (call $j_expected (local.get $c) (local.get $what))
    (i32.const 0))

  ;; Whether `null` is at the cursor, stepped over; true once the read failed,
  ;; so that an option reads nothing more.
  (func (export "json_null") (param $cur i32) (result i32)
    (local $c i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return (i32.const 1))))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (call $j_word (local.get $c) (i32.const 0x6c6c756e))
      (then
        (i32.store (local.get $c) (i32.add (i32.load (local.get $c)) (i32.const 4)))
        (return (i32.const 1))))
    (i32.const 0))

  ;; Writes the code point `cp` as UTF-8 at `p`; the byte after it.
  (func $j_utf8 (param $p i32) (param $cp i32) (result i32)
    (if (i32.lt_u (local.get $cp) (i32.const 0x80))
      (then (i32.store8 (local.get $p) (local.get $cp)) (return (i32.add (local.get $p) (i32.const 1)))))
    (if (i32.lt_u (local.get $cp) (i32.const 0x800))
      (then
        (i32.store8 (local.get $p) (i32.or (i32.const 0xC0) (i32.shr_u (local.get $cp) (i32.const 6))))
        (i32.store8 offset=1 (local.get $p) (i32.or (i32.const 0x80) (i32.and (local.get $cp) (i32.const 0x3F))))
        (return (i32.add (local.get $p) (i32.const 2)))))
    (if (i32.lt_u (local.get $cp) (i32.const 0x10000))
      (then
        (i32.store8 (local.get $p) (i32.or (i32.const 0xE0) (i32.shr_u (local.get $cp) (i32.const 12))))
        (i32.store8 offset=1 (local.get $p)
          (i32.or (i32.const 0x80) (i32.and (i32.shr_u (local.get $cp) (i32.const 6)) (i32.const 0x3F))))
        (i32.store8 offset=2 (local.get $p) (i32.or (i32.const 0x80) (i32.and (local.get $cp) (i32.const 0x3F))))
        (return (i32.add (local.get $p) (i32.const 3)))))
    (i32.store8 (local.get $p) (i32.or (i32.const 0xF0) (i32.shr_u (local.get $cp) (i32.const 18))))
    (i32.store8 offset=1 (local.get $p)
      (i32.or (i32.const 0x80) (i32.and (i32.shr_u (local.get $cp) (i32.const 12)) (i32.const 0x3F))))
    (i32.store8 offset=2 (local.get $p)
      (i32.or (i32.const 0x80) (i32.and (i32.shr_u (local.get $cp) (i32.const 6)) (i32.const 0x3F))))
    (i32.store8 offset=3 (local.get $p) (i32.or (i32.const 0x80) (i32.and (local.get $cp) (i32.const 0x3F))))
    (i32.add (local.get $p) (i32.const 4)))

  ;; The four hexadecimal digits at `p`.
  (func $j_hex4 (param $p i32) (result i32)
    (i32.or (i32.or
      (i32.shl (call $j_hex (i32.load8_u (local.get $p))) (i32.const 12))
      (i32.shl (call $j_hex (i32.load8_u offset=1 (local.get $p))) (i32.const 8)))
      (i32.or
        (i32.shl (call $j_hex (i32.load8_u offset=2 (local.get $p))) (i32.const 4))
        (call $j_hex (i32.load8_u offset=3 (local.get $p))))))

  ;; A string, its escapes read; `what` when there is none. A lone surrogate
  ;; becomes U+FFFD, as a string JavaScript gives does.
  (func (export "json_str") (param $cur i32) (param $what i32) (result i32)
    (local $c i32) (local $save i32) (local $p i32) (local $end i32) (local $h i32)
    (local $q i32) (local $b i32) (local $cp i32) (local $lo i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return (call $str_from (i32.const 0) (i32.const 0)))))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (i32.ne (if (result i32) (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (i32.load8_u (i32.load (local.get $c)))) (else (i32.const -1))) (i32.const 34))
      (then
        (call $j_expected (local.get $c) (local.get $what))
        (return (call $str_from (i32.const 0) (i32.const 0)))))
    (local.set $save (i32.load (local.get $c)))
    (if (i32.eqz (call $j_skip_str (local.get $c)))
      (then (return (call $str_from (i32.const 0) (i32.const 0)))))
    (local.set $p (i32.add (local.get $save) (i32.const 1)))
    (local.set $end (i32.sub (i32.load (local.get $c)) (i32.const 1)))
    (if (i32.lt_s (call $find_byte (local.get $p) (i32.const 0) (i32.sub (local.get $end) (local.get $p)) (i32.const 92))
          (i32.const 0))
      (then (return (call $str_from (local.get $p) (i32.sub (local.get $end) (local.get $p))))))
    (local.set $h (call $buf_new (i32.sub (local.get $end) (local.get $p)) (i32.const 1) (i32.const 0)))
    (local.set $q (i32.load offset=8 (local.get $h)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $p) (local.get $end)))
        (local.set $b (i32.load8_u (local.get $p)))
        (if (i32.ne (local.get $b) (i32.const 92))
          (then
            (i32.store8 (local.get $q) (local.get $b))
            (local.set $q (i32.add (local.get $q) (i32.const 1)))
            (local.set $p (i32.add (local.get $p) (i32.const 1)))
            (br $next)))
        (local.set $b (i32.load8_u offset=1 (local.get $p)))
        (local.set $p (i32.add (local.get $p) (i32.const 2)))
        (if (i32.eq (local.get $b) (i32.const 117))
          (then
            (local.set $cp (call $j_hex4 (local.get $p)))
            (local.set $p (i32.add (local.get $p) (i32.const 4)))
            (if (i32.eq (i32.and (local.get $cp) (i32.const 0xFC00)) (i32.const 0xD800))
              (then
                (local.set $lo (i32.const -1))
                (if (i32.and (i32.le_u (i32.add (local.get $p) (i32.const 6)) (local.get $end))
                      (i32.eq (i32.load16_u (local.get $p)) (i32.const 0x755C)))
                  (then (local.set $lo (call $j_hex4 (i32.add (local.get $p) (i32.const 2))))))
                (if (i32.eq (i32.and (local.get $lo) (i32.const 0xFC00)) (i32.const 0xDC00))
                  (then
                    (local.set $cp (i32.add (i32.const 0x10000)
                      (i32.or (i32.shl (i32.and (local.get $cp) (i32.const 0x3FF)) (i32.const 10))
                        (i32.and (local.get $lo) (i32.const 0x3FF)))))
                    (local.set $p (i32.add (local.get $p) (i32.const 6))))
                  (else (local.set $cp (i32.const 0xFFFD))))))
            (if (i32.eq (i32.and (local.get $cp) (i32.const 0xFC00)) (i32.const 0xDC00))
              (then (local.set $cp (i32.const 0xFFFD))))
            (local.set $q (call $j_utf8 (local.get $q) (local.get $cp)))
            (br $next)))
        ;; b f n r t, or the byte itself: " \ /
        (local.set $b
          (if (result i32) (i32.eq (local.get $b) (i32.const 98)) (then (i32.const 8))
            (else (if (result i32) (i32.eq (local.get $b) (i32.const 102)) (then (i32.const 12))
              (else (if (result i32) (i32.eq (local.get $b) (i32.const 110)) (then (i32.const 10))
                (else (if (result i32) (i32.eq (local.get $b) (i32.const 114)) (then (i32.const 13))
                  (else (if (result i32) (i32.eq (local.get $b) (i32.const 116)) (then (i32.const 9))
                    (else (local.get $b))))))))))))
        (i32.store8 (local.get $q) (local.get $b))
        (local.set $q (i32.add (local.get $q) (i32.const 1)))
        (br $next)))
    (i32.store (local.get $h) (i32.sub (local.get $q) (i32.load offset=8 (local.get $h))))
    (local.get $h))

  ;; Steps over a value the type does not name: a key it does not know.
  (func (export "json_skip") (param $cur i32)
    (local $c i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return)))
    (drop (call $j_skip (local.get $c) (i32.const 0))))

  (func (export "json_failed") (param $cur i32) (result i32)
    (i32.load offset=12 (i32.load offset=8 (local.get $cur))))

  ;; Puts `name` before the path of a value that is not as its type says.
  (func (export "json_path_key") (param $cur i32) (param $name i32)
    (local $c i32) (local $old i32) (local $new i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.ne (i32.load offset=16 (local.get $c)) (i32.const 1)) (then (return)))
    (local.set $old (i32.load offset=24 (local.get $c)))
    (local.set $new (call $str_from (i32.load offset=8 (local.get $name)) (i32.load (local.get $name))))
    (if (local.get $old)
      (then
        (if (i32.and (i32.ne (i32.load (local.get $old)) (i32.const 0))
              (i32.ne (i32.load8_u (i32.load offset=8 (local.get $old))) (i32.const 91)))
          (then (call $j_piece (local.get $c) (local.get $new) (i32.const 55) (i32.const 1))))
        (call $str_add (local.get $new) (i32.load offset=8 (local.get $old)) (i32.load (local.get $old)))
        (call $buf_release (local.get $old) (i32.const 0))))
    (i32.store offset=24 (local.get $c) (local.get $new)))

  ;; Puts `[i]` before the path.
  (func (export "json_path_index") (param $cur i32) (param $i i32)
    (local $c i32) (local $old i32) (local $new i32) (local $d i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.ne (i32.load offset=16 (local.get $c)) (i32.const 1)) (then (return)))
    (local.set $old (i32.load offset=24 (local.get $c)))
    (local.set $new (call $str_from (i32.add (i32.load offset=40 (local.get $c)) (i32.const 103)) (i32.const 1)))
    (local.set $d (call $fmt_int (i64.extend_i32_s (local.get $i))))
    (call $str_add (local.get $new) (i32.load offset=8 (local.get $d)) (i32.load (local.get $d)))
    (call $buf_release (local.get $d) (i32.const 0))
    (call $j_piece (local.get $c) (local.get $new) (i32.const 104) (i32.const 1))
    (if (local.get $old)
      (then
        ;; `[1].id`: a key after an index takes its dot.
        (if (i32.and (i32.ne (i32.load (local.get $old)) (i32.const 0))
              (i32.ne (i32.load8_u (i32.load offset=8 (local.get $old))) (i32.const 91)))
          (then (call $j_piece (local.get $c) (local.get $new) (i32.const 55) (i32.const 1))))
        (call $str_add (local.get $new) (i32.load offset=8 (local.get $old)) (i32.load (local.get $old)))
        (call $buf_release (local.get $old) (i32.const 0))))
    (i32.store offset=24 (local.get $c) (local.get $new)))

;; Appends `s` to `out` in quotes, escaped as `JSON.stringify` escapes a
  ;; string: `"` and `\`, the five short escapes, any other byte below 32 as
  ;; `\u00XX` in lower case; room for the worst first, six bytes each.
  (func (export "json_quote") (param $out i32) (param $s i32)
    (local $p i32) (local $end i32) (local $q i32) (local $b i32) (local $e i32)
    (call $buf_reserve (local.get $out)
      (i32.add (i32.mul (i32.load (local.get $s)) (i32.const 6)) (i32.const 2))
      (i32.const 1) (i32.const 0))
    (local.set $p (i32.load offset=8 (local.get $s)))
    (local.set $end (i32.add (local.get $p) (i32.load (local.get $s))))
    (local.set $q (i32.add (i32.load offset=8 (local.get $out)) (i32.load (local.get $out))))
    (i32.store8 (local.get $q) (i32.const 34))
    (local.set $q (i32.add (local.get $q) (i32.const 1)))
    (block $done
      (loop $next
        (br_if $done (i32.ge_u (local.get $p) (local.get $end)))
        (local.set $b (i32.load8_u (local.get $p)))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        (if (i32.or (i32.eq (local.get $b) (i32.const 34)) (i32.eq (local.get $b) (i32.const 92)))
          (then
            (i32.store8 (local.get $q) (i32.const 92))
            (i32.store8 offset=1 (local.get $q) (local.get $b))
            (local.set $q (i32.add (local.get $q) (i32.const 2)))
            (br $next)))
        (if (i32.ge_u (local.get $b) (i32.const 32))
          (then
            (i32.store8 (local.get $q) (local.get $b))
            (local.set $q (i32.add (local.get $q) (i32.const 1)))
            (br $next)))
        (i32.store8 (local.get $q) (i32.const 92))
        ;; b f n r t
        (local.set $e
          (if (result i32) (i32.eq (local.get $b) (i32.const 8)) (then (i32.const 98))
            (else (if (result i32) (i32.eq (local.get $b) (i32.const 12)) (then (i32.const 102))
              (else (if (result i32) (i32.eq (local.get $b) (i32.const 10)) (then (i32.const 110))
                (else (if (result i32) (i32.eq (local.get $b) (i32.const 13)) (then (i32.const 114))
                  (else (if (result i32) (i32.eq (local.get $b) (i32.const 9)) (then (i32.const 116))
                    (else (i32.const 0))))))))))))
        (if (local.get $e)
          (then
            (i32.store8 offset=1 (local.get $q) (local.get $e))
            (local.set $q (i32.add (local.get $q) (i32.const 2)))
            (br $next)))
        (i32.store8 offset=1 (local.get $q) (i32.const 117))
        (i32.store8 offset=2 (local.get $q) (i32.const 48))
        (i32.store8 offset=3 (local.get $q) (i32.const 48))
        (i32.store8 offset=4 (local.get $q) (i32.add (i32.const 48) (i32.shr_u (local.get $b) (i32.const 4))))
        (local.set $e (i32.and (local.get $b) (i32.const 15)))
        (i32.store8 offset=5 (local.get $q)
          (i32.add (local.get $e) (select (i32.const 87) (i32.const 48) (i32.ge_u (local.get $e) (i32.const 10)))))
        (local.set $q (i32.add (local.get $q) (i32.const 6)))
        (br $next)))
    (i32.store8 (local.get $q) (i32.const 34))
    (local.set $q (i32.add (local.get $q) (i32.const 1)))
    (i32.store (local.get $out) (i32.sub (local.get $q) (i32.load offset=8 (local.get $out)))))

    ;; Nothing but blanks after the value.
  (func (export "json_end") (param $cur i32)
    (local $c i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (if (i32.load offset=12 (local.get $c)) (then (return)))
    (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
    (if (i32.ne (i32.load (local.get $c)) (i32.load offset=4 (local.get $c)))
      (then (drop (call $j_bad_text (local.get $c))))))

  ;; The error of a read that failed, a new string: the text's when it is not
  ;; JSON, as `JSON.parse` would find before any value is checked; otherwise
  ;; the path, or "the value", then the message.
  (func (export "json_error") (param $cur i32) (result i32)
    (local $c i32) (local $msg i32) (local $path i32) (local $out i32) (local $ok i32) (local $at i32)
    (local.set $c (i32.load offset=8 (local.get $cur)))
    (local.set $msg (i32.load offset=20 (local.get $c)))
    (local.set $path (i32.load offset=24 (local.get $c)))
    ;; The whole text read again, from its start.
    (i32.store (local.get $c) (i32.load offset=8 (local.get $c)))
    (i32.store offset=12 (local.get $c) (i32.const 0))
    (i32.store offset=16 (local.get $c) (i32.const 0))
    (local.set $ok (call $j_skip (local.get $c) (i32.const 0)))
    (if (local.get $ok)
      (then
        (if (i32.lt_u (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))) (then (if (i32.le_u (i32.load8_u (i32.load (local.get $c))) (i32.const 32)) (then (call $j_ws (local.get $c))))))
        (local.set $ok (i32.eq (i32.load (local.get $c)) (i32.load offset=4 (local.get $c))))))
    (if (i32.and (local.get $ok) (i32.ne (local.get $msg) (i32.const 0)))
      (then
        (if (i32.and (i32.ne (local.get $path) (i32.const 0))
              (i32.ne (i32.load (local.get $path)) (i32.const 0)))
          (then (local.set $out (call $str_from (i32.load offset=8 (local.get $path)) (i32.load (local.get $path)))))
          (else (local.set $out (call $str_from (i32.add (i32.load offset=40 (local.get $c)) (i32.const 19)) (i32.const 9)))))
        (call $j_piece (local.get $c) (local.get $out) (i32.const 17) (i32.const 2))
        (call $str_add (local.get $out) (i32.load offset=8 (local.get $msg)) (i32.load (local.get $msg))))
      (else
        (local.set $out (call $str_from (i32.add (i32.load offset=40 (local.get $c)) (i32.const 28)) (i32.const 20)))
        (local.set $at (i32.load (local.get $c)))
        (if (i32.ge_u (local.get $at) (i32.load offset=4 (local.get $c)))
          (then (call $j_piece (local.get $c) (local.get $out) (i32.const 65) (i32.const 14)))
          (else
            (call $j_piece (local.get $c) (local.get $out) (i32.const 79) (i32.const 24))
            (call $fmt_int_append (local.get $out)
              (i64.extend_i32_u (i32.sub (local.get $at) (i32.load offset=8 (local.get $c)))))))))
    (if (local.get $msg) (then (call $buf_release (local.get $msg) (i32.const 0))))
    (if (local.get $path) (then (call $buf_release (local.get $path) (i32.const 0))))
    (i32.store offset=20 (local.get $c) (i32.const 0))
    (i32.store offset=24 (local.get $c) (i32.const 0))
    (local.get $out))
