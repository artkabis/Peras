// One round of decision 0092, a process of its own: it loads one version of
// one work and its input, does the work once, as a page does, then more
// times, and says on one line what that took. scripts/bench-scene.mjs starts
// it; nothing is decided here.
// Usage: node --expose-gc scripts/scene-runner.mjs <work> <version> <folder> <times> [file]
//        folder: what scripts/bench-scene.mjs has built.
//        file: what was made is written there, to be compared.
import { Buffer } from "node:buffer";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { performance, PerformanceObserver } from "node:perf_hooks";
import { setTimeout as wait } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const [work = "", version = "", folder = "", times = "10", kept = ""] = process.argv.slice(2);
/** @returns {Promise<unknown>} */
const built = (/** @type {string} */ name) => import(pathToFileURL(join(folder, name)).href);
/** @returns {Uint8Array<ArrayBuffer>} */
const bytes = (/** @type {string} */ name) => new Uint8Array(readFileSync(join(folder, name)));

/** @typedef {(Float32Array | Int32Array | Uint32Array)[]} Made what a page would send to the graphics card */
/** @typedef {{ once: () => Made, made?: () => Made }} Loaded */
/** @typedef {typeof import("../examples/infinities/src/plain.ts")} Plain */
/**
 * What a list of numbers is to a module: one of its own memory, or JavaScript's.
 * @template T
 * @typedef {{ view(): T, release(): void }} Held */
/** @typedef {Held<Float32Array<ArrayBuffer>>} Reals */
/** @typedef {Held<Int32Array<ArrayBuffer>>} Whole */
/** @typedef {{
 *   array(kind: "f32", n: number): Reals,
 *   array(kind: "i32", n: number): Whole,
 *   array(kind: "u8", n: number): Held<Uint8Array<ArrayBuffer>>,
 * }} Heap */
/** @typedef {number[] | Reals} Real */
/** @typedef {number[] | Whole} Int */
/** @typedef {[east: number, north: number, toEast: number, toNorth: number]} Where */
/** @typedef {{ __perasHeap: Heap, ground(heights: number[] | Held<Uint8Array>,
 *   ...rest: [...Where, corners: Real, faces: Int, told: Int]): void }} Ground */
/** @typedef {{ __perasHeap: Heap, write(which: number, bodies: Real, own: Int, starts: Int,
 *   corners: Real, faces: Int, lamps: Real, sheets: Int, told: Int, side: number): void }} Collider */
/** @typedef {[Reals, Reals, Reals]} Three */
/** @typedef {{
 *   __perasHeap: Heap,
 *   turns(cosine: Reals, sine: Reals, n: number): void,
 *   deposit(...given: [...Three, re: Reals, im: Reals, count: number, n: number]): void,
 *   fourier(...given: [...Three, Reals, Reals, Reals, n: number, way: number]): void,
 *   potential(re: Reals, im: Reals, n: number, a: number): void,
 *   pull(phi: Reals, ...rest: [...Three, n: number]): void,
 *   move(...given: [...Three, ...Three, ...Three, number, number, number, number]): void,
 * }} Universe */

/** The land's middle from that of the ring, and where the eye comes down, in
 * metres: examples/infinities/src/land.ts.
 * @type {Where} */
const PLACE = [-950, -4180, -1003, -4127];
/** Room for its corners and its faces, as the page gives. */
const [CORNERS, FACES] = [4 * 200_000, 3 * 400_000];
/** Room for the lists of a solid: corners, faces, lamps, sheets, what is told. */
const ROOM = /** @type {const} */ ([16 * 160_000, 3 * 220_000, 12 * 200, 9 * 16_000, 29]);
const [N, COUNT] = [64, 64 ** 3];
const MOVED = /** @type {const} */ (["x", "y", "z", "px", "py", "pz"]);

/** Of the lists of a solid, what it filled.
 * @template {{ slice(from: number, to: number): T }} T
 * @param {readonly [T, T, T, T]} lists @param {ArrayLike<number>} told */
function filled([corners, faces, lamps, sheets], told) {
  const [points = 0, , many = 0, lit = 0, ...rest] = Array.from(told);
  const all = rest.slice(0, 5).reduce((a, b) => a + b, 0);
  return /** @type {const} */ ([
    corners.slice(0, 16 * points),
    faces.slice(0, 3 * all),
    lamps.slice(0, 12 * lit),
    sheets.slice(0, 9 * many),
  ]);
}
/** The people of the tunnel, as examples/infinities/src/people.ts unpacks them. */
const people = () => ({
  corners: new Float32Array(bytes("people-corners.raw").buffer),
  faces: new Int32Array(bytes("people-faces.raw").buffer),
  starts: new Int32Array(bytes("people-starts.raw").buffer),
});

