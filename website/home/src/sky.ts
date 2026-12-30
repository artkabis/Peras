// The living picture at the top: grains with no limit, to which a limit gives
// a form. Every array is in the Peras module's memory, made once for a size of
// the page; a frame hands them over by their address, copies nothing and makes
// nothing.
import {
  __perasHeap as heap,
  draw,
  scatter,
  shape,
  step,
  turn,
  type PerasArray,
} from "./dust.peras";

export type Form = "peras" | "apeiron";

/** The Π of Peras's logo and the rings of fire around it, then the sign of what
 * has no end, in a square of 200 by 200. */
const LETTER =
  "M70 72 H130 M70 72 V68 M130 72 V68 M83 72 V130 M117 72 V130 M76 130 H90 M110 130 H124";
const ENDLESS =
  "M100 100 C82 74 46 74 46 100 C46 126 82 126 100 100 C118 74 154 74 154 100 C154 126 118 126 100 100 Z";
const RINGS = [70, 84, 91];

/** The height of the bar over the top of the page. */
const BAR = 60;

/** Two colours, `0xBBGGRR`: the form's, of the moon, and the fire's. */
const MOON = 0xf7ead9;
const FIRE = 0x4f86ff;

/** How much light a grain leaves. */
const GRAIN = 1.5;

/** A frame at the most: past it, the picture is drawn at fewer points. */
const POINTS = 1_100_000;

interface Room {
  width: number;
  height: number;
  /** Points of the picture for one of the page. */
  scale: number;
  centreX: number;
  centreY: number;
  /** Points of the picture for one of the forms' square. */
  unit: number;
  grains: number;
  x: PerasArray<"f32">;
  y: PerasArray<"f32">;
  vx: PerasArray<"f32">;
  vy: PerasArray<"f32">;
  toX: PerasArray<"f32">;
  toY: PerasArray<"f32">;
  warm: PerasArray<"f32">;
  cool: PerasArray<"f32">;
  hot: PerasArray<"f32">;
  pixels: PerasArray<"i32">;
}

/** The points a stroke covers in a picture of this size. */
function covered(room: Room, strokes: [Path2D, number][]): [number[], number[]] {
  const [xs, ys]: [number[], number[]] = [[], []];
  const canvas = document.createElement("canvas");
  canvas.width = room.width;
  canvas.height = room.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) return [xs, ys];
  context.setTransform(
    room.unit,
    0,
    0,
    room.unit,
    room.centreX - 100 * room.unit,
    room.centreY - 100 * room.unit,
  );
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const [path, width] of strokes) {
    context.lineWidth = width;
    context.stroke(path);
  }
  const { data } = context.getImageData(0, 0, room.width, room.height);
  for (let i = 3; i < data.length; i += 4) {
    if ((data[i] ?? 0) < 128) continue;
    const at = (i - 3) / 4;
    xs.push(at % room.width);
    ys.push(Math.floor(at / room.width));
  }
  return [xs, ys];
}

/** The strokes of a form, and those of the fire around it. */
function strokes(form: Form): { cool: [Path2D, number][]; hot: [Path2D, number][] } {
  if (form === "apeiron") return { cool: [[new Path2D(ENDLESS), 6]], hot: [] };
  const letter = new Path2D();
  // As in the logo: a little larger, about the letter's own middle.
  letter.addPath(new Path2D(LETTER), new DOMMatrix([1.12, 0, 0, 1.12, -12, -13.12]));
  return {
    cool: [[letter, 6]],
    hot: RINGS.map((radius) => {
      const ring = new Path2D();
      ring.arc(100, 100, radius, 0, 2 * Math.PI);
      return [ring, 0.8];
    }),
  };
}

export interface Told {
  grains: number;
  /** The time of the module's own work in an image, the middle of the last ones. */
  ms: number;
}

/** Draws in `canvas` while it is in view; `tell` is given what it costs, once a
 * second. Gives back what changes the form. */
