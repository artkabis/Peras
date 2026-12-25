// The light of the collider of examples/infinities: from each place of its
// tunnel and of its cavern, rays go to the lamps, then from face to face, as
// light does. They are followed by Peras (src/rays.peras), on every core, and
// what they bring is kept in three pictures the page only reads. Run it again
// when tunnel.peras, hall.peras, mesh.peras, visitor.peras or the people change: a test
// of the example (e2e) asks a few hundred places whether their light is still
// theirs. Nothing is measured here.
// Usage: node scripts/infinities-light.mjs [--quick | --check]
//        --quick: a few rays a place, to see a change soon.
//        --check: one ray or two a place, nothing written.
// Writes examples/infinities/public/light-{tunnel,hall,spark}.webp.
import { Buffer } from "node:buffer";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";
import { gunzipSync } from "node:zlib";

const root = join(import.meta.dirname, "..");
const app = join(root, "examples", "infinities");
const work = join(root, "target", "infinities-light");
/** Numbers of a place, as src/yard.ts lists them. */
const SPOT = 8;

/** A list of numbers in the memory of a module of Peras.
 * @typedef {{ view(): Float32Array | Int32Array, release(): void }} List */
/** What src/rays.peras gives: a tree of the faces, the light that comes
 * straight, then of one more face at each bounce.
 * @typedef {object} Rays
 * @property {{ array(kind: string, length: number): List }} __perasHeap
 * @property {(...given: (List | number)[]) => number} grow
 * @property {(...given: (List | number)[]) => void} shine
 * @property {(...given: (List | number)[]) => void} bounce */
/** The yard where the collider is built, and what it raises.
 * @typedef {typeof import("../examples/infinities/src/yard.ts")} Yard
 * @typedef {import("../examples/infinities/src/yard.ts").Solid} Solid */
/**
 * What a worker is given.
 * @typedef {object} Given
 * @property {string} rays the module that follows them
 * @property {Float32Array} corners
 * @property {Int32Array} faces
 * @property {Float32Array} lamps
 * @property {Float32Array} spots the places, eight numbers each
 * @property {Float32Array} back what a texel gives back of each colour
 * @property {number} side
 * @property {number[]} many tries at the lamps, at the collision, rays beyond
 * @property {Float32Array<SharedArrayBuffer>} light what each texel gets
 * @property {Float32Array<SharedArrayBuffer>} next
 */

/** @param {Given} given */
async function follow(given) {
  /** @type {unknown} */
  const module = await import(given.rays);
  const rays = /** @type {Rays} */ (module);
  const heap = rays.__perasHeap;
  const held = (/** @type {string} */ kind, /** @type {Float32Array | Int32Array} */ data) => {
    const list = heap.array(kind, data.length);
    list.view().set(data);
    return list;
  };
  const [corners, lamps, spots, back] = [given.corners, given.lamps, given.spots, given.back].map(
    (list) => held("f32", list),
  );
  const faces = held("i32", given.faces);
  const many = given.faces.length / 3;
  const [boxes, packs] = [heap.array("f32", 24 * many), heap.array("f32", 36 * many)];
  const [kids, names] = [heap.array("i32", 4 * many), heap.array("i32", 4 * many)];
  rays.grow(corners, faces, many, boxes, kids, packs, names);
  const [tries = 1, sparks = 1, beyond = 1] = given.many;
  /** @type {{ from: number, to: number, light: List, seen: List }[]} */
  const blocks = [];
  /** @param {Float32Array} into @param {number} from @param {Float32Array | Int32Array} told */
  const put = (into, from, told) => {
    for (let i = 0; i < told.length / 4; i++) {
      const texel = given.spots[SPOT * (from + i) + 6] ?? 0;
      into.set(told.subarray(4 * i, 4 * i + 4), 4 * texel);
    }
  };
  const last = heap.array("f32", given.light.length);
  parentPort?.on("message", (/** @type {{ from: number, to: number } | "bounce"} */ order) => {
    if (order === "bounce") {
      last.view().set(given.light);
      for (const { from, to, light, seen } of blocks) {
        const now = heap.array("f32", 4 * (to - from));
        rays.bounce(from, to, beyond, light, seen, back, last, now);
        put(given.next, from, now.view());
        now.release();
      }
    } else {
      const { from, to } = order;
      const light = heap.array("f32", 4 * (to - from));
      const seen = heap.array("i32", beyond * (to - from));
      rays.shine(
        ...[corners, faces, boxes, kids, packs, names, lamps, given.lamps.length / 12],
        ...[spots, from, to, given.side, tries, sparks, beyond, light, seen],
      );
      put(given.next, from, light.view());
      blocks.push({ from, to, light, seen });
    }
    parentPort?.postMessage("done");
  });
  parentPort?.postMessage("done");
}

/** The texels whose light the page reads: 1 for each, but those of the lamps,
 * which shine by themselves.
 * @param {number[][]} spots @param {number} texels */
function read(spots, texels) {
  const known = new Uint8Array(texels);
  for (const list of spots)
    for (let i = 0; i < list.length; i += SPOT)
      if (![5, 6, 19].includes(list[i + 7] ?? 0)) known[list[i + 6] ?? 0] = 1;
  return known;
}

/** @param {"tunnel" | "hall"} name @param {Solid} solid @param {number} side
 * @param {ReturnType<Yard["places"]>} places @param {Yard["thicket"]} thicket
 * @param {number[]} many @param {string} rays */
