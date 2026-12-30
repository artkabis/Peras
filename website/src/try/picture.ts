// A Peras program that draws (idea I137). It exports `frame`, which is given
// the pixels of a picture sixty times a second, their width and height, the
// seconds gone by, and where the finger is, -1 when it is nowhere; and `start`
// if it has something to make first. It runs in a worker of its own, one image
// at a time: a slow program is only slow, and one that never ends is stopped.

import type { Built } from "./compilers.ts";
import { moduleOf } from "./module.ts";

/** The picture's size, in pixels. */
export const [WIDE, HIGH] = [640, 400] as const;
/** How long one image may take, in milliseconds, before its program is stopped. */
const PATIENCE = 5000;
/** How many images a reader who wants less movement is shown the last of. */
const STILL = 150;

/** What is told of a picture: how it goes, twice a second, or what stopped it. */
export type Told = { ms: number; rate: number | null } | { stopped: string | null };

/** Whether a module draws. */
export const draws = (built: Built): boolean =>
  /^export (?:const|function) frame\b/m.test(built.js);

/** What the worker is asked: `many` images from `time` on, the last sent back in
 * the memory that brought the one before. */
interface Asked {
  many: number;
  time: number;
  x: number;
  y: number;
  kept: ArrayBuffer;
}
type Answer = { ready: true } | { ms: number; kept: ArrayBuffer } | { stopped: string };

const painter = (loader: string): string => `
let m, pixels;
const [wide, high] = [${String(WIDE)}, ${String(HIGH)}];
onmessage = ({ data: { many, time, x, y, kept } }) => {
  try {
    const from = performance.now();
    for (let i = 0; i < many; i++) m.frame(pixels, wide, high, time + i / 60, x, y);
    const ms = (performance.now() - from) / many;
    const seen = pixels.view();
    new Uint8Array(kept).set(new Uint8Array(seen.buffer, seen.byteOffset, kept.byteLength));
    postMessage({ ms, kept }, [kept]);
  } catch (e) {
    postMessage({ stopped: String(e) });
  }
};
try {
  m = await import(${JSON.stringify(loader)});
  pixels = m.__perasHeap.array("i32", wide * high);
  m.start?.(wide, high);
  postMessage({ ready: true });
} catch (e) {
  postMessage({ stopped: String(e) });
}`;

export class Picture {
  readonly canvas = document.createElement("canvas");
  private readonly pen = this.canvas.getContext("2d");
  private worker: Worker | null = null;
  private release: () => void = () => undefined;
  private kept = new ArrayBuffer(4 * WIDE * HIGH);
  private finger: readonly [number, number] = [-1, -1];
  /** On the screen, or near it: elsewhere, nothing is drawn. */
  private near = true;
  /** When the image awaited was asked for; 0 when none is. */
  private since = 0;
  private time = 0;
  private last = 0;
  private turning = 0;
  private count = { images: 0, ms: 0, from: 0, first: true };

  constructor(private readonly tell: (told: Told) => void) {
    [this.canvas.width, this.canvas.height] = [WIDE, HIGH];
    const follow = ({ clientX, clientY }: PointerEvent): void => {
      const box = this.canvas.getBoundingClientRect();
      const on = (at: number, from: number, long: number, pixels: number): number =>
        Math.max(0, Math.min(pixels - 1, ((at - from) / long) * pixels));
      this.finger = [
        on(clientX, box.left, box.width, WIDE),
        on(clientY, box.top, box.height, HIGH),
      ];
    };
    const leave = (): void => {
      this.finger = [-1, -1];
    };
    this.canvas.addEventListener("pointerdown", follow);
    this.canvas.addEventListener("pointermove", follow);
    this.canvas.addEventListener("pointerleave", leave);
    this.canvas.addEventListener("pointercancel", leave);
    this.canvas.addEventListener("pointerup", (event) => {
      if (event.pointerType !== "mouse") leave();
    });
    new IntersectionObserver((seen) => {
      this.near = seen.at(-1)?.isIntersecting ?? true;
    }).observe(this.canvas);
  }

  /** Draws with `built` from its start; `still`, one image and no more. */
  play(built: Built, still = false): void {
    this.stop();
    const { loader, release } = moduleOf(built);
    const script = URL.createObjectURL(new Blob([painter(loader)], { type: "text/javascript" }));
    const worker = new Worker(script, { type: "module" });
    this.worker = worker;
    this.release = () => {
      URL.revokeObjectURL(script);
      release();
    };
    this.kept = new ArrayBuffer(4 * WIDE * HIGH);
    this.time = 0;
    this.last = performance.now();
    // Its module and `start` are awaited as an image is.
    this.since = this.last;
    this.count = { images: 0, ms: 0, from: this.last, first: true };
    worker.addEventListener("message", ({ data }: MessageEvent<Answer>) => {
      if (worker !== this.worker) return;
      this.since = 0;
      if ("stopped" in data) {
        this.end(data.stopped);
      } else if ("ready" in data) {
        if (still) this.ask(STILL);
      } else {
        this.kept = data.kept;
        this.pen?.putImageData(new ImageData(new Uint8ClampedArray(data.kept), WIDE, HIGH), 0, 0);
        this.counted(data.ms);
        if (still) this.stop();
      }
    });
    worker.addEventListener("error", (event) => {
      if (worker === this.worker) this.end(event.message);
    });
    const turn = (now: number): void => {
      this.turning = requestAnimationFrame(turn);
      const gone = Math.min(100, now - this.last);
      this.last = now;
      if (this.since > 0) {
        if (now - this.since > PATIENCE) this.end(null);
      } else if (this.near && !still) {
        this.time += gone / 1000;
        this.ask(1);
      }
    };
    this.turning = requestAnimationFrame(turn);
  }

  stop(): void {
    cancelAnimationFrame(this.turning);
    this.worker?.terminate();
    this.worker = null;
    this.release();
    this.release = () => undefined;
  }

  private ask(many: number): void {
    const [x, y] = this.finger;
    const asked: Asked = { many, time: this.time, x, y, kept: this.kept };
    this.since = performance.now();
    this.worker?.postMessage(asked, [this.kept]);
  }

  private end(why: string | null): void {
    this.stop();
    this.tell({ stopped: why });
  }

  /** Tells the first image, which alone has no rate, then each half second. */
  private counted(ms: number): void {
    const { count } = this;
    count.images++;
    count.ms += ms;
    const now = performance.now();
    const gone = now - count.from;
    if (gone < 500 && !count.first) return;
    const rate = count.first ? null : (1000 * count.images) / gone;
    this.tell({ ms: count.ms / count.images, rate });
    this.count = { images: 0, ms: 0, from: now, first: false };
  }
}