export function sky(canvas: HTMLCanvasElement, tell: (told: Told) => void): (form: Form) => void {
  const context = canvas.getContext("2d");
  if (context === null) return () => undefined;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const finger = { x: 0, y: 0, reach: 0 };
  const spent = new Float64Array(60);
  let [frames, time, last, seed, wanted] = [0, 0, 0, 11, 0];
  let form: Form = "peras";
  let [room, image]: [Room | undefined, ImageData | undefined] = [undefined, undefined];
  let [shown, asked] = [true, false];

  const measure = (): Room => {
    const [wide, high] = [canvas.clientWidth, canvas.clientHeight];
    const scale = Math.min(devicePixelRatio, 2, Math.sqrt(POINTS / Math.max(1, wide * high)));
    // Four points at once: a row is a whole number of fours.
    const [width, height] = [4 * Math.ceil((wide * scale) / 4), Math.round(high * scale)];
    const beside = wide >= 900;
    const grains = beside ? 26_000 : 16_000;
    // Beside the words, or in the room the page leaves over them, under its bar.
    const tops = [...(canvas.parentElement?.querySelectorAll<HTMLElement>(".forms, h1") ?? [])];
    const room = Math.min(high, ...tops.map((one) => one.offsetTop)) - BAR;
    const side = beside ? Math.min(wide * 0.44, high * 0.86) : Math.min(wide * 0.84, room);
    const numbers = (length: number) => heap.array("f32", length);
    return {
      width,
      height,
      scale,
      centreX: width * (beside ? 0.74 : 0.5),
      centreY: beside ? height * 0.48 : (BAR + room / 2) * scale,
      unit: (side * scale) / 200,
      grains,
      x: numbers(grains),
      y: numbers(grains),
      vx: numbers(grains),
      vy: numbers(grains),
      toX: numbers(grains),
      toY: numbers(grains),
      warm: numbers(grains),
      cool: numbers(width * height),
      hot: numbers(width * height),
      pixels: heap.array("i32", width * height),
    };
  };

  const give = (r: Room): void => {
    for (const held of Object.values(r) as unknown[]) {
      if (typeof held === "object") (held as PerasArray<"f32">).release();
    }
  };

  const gather = (r: Room, loose: number): void => {
    const { cool, hot } = strokes(form);
    const [xs, ys] = covered(r, cool);
    const count = xs.length;
    const [ringX, ringY] = covered(r, hot);
    const all = [
      heap.array("f32", [...xs, ...ringX]),
      heap.array("f32", [...ys, ...ringY]),
    ] as const;
    seed += 7;
    shape(r.toX, r.toY, r.warm, all[0], all[1], count, loose, r.width, r.height, seed);
    all[0].release();
    all[1].release();
  };

  const advance = (r: Room): void => {
    time += 1 / 60;
    if (form === "peras") {
      turn(r.toX, r.toY, r.warm, r.centreX, r.centreY, Math.cos(0.0014), -Math.sin(0.0014));
    }
    step(
      r.x,
      r.y,
      r.vx,
      r.vy,
      r.toX,
      r.toY,
      r.warm,
      time,
      0.0062,
      finger.x * r.scale,
      finger.y * r.scale,
      finger.reach * r.scale,
    );
  };

  const paint = (r: Room, fade: number): void => {
    draw(
      r.pixels,
      r.cool,
      r.hot,
      r.x,
      r.y,
      r.warm,
      r.width,
      r.height,
      GRAIN * r.scale * r.scale * (1 - fade),
      fade,
      MOON,
      FIRE,
    );
  };

  /** The picture shown: the module's own memory, seen as the canvas reads it. */
  const put = (r: Room): void => {
    const view = r.pixels.view();
    if (image?.data.byteOffset !== view.byteOffset || image.data.byteLength !== view.byteLength) {
      image = undefined;
    }
    image ??= new ImageData(
      new Uint8ClampedArray(view.buffer as ArrayBuffer, view.byteOffset, view.byteLength),
      r.width,
      r.height,
    );
    context.putImageData(image, 0, 0);
  };

  /** One picture and no more, for who asks for less movement. */
  const drawStill = (r: Room): void => {
    const start = performance.now();
    for (let i = 0; i < 260; i++) advance(r);
    paint(r, 0);
    tell({ grains: r.grains, ms: (performance.now() - start) / 260 });
    put(r);
  };

  const frame = (now: number): void => {
    asked = false;
    if (!shown || room === undefined || still.matches) return;
    asked = true;
    requestAnimationFrame(frame);
    // The same pace on a screen of 60 images a second and on one of 120.
    wanted = Math.min(3, wanted + (last === 0 ? 1 : (now - last) * 0.06));
    last = now;
    if (wanted < 0.9) return;
    const start = performance.now();
    for (; wanted >= 0.9; wanted -= 1) advance(room);
    paint(room, 0.72);
    spent[frames % spent.length] = performance.now() - start;
    put(room);
    frames += 1;
    if (frames % 60 === 0) {
      const sorted = Float64Array.from(spent).sort();
      tell({ grains: room.grains, ms: sorted[30] ?? 0 });
    }
  };
  const wake = (): void => {
    if (asked || !shown || still.matches) return;
    [asked, last] = [true, 0];
    requestAnimationFrame(frame);
  };

  const settle = (): void => {
    if (canvas.clientWidth === 0) return;
    if (room !== undefined) give(room);
    image = undefined;
    room = measure();
    [canvas.width, canvas.height] = [room.width, room.height];
    scatter(room.x, room.y, room.warm, room.width, room.height);
    gather(room, form === "peras" ? 0.12 : 0.3);
    if (still.matches) drawStill(room);
    else wake();
  };

  let resized: ReturnType<typeof setTimeout> | undefined;
  new ResizeObserver(() => {
    clearTimeout(resized);
    resized = setTimeout(settle, room === undefined ? 0 : 180);
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    shown = entry?.isIntersecting ?? true;
    wake();
  }).observe(canvas);
  still.addEventListener("change", settle);

  const place = canvas.parentElement ?? canvas;
  const follow = (event: PointerEvent): void => {
    const box = canvas.getBoundingClientRect();
    [finger.x, finger.y, finger.reach] = [event.clientX - box.left, event.clientY - box.top, 88];
  };
  const leave = (): void => {
    finger.reach = 0;
  };
  place.addEventListener("pointermove", follow, { passive: true });
  place.addEventListener("pointerdown", follow, { passive: true });
  for (const name of ["pointerleave", "pointerup", "pointercancel"] as const) {
    place.addEventListener(name, (event) => {
      if (name === "pointerleave" || event.pointerType !== "mouse") leave();
    });
  }

  return (next) => {
    form = next;
    if (room === undefined) return;
    gather(room, form === "peras" ? 0.12 : 0.3);
    if (still.matches) drawStill(room);
  };
}