/** @type {Record<string, () => Promise<Loaded>>} */
const versions = {
  async "land owned"() {
    const m = /** @type {Ground} */ (await built("owned/ground.js"));
    const [heap, picture] = [m.__perasHeap, bytes("shape.raw")];
    return {
      once() {
        const heights = heap.array("u8", picture.length);
        heights.view().set(picture);
        const corners = heap.array("f32", CORNERS);
        const [faces, told] = [heap.array("i32", FACES), heap.array("i32", 2)];
        m.ground(heights, ...PLACE, corners, faces, told);
        const [many = 0, all = 0] = told.view();
        const made = [corners.view().slice(0, 4 * many), faces.view().slice(0, 3 * all)];
        for (const list of [heights, corners, faces, told]) list.release();
        return made;
      },
    };
  },
  async "land managed"() {
    const m = /** @type {Ground} */ (await built("managed/ground.js"));
    const picture = bytes("shape.raw");
    return {
      once() {
        const zeros = (/** @type {number} */ n) => new Array(n).fill(0).map(Number);
        const [corners, faces, told] = [zeros(CORNERS), zeros(FACES), zeros(2)];
        m.ground(Array.from(picture), ...PLACE, corners, faces, told);
        const [many = 0, all = 0] = told;
        return [
          Float32Array.from(corners.slice(0, 4 * many)),
          Int32Array.from(faces.slice(0, 3 * all)),
        ];
      },
    };
  },
  async "land speed"() {
    const m = /** @type {typeof import("../bench/scene/land-speed.ts")} */ (
      await built("js/land-speed.js")
    );
    const picture = bytes("shape.raw");
    return {
      once() {
        const { corners, faces } = m.ground(picture, ...PLACE);
        return [corners, faces];
      },
    };
  },
  async "land usual"() {
    const m = /** @type {typeof import("../bench/scene/land-usual.ts")} */ (
      await built("js/land-usual.js")
    );
    const picture = bytes("shape.raw");
    return {
      once() {
        const { corners, faces } = m.ground(picture, ...PLACE);
        return [
          Float32Array.from(corners.flatMap((c) => [c.east, c.north, c.ground, c.above])),
          Int32Array.from(faces.flat()),
        ];
      },
    };
  },
  // One step of gravity, as examples/infinities/src/race.ts has both do it.
  async "gravity owned"() {
    const m = /** @type {Universe} */ (await built("owned/universe.js"));
    const state = new Float32Array(bytes("state.raw").buffer);
    const floats = (/** @type {number} */ n) => m.__perasHeap.array("f32", n);
    const [x, y, z, px, py, pz] = MOVED.map((_, i) => {
      const own = floats(COUNT);
      own.view().set(state.subarray(i * COUNT, (i + 1) * COUNT));
      return own;
    });
    if (!x || !y || !z || !px || !py || !pz) throw new Error("no state");
    const [re, im, gx, gy, gz] = [COUNT, COUNT, COUNT, COUNT, COUNT].map(floats);
    const [br, bi, cosine, sine] = [N * N, N * N, N / 2, N / 2].map(floats);
    if (!re || !im || !gx || !gy || !gz || !br || !bi || !cosine || !sine) throw new Error("room");
    m.turns(cosine, sine, N);
    return {
      once() {
        m.deposit(x, y, z, re, im, COUNT, N);
        m.fourier(re, im, br, bi, cosine, sine, N, -1);
        m.potential(re, im, N, 1);
        m.fourier(re, im, br, bi, cosine, sine, N, 1);
        m.pull(re, gx, gy, gz, N);
        m.move(x, y, z, px, py, pz, gx, gy, gz, COUNT, N, 1e-6, 1e-6);
        return [];
      },
      made: () => [gx.view(), gy.view(), gz.view()],
    };
  },
  async "gravity speed"() {
    const m = /** @type {Plain} */ (await built("js/plain.js"));
    const state = new Float32Array(bytes("state.raw").buffer);
    const [x, y, z, px, py, pz] = MOVED.map((_, i) => state.slice(i * COUNT, (i + 1) * COUNT));
    if (!x || !y || !z || !px || !py || !pz) throw new Error("no state");
    const floats = (/** @type {number} */ n) => new Float32Array(n);
    const [re, im, gx, gy, gz] = [COUNT, COUNT, COUNT, COUNT, COUNT].map(floats);
    const [br, bi, cosine, sine] = [N * N, N * N, N / 2, N / 2].map(floats);
    if (!re || !im || !gx || !gy || !gz || !br || !bi || !cosine || !sine) throw new Error("room");
    for (let i = 0; i < N / 2; i++) {
      cosine[i] = Math.cos((2 * Math.PI * i) / N);
      sine[i] = Math.sin((2 * Math.PI * i) / N);
    }
    return {
      once() {
        m.deposit(x, y, z, re, im, COUNT, N);
        m.fourier(re, im, br, bi, cosine, sine, N, -1);
        m.potential(re, im, N, 1);
        m.fourier(re, im, br, bi, cosine, sine, N, 1);
        m.pull(re, gx, gy, gz, N);
        m.move(x, y, z, px, py, pz, gx, gy, gz, COUNT, N, 1e-6, 1e-6);
        return [];
      },
      made: () => [gx, gy, gz],
    };
  },
  async "tunnel owned"() {
    const m = /** @type {Collider} */ (await built("owned/collider.js"));
    const [heap, crowd] = [m.__perasHeap, people()];
    return {
      once() {
        const [bodies, corners] = [
          heap.array("f32", crowd.corners.length),
          heap.array("f32", ROOM[0]),
        ];
        const [own, starts] = [
          heap.array("i32", crowd.faces.length),
          heap.array("i32", crowd.starts.length),
        ];
        const [faces, lamps] = [heap.array("i32", ROOM[1]), heap.array("f32", ROOM[2])];
        const [sheets, told] = [heap.array("i32", ROOM[3]), heap.array("i32", ROOM[4])];
        bodies.view().set(crowd.corners);
        own.view().set(crowd.faces);
        starts.view().set(crowd.starts);
        m.write(0, bodies, own, starts, corners, faces, lamps, sheets, told, 1024);
        const reals = filled(
          [corners.view(), corners.view(), lamps.view(), corners.view()],
          told.view(),
        );
        const whole = filled(
          [faces.view(), faces.view(), faces.view(), sheets.view()],
          told.view(),
        );
        for (const l of [bodies, corners, own, starts, faces, lamps, sheets, told]) l.release();
        return [reals[0], whole[1], reals[2], whole[3]];
      },
    };
  },
  async "tunnel managed"() {
    const m = /** @type {Collider} */ (await built("managed/collider.js"));
    const crowd = people();
    return {
      once() {
        const [corners, faces, lamps, sheets, told] = ROOM.map((n) =>
          new Array(n).fill(0).map(Number),
        );
        if (!corners || !faces || !lamps || !sheets || !told) throw new Error("room");
        const [bodies, own, starts] = [
          Array.from(crowd.corners),
          Array.from(crowd.faces),
          Array.from(crowd.starts),
        ];
        m.write(0, bodies, own, starts, corners, faces, lamps, sheets, told, 1024);
        const [a, b, c, d] = filled([corners, faces, lamps, sheets], told);
        return [Float32Array.from(a), Int32Array.from(b), Float32Array.from(c), Int32Array.from(d)];
      },
    };
  },
};
const load = versions[`${work} ${version}`];
if (load === undefined) throw new Error(`no ${work} ${version}`);
/** @type {number[]} */
const pauses = [];
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) pauses.push(e.duration);
}).observe({ entryTypes: ["gc"] });
const { once, made } = await load();
/** What the system says the process holds, or has held at most, in bytes. */
const held = (/** @type {"VmRSS" | "VmHWM"} */ which) =>
  1024 *
  Number(new RegExp(`${which}:\\s+(\\d+)`).exec(readFileSync("/proc/self/status", "utf8"))?.[1]);
// What loading left goes, and the most it held is forgotten.
globalThis.gc?.();
await wait(50);
writeFileSync("/proc/self/clear_refs", "5");
const before = held("VmRSS");
pauses.length = 0;
const ms = /** @type {number[]} */ ([]);
const cpu = /** @type {number[]} */ ([]);
/** @type {Made} */
let last = [];
for (let i = 0; i < Number(times); i++) {
  const [busy, at] = [process.cpuUsage(), performance.now()];
  last = once();
  ms.push(performance.now() - at);
  const { user, system } = process.cpuUsage(busy);
  cpu.push((user + system) / 1000);
}
const most = held("VmHWM") - before;
await wait(20);
if (kept !== "") {
  const all = made?.() ?? last;
  const parts = all.map((l) => Buffer.from(l.buffer, l.byteOffset, l.byteLength));
  writeFileSync(kept, Buffer.concat(parts));
}
const longest = Math.max(0, ...pauses);
console.log(JSON.stringify({ ms, cpu, most, collections: pauses.length, longest }));
