// P2's frame split between Web Workers by hand (finding F228, the
// observatory's second scene): the page computes the columns and the rows,
// then each worker draws its band of rows, `top` to `bottom`, over views of
// the page's SharedArrayBuffers. What a developer writes to use every core.

/** The columns' and the rows' sines of the frame at `t`, on the page. */
export function lines(
  columns: Float64Array,
  rows: Float64Array,
  width: number,
  height: number,
  t: number,
): void {
  for (let x = 0; x < width; x++)
    columns[x] = Math.sin(x * 0.031 + t) + Math.sin(x * 0.013 - t * 0.5);
  for (let y = 0; y < height; y++)
    rows[y] = Math.sin(y * 0.047 - t * 0.7) + Math.cos(y * 0.019 + t * 0.3);
}

/** The palette of 256 colours, as the one-thread TypeScript's constructor makes it. */
export function palette(into: Uint8ClampedArray): void {
  for (let i = 0; i < 256; i++) {
    const a = (i / 256) * Math.PI * 2;
    into[i * 3] = 128 + 127 * Math.sin(a);
    into[i * 3 + 1] = 128 + 127 * Math.sin(a + 2.094);
    into[i * 3 + 2] = 128 + 127 * Math.sin(a + 4.188);
  }
}

/** The rows `top` to `bottom` of the frame at `t`, in a worker. */
export function render(
  pixels: Uint8ClampedArray,
  palette: Uint8ClampedArray,
  columns: Float64Array,
  rows: Float64Array,
  width: number,
  t: number,
  top: number,
  bottom: number,
): void {
  for (let y = top; y <= bottom; y++) {
    const row = rows[y]!;
    const shade = 0.75 + 0.25 * Math.sin(y * 0.1 + t);
    for (let x = 0; x < width; x++) {
      const c = Math.floor((columns[x]! + row) * 32 + 512) & 255;
      const o = (y * width + x) * 4;
      pixels[o] = palette[c * 3]! * shade;
      pixels[o + 1] = palette[c * 3 + 1]! * shade;
      pixels[o + 2] = palette[c * 3 + 2]! * shade;
      pixels[o + 3] = 255;
    }
  }
}
