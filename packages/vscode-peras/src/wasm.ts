// Parry P2a of decision 0061: which exported functions of a module use
// WebAssembly SIMD, read from the module `perasc build` writes. It says
// whether a function is vectorized, never why: the compiler is unchanged.

/** A reader of the module's bytes. */
class Reader {
  at = 0;
  private readonly bytes: Uint8Array;
  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  get done(): boolean {
    return this.at >= this.bytes.length;
  }

  byte(): number {
    const b = this.bytes[this.at++];
    if (b === undefined) throw new Error("past the end");
    return b;
  }

  /** An unsigned or signed LEB128, its value unused past 32 bits. */
  leb(): number {
    let result = 0;
    let shift = 0;
    for (;;) {
      const b = this.byte();
      if (shift < 32) result |= (b & 0x7f) << shift;
      shift += 7;
      if ((b & 0x80) === 0) return result >>> 0;
    }
  }

  skip(n: number): void {
    this.at += n;
  }

  name(): string {
    const n = this.leb();
    const text = new TextDecoder().decode(this.bytes.subarray(this.at, this.at + n));
    this.at += n;
    return text;
  }
}

const valueTypes = new Set([0x7f, 0x7e, 0x7d, 0x7c, 0x7b, 0x70, 0x6f]);

/**
 * Whether a function body uses an instruction of the SIMD prefix, 0xFD;
 * `undefined` for an instruction this reader does not know.
 */
function usesSimd(body: Reader, end: number): boolean | undefined {
  const r = body;
  for (let groups = r.leb(); groups > 0; groups--) {
    r.leb();
    r.byte();
  }
  while (r.at < end) {
    const op = r.byte();
    if (op === 0xfd) return true;
    if (op <= 0x01 || op === 0x05 || op === 0x0b || op === 0x0f || op === 0x1a || op === 0x1b) {
      continue;
    }
    if (op >= 0x02 && op <= 0x04) {
      const t = r.byte();
      if (t !== 0x40 && !valueTypes.has(t)) {
        r.at--;
        r.leb();
      }
    } else if (op === 0x0c || op === 0x0d || op === 0x10 || op === 0x12 || op === 0xd2) {
      r.leb();
    } else if (op === 0x0e) {
      for (let n = r.leb() + 1; n > 0; n--) r.leb();
    } else if (op === 0x11 || op === 0x13) {
      r.leb();
      r.leb();
    } else if (op === 0x1c) {
      r.skip(r.leb());
    } else if (op >= 0x20 && op <= 0x26) {
      r.leb();
    } else if (op >= 0x28 && op <= 0x3e) {
      const align = r.leb();
      if ((align & 0x40) !== 0) r.leb();
      r.leb();
    } else if (op === 0x3f || op === 0x40 || op === 0x41 || op === 0x42) {
      r.leb();
    } else if (op === 0x43) {
      r.skip(4);
    } else if (op === 0x44) {
      r.skip(8);
    } else if (op >= 0x45 && op <= 0xc4) {
      continue;
    } else if (op === 0xd0) {
      r.byte();
    } else if (op === 0xd1) {
      continue;
    } else if (op === 0xfc) {
      const sub = r.leb();
      const immediates = [0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 2, 1, 2, 1, 2, 1, 1, 1][sub];
      if (immediates === undefined) return undefined;
      for (let i = 0; i < immediates; i++) r.leb();
    } else if (op === 0xfe) {
      const sub = r.leb();
      if (sub === 0x03) r.byte();
      else {
        const align = r.leb();
        if ((align & 0x40) !== 0) r.leb();
        r.leb();
      }
    } else {
      return undefined;
    }
  }
  return false;
}

/** The exported functions of `module` that use WebAssembly SIMD, by name. */
export function vectorized(module: Uint8Array): string[] {
  const r = new Reader(module);
  r.skip(8);
  let imported = 0;
  const exports = new Map<number, string>();
  const found: string[] = [];
  while (!r.done) {
    const id = r.byte();
    const size = r.leb();
    const end = r.at + size;
    if (id === 2) {
      for (let n = r.leb(); n > 0; n--) {
        r.name();
        r.name();
        const kind = r.byte();
        if (kind === 0x00) {
          r.leb();
          imported++;
        } else if (kind === 0x01) {
          r.byte();
          const flags = r.leb();
          r.leb();
          if (flags & 1) r.leb();
        } else if (kind === 0x02) {
          const flags = r.leb();
          r.leb();
          if (flags & 1) r.leb();
        } else if (kind === 0x03) {
          r.byte();
          r.byte();
        } else {
          return [];
        }
      }
    } else if (id === 7) {
      for (let n = r.leb(); n > 0; n--) {
        const name = r.name();
        const kind = r.byte();
        const index = r.leb();
        if (kind === 0x00 && !name.startsWith("__") && !name.includes(".")) {
          exports.set(index, name);
        }
      }
    } else if (id === 10) {
      const count = r.leb();
      for (let i = 0; i < count; i++) {
        const length = r.leb();
        const next = r.at + length;
        const name = exports.get(imported + i);
        if (name !== undefined && usesSimd(r, next) === true) found.push(name);
        r.at = next;
      }
    }
    r.at = end;
  }
  return found.sort();
}
