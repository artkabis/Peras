import * as collider from "./collider.peras";
import * as grain from "./grain.peras";
import * as ground from "./ground.peras";
import { LAND } from "./land.ts";
import type { Built } from "./machine.ts";

// The yard where the collider is built, a worker for each part of it: it ends
// with its work, and gives its memory back.

export type Plan = "tunnel" | "hall" | "grain" | "land";
/** What a yard is asked: a part, and what it is made from. For a solid, the
 * people in it, as public/people.json holds them; for the land over it, the
 * picture of its heights, four numbers a point. */
export interface Works {
  plan: Plan;
  given: Uint8Array<ArrayBuffer>;
}
export type Delivery =
  | ({ kind: "solid" } & Built)
  | { kind: "grain"; data: Uint8Array<ArrayBuffer>; side: number }
  | { kind: "land"; corners: Float32Array<ArrayBuffer>; faces: Uint32Array<ArrayBuffer> }
  | { kind: "failed"; why: string };

/** How wide the picture of each one's light is, and room for its corners. */
export const PLANS = {
  tunnel: { side: 1024, corners: 160_000, faces: 220_000 },
  hall: { side: 2048, corners: 300_000, faces: 380_000 },
};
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

/** Numbers of a corner, as mesh.peras writes them; then of its lists. */
const CORNER = 16;
const [SHEETS, LAMPS] = [9 * 16_000, 12 * 200];

/** A solid as its module writes it: every list whole. */
export function raised(
  name: "tunnel" | "hall",
  people: Uint8Array,
): {
  corners: Float32Array<ArrayBuffer>;
  faces: Int32Array<ArrayBuffer>;
  lamps: Float32Array<ArrayBuffer>;
  sheets: Int32Array<ArrayBuffer>;
  rows: number;
  layers: number[];
  marks: number[];
} {
  const { side, corners: room, faces: most } = PLANS[name];
  const heap = collider.__perasHeap;
  const [corners, lamps] = [heap.array("f32", CORNER * room), heap.array("f32", LAMPS)];
  const [faces, sheets, told] = [
    heap.array("i32", 3 * most),
    heap.array("i32", SHEETS),
    heap.array("i32", 29),
  ];
  const crowd = bodies(people);
  const [own, ownFaces, starts] = [
    heap.array("f32", crowd.corners.length),
    heap.array("i32", crowd.faces.length),
    heap.array("i32", crowd.starts.length),
  ];
  own.view().set(crowd.corners);
  ownFaces.view().set(crowd.faces);
  starts.view().set(crowd.starts);
  collider.write(
    ...([name === "tunnel" ? 0 : 1, own, ownFaces, starts] as const),
    ...([corners, faces, lamps, sheets, told, side] as const),
  );
  const [points = 0, rows = 0, many = 0, lit = 0, ...rest] = told.view().slice();
  const layers = rest.slice(0, 5);
  const all = layers.reduce((a, b) => a + b, 0);
  const built = {
    corners: corners.view().slice(0, CORNER * points),
    faces: faces.view().slice(0, 3 * all),
    lamps: lamps.view().slice(0, 12 * lit),
    sheets: sheets.view().slice(0, 9 * many),
    rows,
    layers,
    marks: rest.slice(5),
  };
  for (const list of [own, ownFaces, starts, corners, lamps, faces, sheets, told]) list.release();
  return built;
}

export type Solid = ReturnType<typeof raised>;
/** Numbers of a place: where it is, the way it looks, its texel, its kind. */
export const SPOT = 8;

/** The places whose light is kept, a texel at each corner of a sheet and those
 * between on it: first what is always there, then the open magnet and who
 * looks at it. And what each texel gives back of each colour. */
