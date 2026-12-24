import { SHEET, type Finger } from "./scene.ts";
import { mix, smooth } from "./space.ts";
import type { Wish } from "./tide.ts";

// The hand on matter. A finger, or the mouse, parts it; a finger that glides
// fast turns the view, two bring it closer. What is touched is told twice: to
// the points, which go round the finger at once, and to the sheet of fluid,
// which keeps its wake.

export interface Hand {
  /** As matter feels it. */
  readonly finger: Finger;
  /** How fast it goes, 0 to 1. */
  readonly speed: number;
  /** Whether the view is being turned. */
  readonly held: boolean;
  /** `dt` seconds later, the middle of the scene being at `aside`. */
  step(dt: number, now: number, aside: [number, number]): void;
  /** The same finger on the sheet of fluid, `cells` by `cells`. */
  sheet(cells: number): Wish["finger"];
}

/** How far around it each parts matter, in the page's points: a finger hides
 * what it touches, so its edge is seen beyond it. */
const [MOUSE, FINGER] = [44, 56];
/** Seconds a mouse at rest still holds matter apart. */
const REST = 2.6;

export function hand(
  canvas: HTMLElement,
  turn: (x: number, y: number) => void,
  closer: (by: number) => void,
): Hand {
  const fingers = new Map<number, [number, number]>();
  /** Where matter is touched last, whether by a mouse, and when: a move is
   * told to the next picture, whose clock is the only one. */
  let [x, y, mouse] = [0, 0, true];
  let [told, moved] = [false, -Infinity];
  /** Whether it comes there from nowhere: it has no speed yet. */
  let fresh = true;
  let [speed, stamp] = [0, 0];
  const finger = { x: 0, y: 0, radius: 0, there: 0 };
  // In halves of the narrow side, from the middle of the screen.
  let [px, py, vx, vy, swell] = [0, 0, 0, 0, 0];
  let [rubbed, felt] = [0, 0];

  const at = (e: PointerEvent): void => {
    [x, y, mouse, told] = [e.clientX, e.clientY, e.pointerType !== "touch", true];
  };
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (e.pointerType === "touch") fresh = true;
    [speed, stamp] = [0, e.timeStamp];
    at(e);
  });
  for (const name of ["pointerup", "pointercancel"] as const)
    canvas.addEventListener(name, (e) => fingers.delete(e.pointerId));
  canvas.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "touch") [told, moved] = [false, -Infinity];
  });
  canvas.addEventListener("pointermove", (e) => {
    at(e);
    const last = fingers.get(e.pointerId);
    if (last === undefined) return;
    const [dx, dy] = [e.clientX - last[0], e.clientY - last[1]];
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    if (other === undefined) {
      speed = mix(speed, (Math.hypot(dx, dy) * 1000) / Math.max(1, e.timeStamp - stamp), 0.35);
      stamp = e.timeStamp;
      // A finger that goes slowly feels matter, a fast one carries it along.
      const much = mouse ? 0.005 : 0.0015 + 0.0035 * smooth(240, 1000, speed);
      turn(dx * much, dy * much);
    } else {
      const apart = (p: [number, number]): number => Math.hypot(p[0] - other[0], p[1] - other[1]);
      closer(apart([e.clientX, e.clientY]) / Math.max(1, apart(last)));
      turn(dx * 0.0025, dy * 0.0025);
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
  });
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      closer(Math.exp(-e.deltaY * 0.0012));
    },
    { passive: false },
  );

  /** A phone that can shakes a little under a finger that rubs matter. */
  function rub(dt: number, now: number): void {
    rubbed += Math.hypot(vx, vy) * dt * finger.there;
    if (rubbed < 0.11 || now - felt < 0.06) return;
    [rubbed, felt] = [0, now];
    if ("vibrate" in navigator && navigator.userActivation.hasBeenActive) navigator.vibrate(8);
  }
  return {
    finger,
    get speed() {
      return smooth(0.2, 4, Math.hypot(vx, vy));
    },
    get held() {
      return fingers.size > 0;
    },
    step(dt, now, aside) {
      if (told) {
        if (now - moved > 0.25) fresh = true;
        [told, moved] = [false, now];
      }
      const half = Math.min(innerWidth, innerHeight) / 2;
      const on = mouse ? fingers.size < 2 && now - moved < REST : fingers.size === 1;
      const before = finger.there * finger.radius;
      finger.there = mix(on ? 1 : 0, finger.there, Math.exp(-dt * (on ? 15 : 5)));
      if (!on && finger.there < 0.004) finger.there = 0;
      finger.radius = (mouse ? MOUSE : FINGER) / half;
      const [qx, qy] = [(x - innerWidth / 2) / half, (innerHeight / 2 - y) / half];
      if (fresh) [px, py, vx, vy, fresh] = [qx, qy, 0, 0, false];
      if (dt > 0) {
        const kept = Math.exp(-dt * 24);
        [vx, vy] = [mix((qx - px) / dt, vx, kept), mix((qy - py) / dt, vy, kept)];
        swell = (finger.there * finger.radius - before) / dt;
      }
      [px, py] = [qx, qy];
      finger.x = px - (aside[0] * innerWidth) / 2 / half;
      finger.y = py - (aside[1] * innerHeight) / 2 / half;
      if (on && !mouse) rub(dt, now);
    },
    sheet(cells) {
      if (finger.there < 0.01) return null;
      const by =
        (cells * Math.min(innerWidth, innerHeight)) / Math.max(innerWidth, innerHeight) / SHEET;
      return {
        x: px * by + cells / 2,
        y: py * by + cells / 2,
        vx: vx * by,
        vy: vy * by,
        radius: Math.max(1.6, finger.radius * by),
        hold: finger.there,
        swell: swell * by,
      };
    },
  };
}
