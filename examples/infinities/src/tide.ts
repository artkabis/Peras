import { TOLD, flow, type Finger, type Flow } from "./flow.ts";

// The worker of the fluid, apart from the one that makes the shapes: matter
// flows under the finger even while the universe is being computed.

export interface Wish {
  /** The side of the sheet, in cells. */
  cells: number;
  finger: Finger | null;
  /** Whether the wake is forgotten: the page goes to another thing, which was
   * not touched. */
  forget: boolean;
  /** Sixtieths of a second since the last wish. */
  steps: number;
  /** The numbers of an answer the page has done with, to be written again. */
  used: Float32Array | null;
}

let sheet: { cells: number; flow: Flow } | null = null;
addEventListener("message", (e: MessageEvent<Wish>) => {
  const { cells, finger, forget, steps, used } = e.data;
  if (sheet?.cells !== cells) sheet = { cells, flow: flow(cells) };
  for (let left = steps - 1; left >= 0; left--) {
    // On its way to where it is now.
    const back = left / 60;
    sheet.flow.step(
      finger === null
        ? null
        : { ...finger, x: finger.x - finger.vx * back, y: finger.y - finger.vy * back },
      forget ? 0.7 : undefined,
    );
  }
  const out = used ?? new Float32Array(TOLD * cells * cells);
  sheet.flow.tell(out);
  postMessage(out, { transfer: [out.buffer] });
});
