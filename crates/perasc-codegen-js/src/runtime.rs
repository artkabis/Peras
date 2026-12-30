//! The runtime of managed modules: small functions the generated code
//! calls, each written into a module only when it uses it.

use std::collections::BTreeSet;

/// Each helper: its name, the helpers it calls, and its source.
const HELPERS: &[(&str, &[&str], &str)] = &[
    // Decision 0078: a lane's `min` and `max` of floats, as WebAssembly's
    // SIMD gives them: NaN if either is, -0 below +0.
    (
        "$vmin",
        &[],
        "const $vmin = (a, b) => (a !== a || b !== b ? NaN : a === 0 && b === 0 ? (Object.is(a, -0) || Object.is(b, -0) ? -0 : 0) : a < b ? a : b);",
    ),
    // `f32x4.toI32x4()`: truncated, saturated, NaN to 0, as WebAssembly's
    // `i32x4.trunc_sat_f32x4_s` gives it (decision 0078).
    (
        "$vtrunc",
        &[],
        "const $vtrunc = (x) => (x !== x ? 0 : x >= 2147483647 ? 2147483647 : x <= -2147483648 ? -2147483648 : Math.trunc(x) | 0);",
    ),
    (
        "$vmax",
        &[],
        "const $vmax = (a, b) => (a !== a || b !== b ? NaN : a === 0 && b === 0 ? (Object.is(a, 0) || Object.is(b, 0) ? 0 : -0) : a > b ? a : b);",
    ),
    // An index out of bounds throws the `RangeError` of owned modules,
    // its text given by the build (`BOUNDS`); a division traps as theirs do.
    (
        "$bounds",
        &[],
        "const $bounds = (index, length) => { throw new RangeError(BOUNDS.replace(\"{index}\", String(index)).replace(\"{length}\", String(length))); };",
    ),
    // A half to the even, as a `Uint8ClampedArray` stores a number
    // (decision 0047, f3): `Math.round` takes a half up, and is moved down
    // where that made it odd.
    (
        "$roundEven",
        &[],
        "const $roundEven = (x) => { const r = Math.round(x); return r - x === 0.5 && r % 2 !== 0 ? r - 1 : r; };",
    ),
    (
        "$trap",
        &[],
        "const $trap = (what) => { throw new WebAssembly.RuntimeError(what); };",
    ),
    // Decision 0038, j1: JSON read into a value of the
    // program, the path of what is wrong named, and written from one.
    (
        "$fromJson",
        &["$shape"],
        r#"const $jsonBad = (path, what, v) => { let found = v === undefined ? "nothing" : JSON.stringify(v); if (found.length > 40) found = `${found.slice(0, 37)}...`; throw { $json: `${path === "" ? "the value" : path}: expected ${what}, found ${found}` }; };
const $jsonIn = (s, v, path) => { if (typeof s === "string") { if (s in $ranges) { const [lo, hi] = $ranges[s]; return Number.isInteger(v) && v >= lo && v <= hi ? v + 0 : $jsonBad(path, `an integer from ${lo} to ${hi}`, v); } switch (s) { case "f64": case "f32": return typeof v === "number" ? v : $jsonBad(path, "a number", v); case "i64": case "u64": { if (!Number.isSafeInteger(v)) return $jsonBad(path, "an integer", v); const b = BigInt(v); return (s === "i64" ? BigInt.asIntN(64, b) : BigInt.asUintN(64, b)) === b ? b : $jsonBad(path, `a ${s}`, v); } case "bool": return typeof v === "boolean" ? v : $jsonBad(path, "true or false", v); case "string": return typeof v === "string" ? v : $jsonBad(path, "a string", v); default: return v; } } switch (s[0]) { case "array": case "set": { if (!Array.isArray(v)) return $jsonBad(path, "an array", v); const out = v.map((x, i) => $jsonIn(s[1], x, `${path}[${i}]`)); return s[0] === "set" ? new Set(out) : out; } case "option": return v === null || v === undefined ? undefined : $jsonIn(s[1], v, path); case "map": { if (typeof v !== "object" || v === null || Array.isArray(v)) return $jsonBad(path, "an object", v); const out = new Map(); for (const k of Object.keys(v)) out.set(k, $jsonIn(s[2], v[k], `${path}.${k}`)); return out; } case "tuple": return Array.isArray(v) && v.length === s[1].length ? s[1].map((e, i) => $jsonIn(e, v[i], `${path}[${i}]`)) : $jsonBad(path, `an array of ${s[1].length}`, v); case "struct": { if (typeof v !== "object" || v === null || Array.isArray(v)) return $jsonBad(path, "an object", v); const o = {}; for (const k of Object.keys(s[1])) { const p = path === "" ? k : `${path}.${k}`; if (v[k] === undefined && s[1][k][0] !== "option") $jsonBad(p, "a value", undefined); o[k] = $jsonIn(s[1][k], v[k], p); } return o; } case "enum": { const names = Object.keys(s[1]); if (typeof v === "string" && Object.hasOwn(s[1], v) && s[1][v].length === 0) return { kind: v, values: [] }; if (typeof v === "object" && v !== null && !Array.isArray(v)) { const ks = Object.keys(v); const k = ks[0]; if (ks.length === 1 && Object.hasOwn(s[1], k) && Array.isArray(v[k]) && v[k].length === s[1][k].length) return { kind: k, values: s[1][k].map((e, i) => $jsonIn(e, v[k][i], `${path}.${k}[${i}]`)) }; } return $jsonBad(path, `one of ${names.join(", ")}`, v); } default: return v; } };
const $jsonFailed = {};
const $jsonFail = () => { throw $jsonFailed; };
const $jsonFast = (s) => { if (typeof s === "string") { if (s in $ranges) { const [lo, hi] = $ranges[s]; return (v) => (Number.isInteger(v) && v >= lo && v <= hi ? v + 0 : $jsonFail()); } switch (s) { case "f64": case "f32": return (v) => (typeof v === "number" ? v : $jsonFail()); case "i64": case "u64": return (v) => { if (!Number.isSafeInteger(v)) $jsonFail(); const b = BigInt(v); return (s === "i64" ? BigInt.asIntN(64, b) : BigInt.asUintN(64, b)) === b ? b : $jsonFail(); }; case "bool": return (v) => (typeof v === "boolean" ? v : $jsonFail()); case "string": return (v) => (typeof v === "string" ? v : $jsonFail()); default: return (v) => v; } } switch (s[0]) { case "array": case "set": { const e = $jsonFast(s[1]); const set = s[0] === "set"; return (v) => { if (!Array.isArray(v)) $jsonFail(); const n = v.length; const out = new Array(n); for (let i = 0; i < n; i++) out[i] = e(v[i]); return set ? new Set(out) : out; }; } case "option": { const e = $jsonFast(s[1]); return (v) => (v === null || v === undefined ? undefined : e(v)); } case "map": { const e = $jsonFast(s[2]); return (v) => { if (typeof v !== "object" || v === null || Array.isArray(v)) $jsonFail(); const out = new Map(); for (const k of Object.keys(v)) out.set(k, e(v[k])); return out; }; } case "tuple": { const es = s[1].map($jsonFast); return (v) => (Array.isArray(v) && v.length === es.length ? es.map((e, i) => e(v[i])) : $jsonFail()); } case "struct": { const ks = Object.keys(s[1]); const es = ks.map((k) => $jsonFast(s[1][k])); const opt = ks.map((k) => s[1][k][0] === "option"); return (v) => { if (typeof v !== "object" || v === null || Array.isArray(v)) $jsonFail(); const o = {}; for (let i = 0; i < ks.length; i++) { const k = ks[i]; const x = v[k]; if (x === undefined && !opt[i]) $jsonFail(); o[k] = es[i](x); } return o; }; } case "enum": { const fs = {}; for (const k of Object.keys(s[1])) fs[k] = s[1][k].map($jsonFast); return (v) => { if (typeof v === "string") { if (Object.hasOwn(fs, v) && fs[v].length === 0) return { kind: v, values: [] }; return $jsonFail(); } if (typeof v === "object" && v !== null && !Array.isArray(v)) { const ks = Object.keys(v); const k = ks[0]; if (ks.length === 1 && Object.hasOwn(fs, k) && Array.isArray(v[k]) && v[k].length === fs[k].length) return { kind: k, values: fs[k].map((e, i) => e(v[k][i])) }; } return $jsonFail(); }; } default: return (v) => v; } };
const $jsonReaders = new Map();
const $fromJson = (text, key, make) => { let r = $jsonReaders.get(key); if (r === undefined) { const s = make(); r = [s, $jsonFast(s)]; $jsonReaders.set(key, r); } let v; try { v = JSON.parse(text); } catch (e) { return { kind: "Err", values: [`the text: not JSON, ${e.message}`] }; } try { return { kind: "Ok", values: [r[1](v)] }; } catch (e) { if (e !== $jsonFailed) throw e; try { $jsonIn(r[0], v, ""); } catch (e2) { if (typeof e2 === "object" && e2 !== null && "$json" in e2) return { kind: "Err", values: [e2.$json] }; throw e2; } return { kind: "Err", values: ["the value: not as its type says"] }; } };"#,
    ),
    (
        "$toJson",
        &[],
        r#"const $jsonOut = (s, v) => { if (typeof s === "string") return typeof v === "bigint" ? Number(v) : v; switch (s[0]) { case "array": return v.map((x) => $jsonOut(s[1], x)); case "set": return [...v].map((x) => $jsonOut(s[1], x)); case "option": return v === undefined ? null : $jsonOut(s[1], v); case "map": { const o = {}; for (const [k, x] of v) o[String(k)] = $jsonOut(s[2], x); return o; } case "tuple": return s[1].map((e, i) => $jsonOut(e, v[i])); case "struct": { const o = {}; for (const k of Object.keys(s[1])) o[k] = $jsonOut(s[1][k], v[k]); return o; } case "enum": return v.values.length === 0 ? v.kind : { [v.kind]: s[1][v.kind].map((e, i) => $jsonOut(e, v.values[i])) }; default: return v; } };
const $jsonAsIs = (s) => (typeof s === "string" ? s !== "i64" && s !== "u64" : (s[0] === "array" && $jsonAsIs(s[1])) || (s[0] === "tuple" && s[1].every($jsonAsIs)) || (s[0] === "struct" && Object.values(s[1]).every($jsonAsIs)));
const $jsonWriters = new Map();
const $toJson = (v, key, make) => { let w = $jsonWriters.get(key); if (w === undefined) { const s = make(); w = $jsonAsIs(s) ? (x) => JSON.stringify(x) : (x) => JSON.stringify($jsonOut(s, x)); $jsonWriters.set(key, w); } return w(v); };"#,
    ),
    // A shared value a module writes through (decision 0095): `$own`, before a
    // write, gives its holder the value itself where it is one of the copies
    // made here and no one else holds it, a new copy otherwise; `$hold`, one
    // more holds it, or an option's nothing. The count, of the other holders,
    // is a private field of those copies, which only this module sees.
    (
        "$hold",
        &[],
        "const $held = class extends function (x) { return x; } { #n = 0; static hold(x) { if (x && #n in x) x.#n += 1; return x; } static own(x, copy) { if (#n in x) { if (!x.#n) return x; x.#n -= 1; } return new $held(copy(x, {})); } };\nconst $hold = $held.hold;\nconst $own = $held.own;",
    ),
    ("$own", &["$hold"], ""),
    (
        "$div",
        &["$trap"],
        "const $div = (a, b, signed) => { if (b === 0) $trap(\"divide by zero\"); if (signed && b === -1 && a === -2147483648) $trap(\"divide result unrepresentable\"); return Math.trunc(a / b); };",
    ),
    (
        "$rem",
        &["$trap"],
        "const $rem = (a, b) => { if (b === 0) $trap(\"remainder by zero\"); return a % b; };",
    ),
    (
        "$div64",
        &["$trap"],
        "const $div64 = (a, b, signed) => { if (b === 0n) $trap(\"divide by zero\"); if (signed && b === -1n && a === -9223372036854775808n) $trap(\"divide result unrepresentable\"); return a / b; };",
    ),
    (
        "$rem64",
        &["$trap"],
        "const $rem64 = (a, b) => { if (b === 0n) $trap(\"remainder by zero\"); return a % b; };",
    ),
    ("$min", &[], "const $min = (a, b) => (a < b ? a : b);"),
    ("$max", &[], "const $max = (a, b) => (a > b ? a : b);"),
    (
        "$overflow",
        &[],
        "const $overflow = () => { throw new RangeError(OVERFLOW); };",
    ),
    (
        "$ov",
        &["$overflow"],
        "const $ov = (r, lo, hi) => (r >= lo && r <= hi ? r + 0 : $overflow());",
    ),
    (
        "$ov64",
        &["$overflow"],
        "const $ov64 = (r, signed) => ((signed ? BigInt.asIntN(64, r) : BigInt.asUintN(64, r)) === r ? r : $overflow());",
    ),
    (
        "$checked",
        &[],
        "const $checked = (r, lo, hi) => (r >= lo && r <= hi ? r : undefined);",
    ),
    (
        "$checked64",
        &[],
        "const $checked64 = (r, signed) => (r === (signed ? BigInt.asIntN(64, r) : BigInt.asUintN(64, r)) ? r : undefined);",
    ),
    (
        "$saturate",
        &[],
        "const $saturate = (x, lo, hi) => (x !== x ? 0 : x <= lo ? lo : x >= hi ? hi : Math.trunc(x) + 0);",
    ),
    (
        "$saturate64",
        &[],
        "const $saturate64 = (x, signed) => { const lo = signed ? -9223372036854775808n : 0n; const hi = signed ? 9223372036854775807n : 18446744073709551615n; if (x !== x) return 0n; if (x <= Number(lo)) return lo; if (x >= Number(hi)) return hi; return BigInt(Math.trunc(x)); };",
    ),
    (
        "$f32text",
        &[],
        "const $f32text = (x) => { if (Number.isFinite(x)) for (let p = 1; p < 10; p++) { const t = x.toPrecision(p); if (Math.fround(Number(t)) === x) return String(Number(t)); } return String(x); };",
    ),
    (
        "$sort",
        &[],
        "const $sort = (xs, Typed) => { const t = Typed.from(xs).sort(); for (let i = 0; i < t.length; i++) xs[i] = t[i]; };",
    ),
    (
        "$sortNum",
        &["$radixBy", "$cmpNum"],
        "const $sortNum = (xs, f, desc) => { const n = xs.length; if (n < 2) return; if (n >= 256) { const ix = new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; $radixBy(xs, f, desc, ix); const c = xs.slice(); for (let i = 0; i < n; i++) xs[i] = c[ix[i]]; return; } const s = desc ? -1 : 1, d = new Array(n); for (let i = 0; i < n; i++) d[i] = { k: f(xs[i]), v: xs[i] }; d.sort((p, q) => s * $cmpNum(p.k, q.k)); for (let i = 0; i < n; i++) xs[i] = d[i].v; };",
    ),
    (
        "$cmpNum",
        &[],
        "const $cmpNum = (a, b) => a < b ? -1 : a > b ? 1 : a === b ? (Object.is(a, -0) ? 0 : 1) - (Object.is(b, -0) ? 0 : 1) : (a !== a ? 1 : 0) - (b !== b ? 1 : 0);",
    ),
    (
        "$sortStr",
        &[],
        "const $sortStr = (xs, f, desc) => { const n = xs.length, s = desc ? -1 : 1; let wide = false; for (let i = 0; i < n && !wide; i++) { const k = f(xs[i]); for (let j = 0; j < k.length; j++) if (k.charCodeAt(j) >= 0xd800) { wide = true; break; } } if (!wide) { xs.sort((a, b) => { const x = f(a), y = f(b); return s * (x < y ? -1 : x > y ? 1 : 0); }); return; } const fix = (u) => (u >= 0xe000 ? u - 0x800 : u >= 0xd800 ? u + 0x2000 : u); const cmp = (a, b) => { const m = Math.min(a.length, b.length); for (let i = 0; i < m; i++) { const x = a.charCodeAt(i), y = b.charCodeAt(i); if (x !== y) return fix(x) - fix(y); } return a.length - b.length; }; const d = new Array(n); for (let i = 0; i < n; i++) d[i] = { k: f(xs[i]), v: xs[i] }; d.sort((p, q) => s * cmp(p.k, q.k)); for (let i = 0; i < n; i++) xs[i] = d[i].v; };",
    ),
    (
        "$sortBig",
        &[],
        "const $sortBig = (xs, f, desc) => { const n = xs.length, s = desc ? -1 : 1, d = new Array(n); for (let i = 0; i < n; i++) d[i] = { k: f(xs[i]), v: xs[i] }; d.sort((p, q) => s * (p.k < q.k ? -1 : p.k > q.k ? 1 : 0)); for (let i = 0; i < n; i++) xs[i] = d[i].v; };",
    ),
    (
        "$radixBy",
        &[],
        "const $radixBy = (xs, f, desc, out) => { let ix = out; const n = xs.length, kf = new Float64Array(n), u = new Uint32Array(kf.buffer); for (let i = 0; i < n; i++) kf[i] = f(xs[i]); let hi = new Uint32Array(n), lo = new Uint32Array(n), ix2 = new Uint32Array(n); for (let i = 0; i < n; i++) { let h = u[2 * i + 1], l = u[2 * i]; if (kf[i] !== kf[i]) { h = 0xffffffff; l = 0xffffffff; } else if (h & 0x80000000) { h = ~h; l = ~l; } else h |= 0x80000000; if (desc) { h = ~h; l = ~l; } hi[i] = h >>> 0; lo[i] = l >>> 0; } let hi2 = new Uint32Array(n), lo2 = new Uint32Array(n); const cnt = new Uint32Array(256); for (let p = 0; p < 8; p++) { const w = p < 4 ? lo : hi, sh = (p & 3) * 8; cnt.fill(0); for (let i = 0; i < n; i++) cnt[(w[i] >>> sh) & 255]++; if (cnt[(w[0] >>> sh) & 255] === n) continue; let s = 0; for (let b = 0; b < 256; b++) { const c = cnt[b]; cnt[b] = s; s += c; } for (let i = 0; i < n; i++) { const d = cnt[(w[i] >>> sh) & 255]++; hi2[d] = hi[i]; lo2[d] = lo[i]; ix2[d] = ix[i]; } let t = hi; hi = hi2; hi2 = t; t = lo; lo = lo2; lo2 = t; t = ix; ix = ix2; ix2 = t; } if (ix !== out) out.set(ix); };",
    ),
    (
        "$eq",
        &[],
        "const $eq = (a, b, n) => { if (a === b && !(n && typeof a === \"object\")) return true; if (typeof a !== \"object\" || typeof b !== \"object\" || a === null || b === null) return false; if (a instanceof Map || a instanceof Set) { if (!(b instanceof a.constructor) || a.size !== b.size) return false; for (const [k, v] of a.entries()) if (!b.has(k) || !$eq(v, a instanceof Map ? b.get(k) : k, n)) return false; return true; } const ka = Object.keys(a); if (ka.length !== Object.keys(b).length) return false; for (const k of ka) if (!$eq(a[k], b[k], n)) return false; return true; };",
    ),
    (
        "$hypot",
        &[],
        "const $hypot = (a, b) => Math.sqrt(a * a + b * b);",
    ),
    (
        "$hypot32",
        &[],
        "const $hypot32 = (a, b) => Math.fround(Math.sqrt(Math.fround(Math.fround(a * a) + Math.fround(b * b))));",
    ),
    (
        "$replaceAll",
        &[],
        "const $replaceAll = (s, from, to) => from === \"\" ? to + [...s].map((c) => c + to).join(\"\") : s.replaceAll(from, () => to);",
    ),
    (
        "$blank",
        &[],
        "const $blank = (c) => c === 32 || c === 9 || c === 10 || c === 13;",
    ),
    // By its characters: a regular expression took four times as long (F414).
    (
        "$trim",
        &["$blank"],
        "const $trim = (s) => { let i = 0, j = s.length; while (i < j && $blank(s.charCodeAt(i))) i++; while (j > i && $blank(s.charCodeAt(j - 1))) j--; return s.slice(i, j); };",
    ),
    (
        "$upper",
        &[],
        "const $upper = (s) => (/[^\\x00-\\x7f]/.test(s) ? s.replace(/[a-z]+/g, (m) => m.toUpperCase()) : s.toUpperCase());",
    ),
    (
        "$lower",
        &[],
        "const $lower = (s) => (/[^\\x00-\\x7f]/.test(s) ? s.replace(/[A-Z]+/g, (m) => m.toLowerCase()) : s.toLowerCase());",
    ),
    (
        "$split",
        &[],
        "const $split = (s, sep) => (sep === \"\" ? Array.from(s) : s.split(sep));",
    ),
    (
        "$repeat",
        &[],
        "const $repeat = (s, n) => (n > 0 ? s.repeat(n) : \"\");",
    ),
    // Decision 0086: a text's bytes, and the text bytes write. Copied by a
    // loop: `Array.from` takes seven times as long on a megabyte. A short
    // ASCII text is read here, the encoder ten times as long (F381); looked
    // at first, so that any other makes no array for nothing.
    (
        "$utf8",
        &[],
        "const $utf8 = (s) => { const n = s.length; if (n < 33) { let i = 0; while (i < n && s.charCodeAt(i) < 128) i++; if (i === n) { const a = []; for (i = 0; i < n; i++) a.push(s.charCodeAt(i)); return a; } } const b = new TextEncoder().encode(s), out = new Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b[i]; return out; };",
    ),
    // Decision 0088: a small array by a loop, a third faster than `fill`,
    // which is for the others; a length below zero is its error.
    (
        "$fill",
        &[],
        "const $fill = (n, v) => { if (n < 0 || n > 64) return new Array(n).fill(v); const out = []; for (let i = 0; i < n; i++) out.push(v); return out; };",
    ),
    // Decision 0089: a queue, its array cut once half of it is behind the
    // index, so that each element moves once on average.
    (
        "$Queue",
        &[],
        "class $Queue { at = 0; constructor(xs) { this.xs = xs; } push(x) { this.xs.push(x); } shift() { const { xs } = this; if (this.at === xs.length) return; const x = xs[this.at++]; if (this.at > 1023 && this.at * 2 > xs.length) { this.xs = xs.slice(this.at); this.at = 0; } return x; } get length() { return this.xs.length - this.at; } }",
    ),
    // Decision 0088: an array made from its index.
    (
        "$make",
        &[],
        "const $make = (n, f) => { const out = new Array(n); for (let i = 0; i < n; i++) out[i] = f(0, i); return out; };",
    ),
    // Decision 0087: the bytes of a text, only read; a short ASCII one as
    // `$utf8` reads it.
    (
        "$bytes",
        &[],
        "const $bytes = (s) => { const n = s.length; if (n < 33) { let i = 0; while (i < n && s.charCodeAt(i) < 128) i++; if (i === n) { const a = new Uint8Array(n); for (i = 0; i < n; i++) a[i] = s.charCodeAt(i); return a; } } return new TextEncoder().encode(s); };",
    ),
    // Half a pair is U+FFFD, as `TextEncoder` writes it: no error.
    (
        "$encodeUri",
        &[],
        "const $encodeUri = (s) => globalThis.encodeURIComponent(s.toWellFormed());",
    ),
    (
        "$text",
        &[],
        "const $text = (xs) => { try { const b = new Uint8Array(xs.length); b.set(xs); return new TextDecoder(\"utf-8\", { fatal: true, ignoreBOM: true }).decode(b); } catch { return undefined; } };",
    ),
    (
        "$parseF64",
        &[],
        "const $parseF64 = (s) => (/^[+-]?([0-9]+[.]?[0-9]*|[.][0-9]+)([eE][+-]?[0-9]+)?$/.test(s) ? Number(s) : undefined);",
    ),
    (
        "$parseI32",
        &[],
        "const $parseI32 = (s) => { if (!/^[+-]?[0-9]+$/.test(s)) return undefined; const n = Number(s); return n >= -2147483648 && n <= 2147483647 ? n : undefined; };",
    ),
    // Resources (decision 0009). In debug, the leak detector reports one
    // collected without being released, with where it was made.
    (
        "$leaks",
        &[],
        "const $leaks = DEBUG ? new FinalizationRegistry((where) => console.error(`peras: a resource made at ${where} was collected without being released: it went on listening or ticking until then`)) : undefined;",
    ),
    (
        "$Resource",
        &["$leaks"],
        "class $Resource { #release; constructor(release, where) { this.#release = release; $leaks?.register(this, where, this); } release() { const release = this.#release; if (release === undefined) return; this.#release = undefined; $leaks?.unregister(this); release(); } [Symbol.dispose ?? Symbol.for(\"Symbol.dispose\")]() { this.release(); } }",
    ),
    ("$release", &[], "const $release = (r) => r.release();"),
    (
        "$on",
        &["$Resource"],
        "const $on = (target, type, handler, where) => { const c = new AbortController(); target.addEventListener(type, handler, { signal: c.signal }); return new $Resource(() => c.abort(), where); };",
    ),
    (
        "$timer",
        &["$Resource"],
        "const $timer = (repeat, ms, f, where) => { const id = repeat ? setInterval(f, ms) : setTimeout(f, ms); return new $Resource(() => (repeat ? clearInterval(id) : clearTimeout(id)), where); };",
    ),
    (
        "$group",
        &["$Resource"],
        "const $group = (where) => { const held = []; let open = true; const group = new $Resource(() => { open = false; while (held.length > 0) held.pop().release(); }, where); group.add = (r) => { if (open) held.push(r); else r.release(); }; group.slot = () => { let current; const slot = { set(r) { current?.release(); if (open) current = r; else { current = undefined; r.release(); } }, clear() { const r = current; current = undefined; r?.release(); } }; held.push({ release: () => slot.clear() }); return slot; }; return group; };",
    ),
    (
        "$sleep",
        &[],
        "const $sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));",
    ),
    (
        "$as",
        &[],
        "const $as = (x, name) => (typeof globalThis[name] === \"function\" && x instanceof globalThis[name] ? x : undefined);",
    ),
    // Values from JavaScript (decision 0010): each checked against the type
    // declared, and rebuilt, so that JavaScript keeps no hold on them.
    (
        "$describe",
        &[],
        "const $describe = (v) => { switch (typeof v) { case \"undefined\": return \"undefined\"; case \"string\": return `the string ${JSON.stringify(v.slice(0, 40))}`; case \"number\": case \"boolean\": return `the ${typeof v} ${String(v)}`; case \"bigint\": return `the bigint ${String(v)}n`; case \"function\": return \"a function\"; default: return v === null ? \"null\" : Array.isArray(v) ? \"an array\" : `an object (${v.constructor?.name ?? \"Object\"})`; } };",
    ),
    (
        "$ranges",
        &[],
        "const $ranges = { i8: [-128, 127], i16: [-32768, 32767], i32: [-2147483648, 2147483647], u8: [0, 255], u16: [0, 65535], u32: [0, 4294967295] };",
    ),
    (
        "$shape",
        &["$ranges"],
        "const $shape = (s) => { if (typeof s === \"string\") { if (s in $ranges) { const [lo, hi] = $ranges[s]; return (v, bad) => (Number.isInteger(v) && v >= lo && v <= hi ? v + 0 : bad(v)); } switch (s) { case \"f64\": return (v, bad) => (typeof v === \"number\" ? v : bad(v)); case \"f32\": return (v, bad) => (typeof v === \"number\" && (v !== v || Math.fround(v) === v) ? v : bad(v)); case \"i64\": return (v, bad) => (typeof v === \"bigint\" && BigInt.asIntN(64, v) === v ? v : bad(v)); case \"u64\": return (v, bad) => (typeof v === \"bigint\" && BigInt.asUintN(64, v) === v ? v : bad(v)); case \"bool\": return (v, bad) => (typeof v === \"boolean\" ? v : bad(v)); case \"string\": return (v, bad) => (typeof v === \"string\" ? v : bad(v)); case \"void\": return () => undefined; case \"opaque\": return (v, bad) => (v === null || v === undefined ? bad(v) : v); default: return (v) => v; } } switch (s[0]) { case \"array\": { const e = $shape(s[1]); return (v, bad) => { if (!Array.isArray(v)) return bad(v); const n = v.length; const out = new Array(n); for (let i = 0; i < n; i++) out[i] = e(v[i], bad); return out; }; } case \"option\": { const e = $shape(s[1]); return (v, bad) => (v === null || v === undefined ? undefined : e(v, bad)); } case \"set\": { const e = $shape(s[1]); return (v, bad) => { if (!(v instanceof Set)) return bad(v); const out = new Set(); for (const x of v) out.add(e(x, bad)); return out; }; } case \"map\": { const k = $shape(s[1]); const e = $shape(s[2]); return (v, bad) => { if (!(v instanceof Map)) return bad(v); const out = new Map(); for (const [a, b] of v) out.set(k(a, bad), e(b, bad)); return out; }; } case \"tuple\": { const es = s[1].map($shape); return (v, bad) => (Array.isArray(v) && v.length === es.length ? es.map((e, i) => e(v[i], bad)) : bad(v)); } case \"struct\": { const ks = Object.keys(s[1]); const es = ks.map((k) => $shape(s[1][k])); return (v, bad) => { if (typeof v !== \"object\" || v === null) return bad(v); const o = {}; for (let i = 0; i < ks.length; i++) o[ks[i]] = es[i](v[ks[i]], bad); return o; }; } case \"enum\": { const vs = {}; for (const k of Object.keys(s[1])) vs[k] = s[1][k].map($shape); return (v, bad) => (typeof v === \"object\" && v !== null && typeof v.kind === \"string\" && Object.hasOwn(vs, v.kind) && Array.isArray(v.values) && v.values.length === vs[v.kind].length ? { kind: v.kind, values: vs[v.kind].map((e, i) => e(v.values[i], bad)) } : bad(v)); } case \"host\": return (v, bad) => (typeof globalThis[s[1]] === \"function\" && v instanceof globalThis[s[1]] ? v : bad(v)); default: return (v) => v; } };",
    ),
    // Decision 0093: what JavaScript gives an exported function, in a debug
    // build, held to its type. The first part of `v` that `s` does not fit is
    // found with its path; a typed array, or any other object that is not a
    // plain array, is taken as it is.
    (
        "$given",
        &["$ranges"],
        r#"const $types = { f32: "number", f64: "number", bool: "boolean", string: "string" };
const $shown = (v) => (typeof v === "string" ? JSON.stringify(v) : typeof v === "bigint" ? `${v}n` : typeof v === "object" && v ? {}.toString.call(v) : String(v)).slice(0, 40);
const $misfit = (s, v) => {
if (typeof s === "string") return (s in $ranges ? Number.isInteger(v) && v >= $ranges[s][0] && v <= $ranges[s][1] : s in $types ? typeof v === $types[s] || (s === "string" && v instanceof Uint8Array) : typeof v !== "bigint" || s === "any" || BigInt[s === "u64" ? "asUintN" : "asIntN"](64, v) === v) ? undefined : ["", v, s];
const [kind, a, b] = s;
if (kind === "host") return;
if (kind === "option") return v === undefined ? v : $misfit(a, v);
if (typeof v !== "object" || !v) return ["", v, kind];
let bad;
const at = (path, s, v) => (bad = $misfit(s, v)) && (bad[0] = path() + bad[0]);
if (kind === "array") Array.isArray(v) && v.some((x, i) => at(() => `[${i}]`, a, x));
else if (kind === "set") v instanceof Set && [...v].some((x) => at(() => `.has(${$shown(x)})`, a, x));
else if (kind === "map") v instanceof Map && [...v].some(([k, x]) => at(() => `.has(${$shown(k)})`, a, k) || at(() => `.get(${$shown(k)})`, b, x));
else if (kind === "enum") a[v.kind]?.some((s, i) => at(() => `.values[${i}]`, s, v.values[i]));
else for (const k in a) if (at(() => (kind === "tuple" ? `[${k}]` : `.${k}`), a[k], v[k])) break;
return bad;
};
const $given = (shapes, values) => {
let i = 0;
for (const name in values) {
const bad = $misfit(shapes[i++], values[name]);
if (bad) throw new (typeof bad[1] === "bigint" || (typeof bad[1] === "number" && bad[2] in $ranges) ? RangeError : TypeError)(MISFIT.replace("{name}", () => name.replace("$", "") + bad[0]).replace("{value}", () => $shown(bad[1])).replace("{type}", bad[2]));
}
};"#,
    ),
    (
        "$valid",
        &["$shape", "$describe"],
        "const $valid = (s, at, decl) => { const check = $shape(s); const bad = (v) => { throw new TypeError(`peras: ${at} ${$describe(v)} where its declaration says ${decl}`); }; return (v) => check(v, bad); };",
    ),
    (
        "$callback",
        &[],
        "const $callback = (f, checks) => (...xs) => f(...checks.map((c, i) => c(xs[i])));",
    ),
    (
        "$parseI64",
        &[],
        "const $parseI64 = (s) => { if (!/^[+-]?[0-9]+$/.test(s)) return undefined; const n = BigInt(s); return n === BigInt.asIntN(64, n) ? n : undefined; };",
    ),
];