export function places(solid: Solid, side: number): { spots: number[][]; back: Float32Array } {
  const { corners, sheets, rows } = solid;
  const spots: [number[], number[]] = [[], []];
  const back = new Float32Array(3 * side * rows);
  const at = (corner: number, n: number): number => corners[CORNER * corner + n] ?? 0;
  for (let k = 0; k < sheets.length; k += 9) {
    const [first = 0, across = 1, along = 1, tu = 2, tv = 2, lies = 0, layer = 0] = sheets.subarray(
      k,
      k + 9,
    );
    const own = spots[layer === 3 ? 1 : 0];
    const kind = at(first, 6);
    // Metal is no wall: what it takes, it sends on, but for a fifth.
    const gives = (corner: number, texel: number): void => {
      const much = at(corner, 15) > 0.5 || kind === 5 ? 0.8 : 1;
      for (let n = 0; n < 3; n++) back[3 * texel + n] = at(corner, 12 + n) * much;
    };
    if (lies === 2) {
      for (let i = first; i < first + across; i++) {
        const texel = at(i, 9) * side + at(i, 8);
        for (let n = 0; n < 6; n++) own.push(at(i, n));
        own.push(texel, at(i, 6));
        gives(i, texel);
      }
      continue;
    }
    const [x, y] = [Math.round(at(first, 8)), Math.round(at(first, 9))];
    for (let j = 0; j < tv; j++)
      for (let i = 0; i < tu; i++) {
        const [u, v] = [(i / (tu - 1)) * across, (j / (tv - 1)) * along];
        const [a, b] = [Math.min(across - 1, Math.floor(u)), Math.min(along - 1, Math.floor(v))];
        const [fu, fv] = [u - a, v - b];
        const corner = first + b * (across + 1) + a;
        const mix = (n: number): number =>
          (at(corner, n) * (1 - fu) + at(corner + 1, n) * fu) * (1 - fv) +
          (at(corner + across + 1, n) * (1 - fu) + at(corner + across + 2, n) * fu) * fv;
        const way = [mix(3), mix(4), mix(5)];
        const long = Math.hypot(...way) || 1;
        const texel = lies === 1 ? (y + i) * side + x + j : (y + j) * side + x + i;
        own.push(mix(0), mix(1), mix(2), ...way.map((w) => w / long), texel, kind);
        gives(first, texel);
      }
  }
  return { spots, back };
}

/** Kinds of face that stop no light: the lamps, their own; a sign, stuck on
 * what does; the day at the end of the tunnel. */
const CLEAR = new Set([5, 17, 19, 20]);
/** The length of the tunnel that repeats. */
const LONG = 53.45;
/** What rays go through: three lengths of the tunnel, so that light comes from
 * beyond, its first magnet closed or `open`; or the cavern. */
export function thicket(
  solid: Solid,
  name: "tunnel" | "hall",
  open: boolean,
): { corners: Float32Array; faces: Int32Array; lamps: Float32Array } {
  const shifts = name === "tunnel" ? [0, -LONG, LONG] : [0];
  const [points, lit] = [solid.corners.length / CORNER, solid.lamps.length / 12];
  const corners = new Float32Array(solid.corners.length * shifts.length);
  const lamps = new Float32Array(solid.lamps.length * shifts.length);
  const faces: number[] = [];
  for (const [k, by] of shifts.entries()) {
    corners.set(solid.corners, k * solid.corners.length);
    lamps.set(solid.lamps, k * solid.lamps.length);
    for (let i = k * points; i < (k + 1) * points; i++)
      corners[CORNER * i] = (corners[CORNER * i] ?? 0) + by;
    for (let i = k * lit; i < (k + 1) * lit; i++) lamps[12 * i] = (lamps[12 * i] ?? 0) + by;
    let from = 0;
    for (const [layer, count] of solid.layers.entries()) {
      const there = layer < 2 || layer === (k === 0 && open ? 3 : 2);
      for (let i = 3 * from; there && i < 3 * (from + count); i += 3) {
        const [a = 0, b = 0, c = 0] = solid.faces.subarray(i, i + 3);
        if (!CLEAR.has(solid.corners[CORNER * a + 6] ?? 0))
          faces.push(a + k * points, b + k * points, c + k * points);
      }
      from += count;
    }
  }
  return { corners, faces: Int32Array.from(faces), lamps };
}