async function lit(name, solid, side, { spots, back }, thicket, many, rays) {
  const shared = () => new Float32Array(new SharedArrayBuffer(16 * side * solid.rows));
  const [light, next] = [shared(), shared()];
  for (const [open, list] of spots.entries()) {
    if (list.length === 0) continue;
    const mine = Float32Array.from(list);
    const count = mine.length / SPOT;
    /** @type {Given} */
    const given = {
      ...{ rays, spots: mine, ...thicket(solid, name, open === 1) },
      ...{ back, side, many, light, next },
    };
    const workers = Array.from(
      { length: availableParallelism() },
      () => new Worker(new URL(import.meta.url), { workerData: given }),
    );
    const BLOCK = 2048;
    let from = 0;
    await Promise.all(
      workers.map(
        (w) =>
          new Promise((done, bad) => {
            w.on("error", bad);
            w.on("message", () => {
              if (from >= count) {
                w.removeAllListeners("message");
                done(null);
                return;
              }
              w.postMessage({ from, to: Math.min(count, from + BLOCK) });
              from += BLOCK;
            });
          }),
      ),
    );
    const take = () => {
      for (let i = 0; i < count; i++) {
        const texel = 4 * (mine[SPOT * i + 6] ?? 0);
        light.set(next.subarray(texel, texel + 4), texel);
      }
    };
    take();
    // Each time, the light of one more face met.
    for (let turn = 0; turn < 6; turn++) {
      await Promise.all(
        workers.map(
          (w) =>
            new Promise((done) => {
              w.once("message", done);
              w.postMessage("bounce");
            }),
        ),
      );
      take();
    }
    await Promise.all(workers.map((w) => w.terminate()));
    const all = count * many.reduce((a, b) => a + b, 0);
    console.log(
      `${name}: ${count.toLocaleString("en")} places, ${Math.round(all / 1e6).toLocaleString("en")} million rays`,
    );
  }
  return light;
}

/** @param {string} name @param {Uint8Array} pixels @param {number} wide @param {number} quality */
function written(name, pixels, wide, quality) {
  const file = join(app, "public", `${name}.webp`);
  const size = `${String(wide)}x${String(pixels.length / 3 / wide)}`;
  const made = spawnSync(
    "ffmpeg",
    [
      ...["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", size, "-i", "-"],
      ...["-c:v", "libwebp", "-quality", String(quality), "-compression_level", "6", file],
    ],
    { input: Buffer.from(pixels), maxBuffer: 1 << 28 },
  );
  if (made.status !== 0) throw new Error(made.stderr.toString());
  console.log(`${file}: ${size}, ${statSync(file).size.toLocaleString("en")} bytes`);
}

/** @type {unknown} */
const given = workerData;
if (!isMainThread) await follow(/** @type {Given} */ (given));
else {
  const check = process.argv.includes("--check");
  const quick = process.argv.includes("--quick");
  const started = performance.now();
  mkdirSync(work, { recursive: true });
  execFileSync("cargo", ["build", "--release", "-q", "-p", "perasc"], { cwd: root });
  const perasc = join(root, "target", "release", "perasc");
  const source = join(app, "src", "rays.peras");
  execFileSync(perasc, ["build", source, "--allocator", "tlsf", "--out", work]);
  const { createServer } = await import("vite");
  const vite = await createServer({
    ...{ root: app, logLevel: "error", appType: "custom" },
    server: { middlewareMode: true, hmr: false, ws: false },
  });
  try {
    const { raised, places, thicket, PLANS } = /** @type {Yard} */ (
      await vite.ssrLoadModule("/src/yard.ts")
    );
    const { KEPT } = /** @type {typeof import("../examples/infinities/src/machine.ts")} */ (
      await vite.ssrLoadModule("/src/machine.ts")
    );
    const many = check ? [1, 1, 2] : quick ? [24, 4, 32] : [128, 16, 224];
    /** By the logarithm, as the page reads it.
     * @param {number} x @param {number} dark @param {number} stops */
    const kept = (x, dark, stops) =>
      Math.max(0, Math.min(255, Math.round((255 * Math.log2(1 + x / dark)) / stops)));
    /** @type {unknown} */
    const packed = JSON.parse(readFileSync(join(app, "public", "people.json"), "utf8"));
    const people = Uint8Array.from(gunzipSync(Buffer.from(String(packed), "base64")));
    for (const name of /** @type {const} */ (["tunnel", "hall"])) {
      const { side } = PLANS[name];
      const solid = raised(name, people);
      const rays = pathToFileURL(join(work, "rays.js")).href;
      const own = places(solid, side);
      const light = await lit(name, solid, side, own, thicket, many, rays);
      const texels = side * solid.rows;
      const known = read(own.spots, texels);
      const [seen, spark] = [new Uint8Array(3 * texels), new Uint8Array(3 * texels)];
      // Where no light is read, that of the place before: a picture that is
      // compressed takes a little of what is beside.
      for (let t = 0, last = 0; t < texels; t++) {
        if (known[t] === 1) last = t;
        for (let n = 0; n < 3; n++)
          seen[3 * t + n] = kept(light[4 * last + n] ?? 0, KEPT.dark, KEPT.stops);
        const flash = kept(light[4 * last + 3] ?? 0, KEPT.darkSpark, KEPT.stopsSpark);
        spark.fill(flash, 3 * t, 3 * t + 3);
      }
      if (check) {
        if (!seen.some((v) => v > 100)) throw new Error(`${name}: no light`);
        continue;
      }
      written(`light-${name}`, seen, side, 86);
      if (name === "hall") written("light-spark", spark, side, 78);
    }
  } finally {
    await vite.close();
  }
  console.log(`${((performance.now() - started) / 1000).toFixed(0)} s`);
}
