// The bodies of the people, as public/people.json holds them: MakeHuman's,
// public domain (CC0), dressed and posed for this page.

/** The bodies of the people, their numbers as visitor.peras reads them: each
 * was written less the one before it, low bytes then high bytes. */
export function bodies(packed: Uint8Array): {
  corners: Float32Array<ArrayBuffer>;
  faces: Int32Array<ArrayBuffer>;
  starts: Int32Array<ArrayBuffer>;
} {
  const [many = 0, ...counts] = new Uint32Array(packed.slice(0, 32).buffer);
  const starts = new Int32Array(2 * many + 2);
  for (let i = 0; i < 2 * many; i++) starts[i + 2] = (starts[i] ?? 0) + (counts[i] ?? 0);
  const corners = new Float32Array(9 * (starts[2 * many] ?? 0));
  const faces = new Int32Array(3 * (starts[2 * many + 1] ?? 0));
  let from = 32;
  /** The next `count` numbers of 16 bits, given one by one. */
  const summed = (count: number, put: (i: number, v: number) => void): void => {
    for (let i = 0, v = 0; i < count; i++) {
      const by = (packed[from + i] ?? 0) | ((packed[from + count + i] ?? 0) << 8);
      v = ((v + by) << 16) >> 16;
      put(i, v);
    }
    from += 2 * count;
  };
  for (let who = 0; who < many; who++) {
    const [first, some] = [9 * (starts[2 * who] ?? 0), counts[2 * who] ?? 0];
    const [face, all] = [3 * (starts[2 * who + 1] ?? 0), 3 * (counts[2 * who + 1] ?? 0)];
    for (const [k, by] of [
      [0, 1 / 16000],
      [1, 1 / 16000],
      [2, 1 / 16000],
      [6, 1 / 16384],
      [7, 1 / 8192],
    ] as const)
      summed(some, (i, v) => {
        corners[first + 9 * i + k] = v * by;
      });
    summed(all, (i, v) => {
      faces[face + i] = v;
    });
    for (const k of [3, 4, 5, 8]) {
      for (let i = 0; i < some; i++) {
        const v = packed[from + i] ?? 0;
        corners[first + 9 * i + k] = k === 8 ? v / 255 : ((v << 24) >> 24) / 127;
      }
      from += some;
    }
  }
  return { corners, faces, starts };
}