/** Its corners as a graphics card reads them, 32 bytes each: the place, the
 * way, what it is made of, its colour and how rough, its texel, how far along
 * its sheet. */
function packed(corners: Float32Array, side: number, rows: number): Uint8Array<ArrayBuffer> {
  const many = corners.length / CORNER;
  const out = new ArrayBuffer(32 * many);
  const [real, small, bytes, short] = [
    new Float32Array(out),
    new Int8Array(out),
    new Uint8Array(out),
    new Uint16Array(out),
  ];
  for (let i = 0; i < many; i++) {
    const at = (k: number): number => corners[CORNER * i + k] ?? 0;
    for (let k = 0; k < 3; k++) {
      real[8 * i + k] = at(k);
      small[32 * i + 12 + k] = Math.round(127 * at(3 + k));
      // Dark colours keep their steps by their square roots.
      bytes[32 * i + 16 + k] = Math.round(255 * Math.sqrt(at(12 + k)));
    }
    bytes[32 * i + 15] = at(6) + (at(15) > 0.5 ? 64 : 0);
    bytes[32 * i + 19] = Math.round(255 * at(7));
    short[16 * i + 10] = Math.round((65535 * at(8)) / side);
    short[16 * i + 11] = Math.round((65535 * at(9)) / rows);
    real[8 * i + 6] = at(10);
    real[8 * i + 7] = at(11);
  }
  return bytes;
}

/** The faces of the land over the collider, from the picture of its heights: four numbers a corner, east,
 * north, how high the ground, how high what stands on it. */
export function landed(picture: Uint8Array): {
  corners: Float32Array<ArrayBuffer>;
  faces: Uint32Array<ArrayBuffer>;
} {
  const heap = ground.__perasHeap;
  const heights = heap.array("u8", picture.length / 4);
  const seen = heights.view();
  for (let i = 0; i < seen.length; i++) seen[i] = picture[4 * i] ?? 0;
  const [corners, faces, told] = [
    heap.array("f32", 4 * 200_000),
    heap.array("i32", 3 * 400_000),
    heap.array("i32", 2),
  ];
  ground.ground(heights, ...LAND.middle, ...LAND.foot, corners, faces, told);
  const [many = 0, all = 0] = told.view();
  const made = {
    corners: corners.view().slice(0, 4 * many),
    faces: new Uint32Array(faces.view().slice(0, 3 * all).buffer),
  };
  for (const list of [heights, corners, faces, told]) list.release();
  return made;
}

const say = (told: Delivery, given: Transferable[] = []): void => {
  postMessage(told, { transfer: given });
};
/** Only where it is a worker: a test asks `raised` itself. */
if ("importScripts" in globalThis)
  addEventListener("message", (e: MessageEvent<Works>) => {
    const { plan, given } = e.data;
    try {
      if (plan === "grain") {
        const side = 512;
        const out = grain.__perasHeap.array("u8", 16 * side * side);
        grain.grain(out, side);
        const data = out.view().slice();
        say({ kind: "grain", data, side }, [data.buffer]);
      } else if (plan === "land") {
        const { corners, faces } = landed(given);
        say({ kind: "land", corners, faces }, [corners.buffer, faces.buffer]);
      } else {
        const { corners, faces, rows, layers, marks } = raised(plan, given);
        const { side } = PLANS[plan];
        const points = packed(corners, side, rows);
        const index = new Uint32Array(faces.buffer);
        say({ kind: "solid", name: plan, points, faces: index, layers, side, rows, marks }, [
          points.buffer,
          index.buffer,
        ]);
      }
    } catch (error) {
      say({ kind: "failed", why: error instanceof Error ? error.message : String(error) });
    }
    close();
  });
