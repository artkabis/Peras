import { __perasHeap as heap, hall, once, play } from "./score.peras";

// The musicians, in a worker: Peras plays there what score.peras writes, a stop
// at a time, and only when it is asked for.

export interface Ask {
  kind: "round" | "once";
  which: number;
}
export type Played =
  | {
      kind: Ask["kind"];
      which: number;
      left: Float32Array<ArrayBuffer>;
      right: Float32Array<ArrayBuffer>;
    }
  | { kind: "failed"; why: string };

/** Samples in a round, and in what is heard once. */
const LONG = { round: 524288, once: 288000 };
/** Seconds a sound takes to leave the hall. */
const ECHO = 5.2;

const side = () => heap.array("f32", LONG.round);
const [left, right, re, im] = [side(), side(), side(), side()] as const;
let built = false;

addEventListener("message", (e: MessageEvent<Ask>) => {
  const { kind, which } = e.data;
  try {
    if (!built) hall(re, im, ECHO, 7);
    built = true;
    (kind === "round" ? play : once)(which, left, right, re, im);
    const played = {
      kind,
      which,
      left: left.view().slice(0, LONG[kind]),
      right: right.view().slice(0, LONG[kind]),
    } satisfies Played;
    postMessage(played, { transfer: [played.left.buffer, played.right.buffer] });
  } catch (why) {
    postMessage({ kind: "failed", why: String(why) } satisfies Played);
  }
});
