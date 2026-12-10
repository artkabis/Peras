// Decision 0068's floors d1 and d2: the glue the compiler writes, its
// `$readStr` rewritten by hand, so that a string of at most 64 bytes, all
// ASCII, given back by an owned module is made without `TextDecoder`. Used
// by scripts/bench-strings.mjs (X3 to X6) and scripts/bench-json-grid.mjs
// (W3). The replacement is exact and checked to occur once: a change of the
// glue stops the floor instead of passing in silence.

/** The bound, in bytes: decision 0066's B, the same both ways. */
export const L = 64;

const today = `  const bytes = $u8().subarray(at, at + n);
  // A decoder reads no shared memory: a copy of it, with threads.
  return $decoder.decode(bytes.buffer instanceof ArrayBuffer ? bytes : bytes.slice());`;

/** @type {Record<string, string>} */
const ways = {
  // d1: one character at a time, the first byte over 0x7F giving way.
  d1: `  if (n <= ${String(L)}) {
    const u8 = $u8();
    let s = "";
    let i = 0;
    for (; i < n; i++) {
      const c = u8[at + i];
      if (c > 0x7f) break;
      s += String.fromCharCode(c);
    }
    if (i === n) return s;
  }
${today}`,
  // d2: the bytes checked to be ASCII, then one call.
  d2: `  if (n <= ${String(L)}) {
    const ascii = $u8().subarray(at, at + n);
    let i = 0;
    while (i < n && ascii[i] <= 0x7f) i++;
    if (i === n) return String.fromCharCode.apply(null, ascii);
  }
${today}`,
};

/**
 * The glue with its way back rewritten.
 * @param {string} glue the compiler's glue
 * @param {"d1" | "d2"} way
 */
export function decodeFloor(glue, way) {
  const at = glue.indexOf(today);
  if (at < 0 || glue.includes(today, at + 1))
    throw new Error(`decision 0068, ${way}: $readStr is not the glue's as written`);
  return glue.replace(today, /** @type {string} */ (ways[way]));
}