/// What the helpers that read a shape do with a named one, `["as", shape]`,
/// each after its start: a module that has none does not carry it. What is
/// made from it once is kept beside it.
pub const NAMED: [(&str, &str); 5] = [
    (
        "const $shape = (s) => {",
        " if (s[0] === \"as\") return (v, bad) => (s[2] ??= $shape(s[1]))(v, bad);",
    ),
    (
        "const $jsonFast = (s) => {",
        " if (s[0] === \"as\") return (v) => (s[3] ??= $jsonFast(s[1]))(v);",
    ),
    (
        "const $jsonIn = (s, v, path) => {",
        " if (s[0] === \"as\") return $jsonIn(s[1], v, path);",
    ),
    (
        "const $jsonOut = (s, v) => {",
        " if (s[0] === \"as\") return $jsonOut(s[1], v);",
    ),
    (
        "const $misfit = (s, v) => {",
        " if (s[0] === \"as\") return $misfit(s[1], v);",
    ),
];

/// What the readers of JSON do with a map whose keys are not texts, in place of
/// what they do with one of texts: JSON writes every key as a text (finding
/// F465), and a module that has no such map does not carry it (finding F467).
pub const KEYED: [(&str, &str); 4] = [
    (
        "const $jsonIn = (s, v, path) => {",
        r#"const $jsonKey = (s, k) => (s === "string" ? k : s === "bool" ? (k === "true" ? true : k === "false" ? false : k) : /^(0|-?[1-9]\d*)$/.test(k) ? Number(k) : k);
const $jsonIn = (s, v, path) => {"#,
    ),
    (
        "out.set(k, $jsonIn(s[2], v[k]",
        "out.set($jsonIn(s[1], $jsonKey(s[1], k), `${path} key`), $jsonIn(s[2], v[k]",
    ),
    (
        r#"case "map": { const e = $jsonFast(s[2]);"#,
        r#"case "map": { const text = s[1] === "string"; const key = $jsonFast(s[1]); const e = $jsonFast(s[2]);"#,
    ),
    (
        "out.set(k, e(v[k]))",
        "out.set(text ? k : key($jsonKey(s[1], k)), e(v[k]))",
    ),
];

/// A map written to JSON is an object without a prototype, so that a key named
/// `__proto__` is a key as another; a module that has no map keeps `{}`.
pub const MAPPED: (&str, &str) = (
    r#"case "map": { const o = {};"#,
    r#"case "map": { const o = Object.create(null);"#,
);

/// The helpers `used` needs, with the ones they call, in a fixed order.
pub fn closure(used: &BTreeSet<&'static str>) -> Vec<&'static str> {
    let mut all: BTreeSet<&'static str> = used.clone();
    loop {
        let more: Vec<&'static str> = HELPERS
            .iter()
            .filter(|(name, _, _)| all.contains(name))
            .flat_map(|(_, needs, _)| needs.iter().copied())
            .filter(|n| !all.contains(n))
            .collect();
        if more.is_empty() {
            break;
        }
        all.extend(more);
    }
    HELPERS
        .iter()
        .map(|(name, _, _)| *name)
        .filter(|n| all.contains(n))
        .collect()
}

/// `$Resource` without the leak detector, as a production build has it.
const RESOURCE: &str = "class $Resource { #release; constructor(release) { this.#release = release; } release() { const release = this.#release; if (release === undefined) return; this.#release = undefined; release(); } [Symbol.dispose ?? Symbol.for(\"Symbol.dispose\")]() { this.release(); } }";

/// A helper's source; `bounds` is the text of an index out of bounds, with
/// `{index}` and `{length}` in it.
pub fn source(name: &str, options: &crate::Options) -> String {
    let debug = options.debug.is_some();
    // In production, no leak detector: nothing registers a resource.
    if !debug {
        match name {
            "$leaks" => return String::new(),
            "$Resource" => return RESOURCE.to_owned(),
            _ => {}
        }
    }
    let source = HELPERS
        .iter()
        .find(|(n, _, _)| *n == name)
        .map_or("", |(_, _, source)| source);
    source
        .replace("BOUNDS", &crate::expr::string_literal(&options.bounds))
        .replace("OVERFLOW", &crate::expr::string_literal(&options.overflow))
        .replace("MISFIT", &crate::expr::string_literal(&options.misfit))
        .replace("DEBUG ?", if debug { "true ?" } else { "false ?" })
}
