// The shore: a person solid and lit on a quay of Lake Geneva, and one camera
// that closes on her hand, then on the print of a fingertip. Her body, hair
// and clothes are MakeHuman's (CC0), posed and smoothed: public/shore/, and
// shore.pose.json says where her hand is. Lengths in decimetres; she faces +z.

import type { Pictures } from "./pictures.ts";
import { programs, type Program, type View } from "./scene.ts";
import pose from "./shore.pose.json";
import {
  BACK,
  CAST,
  CLOTH,
  CLOUD,
  COPY,
  CUT,
  EYES,
  FINE,
  HAIR,
  MESH,
  SKIN,
  SPREAD,
  STONE,
  WHOLE,
} from "./shore-shaders.ts";
import { cross, dot, mix, mixed, plus, smooth, unit, type Vec3 } from "./space.ts";

const PARTS = ["skin", "hand", "suit", "shoes", "hair", "eyes", "brows", "lashes"] as const;
type Part = (typeof PARTS)[number];
/** The photographs of her, in pictures.ts's care. */
export const SHORE_PICTURES = [
  "skin",
  "suit",
  "suit-normals",
  "shoes",
  "shoes-normals",
  "hair",
  "eyes",
  "brows",
  "lashes",
].map((name) => `shore/${name}`);
/** What the page's film curve, at this many times the light, shows as the
 * curve the shore was first made with (Hill's and Narkowicz's fits). */
const GAIN = 1.8;

// --- When --------------------------------------------------------------------

/** Where the shore takes over from the country, hidden in the cloud. */
export const SWITCH = 0.41;

/** How much of the shore is before the eye at a place of the ring, and how
 * thick the cloud is there. */
export function shoreAt(place: number): { seen: number; cloud: number } {
  return {
    // Its end fades as the print turns into the matter of the egg.
    seen: place < SWITCH ? 0 : 1 - smooth(0.478, 0.488, place),
    cloud: smooth(0.402, SWITCH - 0.001, place) * (1 - smooth(SWITCH + 0.001, 0.419, place)),
  };
}

// --- Where the eye is ---------------------------------------------------------

export interface Shot {
  /** What is looked at, the way from it to the eye, and how far. */
  at: Vec3;
  dir: Vec3;
  dist: number;
  /** The angle seen on a wide screen, in degrees, from top to bottom. */
  fov: number;
  /** How much what is behind is blurred, from 0 to 1. */
  dof: number;
  /** Half the side of what the shadows cover. */
  half: number;
}

const three = (v: readonly number[] | undefined): Vec3 => [v?.[0] ?? 0, v?.[1] ?? 0, v?.[2] ?? 0];
/** Out of her raised palm, toward the eye that reads it. */
const PALM = unit(three(pose.palm.normal));
const MIDDLE = three(pose.middle);
const [ROOT, TIP] = [three(pose.tips["finger2-3.R"][0]), three(pose.tips["finger2-3.R"][1])];
const ALONG = unit(plus(TIP, ROOT, -1));
/** The middle of the forefinger's print. */
const PRINT = plus(plus(TIP, ALONG, -0.095), PALM, 0.075);
const FEET = pose.feet;
const SUN = unit([-0.62, 0.42, 0.55]);

const shot = (eye: Vec3, at: Vec3, fov: number, dof: number, half: number): Shot => {
  const v = plus(eye, at, -1);
  return { at, dir: unit(v), dist: Math.hypot(...v), fov, dof, half };
};
const closer = (s: Shot, by: number): Shot => ({ ...s, dist: s.dist * by });

const WIDE = shot([-11, 3.2, 33], [-0.2, 0.6, 0], 34, 0, 13);
const MEDIUM = shot([-4.5, 6.4, 17.5], [-0.9, 4.4, 0.8], 30, 0.55, 7);
const HAND = shot(
  plus(plus(MIDDLE, PALM, 4.9), [1.25, 0.35, 0]),
  plus(MIDDLE, [0, -0.12, 0]),
  26,
  1,
  1.6,
);
const FINGER = shot(
  plus(plus(TIP, PALM, 1), [0.12, 0.04, 0]),
  plus(TIP, [0, -0.07, 0]),
  19,
  1,
  0.3,
);
/** Straight at the print, 1.2 cm across. */
const PRINTED = shot(plus(plus(PRINT, PALM, 0.36), [0.04, 0.015, 0]), PRINT, 19, 1, 0.3);
/** Over the quay, where the cloud lets one see it. */
const HIGH: Shot = { ...WIDE, dir: unit([WIDE.dir[0], 1.6, WIDE.dir[2]]), dist: 420 };

/** The camera's way along the ring: each shot at its place, held where the
 * journey dwells (path.apeiron's widths say how wide it is there). */
const KEYS: readonly (readonly [number, Shot])[] = [
  [0.404, HIGH],
  [0.419, WIDE],
  [0.428, closer(WIDE, 0.95)],
  [0.438, MEDIUM],
  [0.449, HAND],
  [0.456, closer(HAND, 0.965)],
  [0.465, FINGER],
  [0.473, PRINTED],
  [0.479, closer(PRINTED, 0.94)],
  [0.492, closer(PRINTED, 0.4)],
];

const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** Between two shots: the distance as powers, what is looked at following it,
 * so that what is aimed at holds still on the screen as one closes in. */
function between(a: Shot, b: Shot, t: number): Shot {
  const e = ease(Math.max(0, Math.min(1, t)));
  const dist = Math.exp(mix(Math.log(a.dist), Math.log(b.dist), e));
  const w = Math.abs(a.dist - b.dist) > 0.5 ? (a.dist - dist) / (a.dist - b.dist) : e;
  return {
    at: mixed(a.at, b.at, w),
    dir: unit(mixed(a.dir, b.dir, e)),
    dist,
    fov: mix(a.fov, b.fov, e),
    dof: mix(a.dof, b.dof, e),
    half: Math.exp(mix(Math.log(a.half), Math.log(b.half), e)),
  };
}

/** The camera at a place of the ring, turned by the finger about what it looks
 * at, never under the quay, and brought closer by a pinch. */
export function shoreShot(place: number, lean: readonly [number, number] = [0, 0], zoom = 1): Shot {
  let i = 0;
  while (i < KEYS.length - 2 && place >= (KEYS[i + 1]?.[0] ?? 1)) i++;
  const [from, a] = KEYS[i] ?? [0, WIDE];
  const [to, b] = KEYS[i + 1] ?? [1, WIDE];
  const s = between(a, b, (place - from) / (to - from));
  const dist = s.dist / Math.max(0.6, Math.min(3, zoom));
  const azimuth = Math.atan2(s.dir[0], s.dir[2]) - Math.max(-1.3, Math.min(1.3, lean[0]));
  const lowest = Math.asin(Math.max(-0.9, Math.min(1, (FEET + 0.4 - s.at[1]) / dist)));
  const height = Math.max(lowest, Math.min(1.35, Math.asin(s.dir[1]) + 0.6 * lean[1]));
  return {
    ...s,
    dist,
    dir: [
      Math.sin(azimuth) * Math.cos(height),
      Math.sin(height),
      Math.cos(azimuth) * Math.cos(height),
    ],
  };
}

/** Half the height seen, as the tangent of half its angle. Held upright, a
 * phone sees more from top to bottom to keep the width; a wide screen a little
 * more too, under the words that push the picture up. */
export const fit = (tan: number, aspect: number): number =>
  aspect < 1 ? tan * Math.min(1.75, 1 / aspect) : tan * 1.15;

// --- Matrices, column by column -----------------------------------------------

function product(a: number[], b: number[]): number[] {
  const m = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++)
        m[c * 4 + r] = (m[c * 4 + r] ?? 0) + (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0);
  return m;
}
function looking(eye: Vec3, at: Vec3, up: Vec3): number[] {
  const z = unit(plus(eye, at, -1));
  const x = unit(cross(up, z));
  const y = cross(z, x);
  return [
    ...[x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0],
    ...[-dot(x, eye), -dot(y, eye), -dot(z, eye), 1],
  ];
}

// --- The folds of the palm and of the fingers ---------------------------------

/** From the bones: the three lines of the palm, the wrist's two, and at each
 * finger one at its root and two at its joints; 32 segments at most. */
function folds(): { a: Float32Array; b: Float32Array; wide: Float32Array } {
  const joints = pose.joints;
  const wrist = three(joints.wrist);
  const along = plus(three(joints["3"][0]), wrist, -1);
  const length = Math.hypot(...along);
  const side = plus(three(joints["2"][0]), three(joints["5"][0]), -1);
  const width = Math.hypot(...side);
  const centre = mixed(three(joints["2"][0]), three(joints["5"][0]), 0.5);
  const v = unit(along);
  const u = unit(plus(side, v, -dot(side, v)));
  const onPalm = ([x, y]: readonly [number, number]): Vec3 =>
    plus(plus(plus(wrist, v, y * length), u, x * width), u, dot(plus(centre, wrist, -1), u));
  const segments: [Vec3, Vec3, number][] = [];
  const line = (points: [number, number][], wide: number): void => {
    for (let i = 0; i + 1 < points.length; i++)
      segments.push([onPalm(points[i] ?? [0, 0]), onPalm(points[i + 1] ?? [0, 0]), wide]);
  };
  line(
    [
      [-0.6, 0.74],
      [-0.3, 0.76],
      [0, 0.81],
      [0.18, 0.9],
    ],
    0.019,
  );
  line(
    [
      [0.56, 0.66],
      [0.26, 0.64],
      [-0.05, 0.57],
      [-0.34, 0.47],
    ],
    0.019,
  );
  line(
    [
      [0.56, 0.66],
      [0.3, 0.53],
      [0.16, 0.34],
      [0.14, 0.14],
      [0.18, 0.02],
    ],
    0.02,
  );
  line(
    [
      [-0.42, 0],
      [0, -0.02],
      [0.42, 0],
    ],
    0.015,
  );
  line(
    [
      [-0.4, -0.09],
      [0, -0.11],
      [0.4, -0.09],
    ],
    0.013,
  );
  for (const finger of ["2", "3", "4", "5", "1"] as const) {
    const [j1, j2, j3, tip] = [0, 1, 2, 3].map((k) => three(joints[finger][k])) as [
      Vec3,
      Vec3,
      Vec3,
      Vec3,
    ];
    const way = (from: Vec3, to: Vec3): Vec3 => plus(to, from, -1);
    const at: [Vec3, Vec3, number][] =
      finger === "1"
        ? [
            [j2, way(j2, j3), 0.085],
            [j3, way(j3, tip), 0.075],
          ]
        : [
            [mixed(j1, j2, 0.3), way(j1, j2), 0.075],
            [j2, way(j2, j3), 0.066],
            [mixed(j2, j3, 0.08), way(j2, j3), 0.064],
            [j3, way(j3, tip), 0.055],
          ];
    for (const [joint, bone, halfway] of at) {
      const across = unit(cross(unit(bone), PALM));
      segments.push([plus(joint, across, -halfway), plus(joint, across, halfway), 0.014]);
    }
  }
  const [a, b, wide] = [new Float32Array(96), new Float32Array(96), new Float32Array(32)];
  for (const [i, [from, to, w]] of segments.slice(0, 32).entries()) {
    a.set(from, 3 * i);
    b.set(to, 3 * i);
    wide[i] = w;
  }
  return { a, b, wide };
}

// --- The shore drawn ------------------------------------------------------------

export interface Moment {
  place: number;
  lean: readonly [number, number];
  zoom: number;
  time: number;
  /** How much of the shore, and of the cloud, from 0 to 1. */
  seen: number;
  cloud: number;
}

export interface Shore {
  /** Asks for her meshes, or gives them back. */
  want(wanted: boolean): void;
  step(dt: number): void;
  /** How much it can be drawn, 0 to 1: as a photograph, she never appears at
   * once, and the points stand for her until then. */
  readonly ready: number;
  draw(view: View, moment: Moment): void;
}

interface Mesh {
  array: WebGLVertexArrayObject;
  buffers: WebGLBuffer[];
  count: number;
  type: number;
  /** The box its corners are told in. */
  lo: Vec3;
  size: Vec3;
}

export function shores(gl: WebGL2RenderingContext, pictures: Pictures): Shore {
  const make = programs(gl);
  const made = new Map<string, Program>();
  const program = (name: string, vertex: string, fragment: string): Program => {
    let p = made.get(name);
    if (p === undefined) {
      p = make(vertex, fragment);
      made.set(name, p);
    }
    p.use();
    return p;
  };
  const floats =
    gl.getExtension("EXT_color_buffer_float") !== null ||
    gl.getExtension("EXT_color_buffer_half_float") !== null;
  const none = gl.createVertexArray();
  const whole = (): void => {
    gl.bindVertexArray(none);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const meshes = new Map<Part, Mesh>();
  let set: { floor: Mesh; iron: Mesh } | null = null;
  let shadows: {
    texture: WebGLTexture;
    frame: WebGLFramebuffer;
    side: number;
    of: string;
  } | null = null;
  let spread: {
    size: string;
    w: number;
    h: number;
    depth: WebGLRenderbuffer;
    pictures: { texture: WebGLTexture; frame: WebGLFramebuffer }[];
  } | null = null;
  const creases = folds();
  let wanted = false;
  let generation = 0;
  let here = 0;

  /** A part's buffers, its corners as public/shore/ packs them: 16 bytes,
   * the place in its box, the way it faces, the picture. */
  const packed = (name: Part, corners: ArrayBuffer, index: ArrayBuffer): Mesh => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    for (const [place, size, type, from] of [
      [0, 3, gl.UNSIGNED_SHORT, 0],
      [1, 4, gl.INT_2_10_10_10_REV, 8],
      [2, 2, gl.UNSIGNED_SHORT, 12],
    ] as const) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, type, true, 16, from);
    }
    const elements = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const [lo, size] = (pose.bounds as Record<Part, number[][]>)[name];
    return {
      array,
      buffers: [vertices, elements],
      count: index.byteLength / 2,
      type: gl.UNSIGNED_SHORT,
      lo: three(lo),
      size: three(size),
    };
  };
  /** A mesh of the quay, from its quads: corners, the way they face, and what
   * the stone reads there. */
  const quads = (faces: [Vec3[], Vec3, [number, number][]][]): Mesh => {
    const v: number[] = [];
    const index: number[] = [];
    for (const [corners, n, uvs] of faces) {
      const b = v.length / 8;
      for (const [k, p] of corners.entries()) v.push(...p, ...n, ...(uvs[k] ?? [0, 0]));
      index.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    const vertices = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    for (const [place, size, from] of [
      [0, 3, 0],
      [1, 3, 12],
      [2, 2, 24],
    ] as const) {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, 32, from);
    }
    const elements = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {
      array,
      buffers: [vertices, elements],
      count: index.length,
      type: gl.UNSIGNED_SHORT,
      lo: [0, 0, 0],
      size: [1, 1, 1],
    };
  };
  /** The waterfront behind her, its slabs and its iron rail. */
  const quay = (): { floor: Mesh; iron: Mesh } => {
    const EDGE = -5;
    const flat: [number, number][] = [
      [0, 0],
      [120, 0],
      [120, 40 - EDGE],
      [0, 40 - EDGE],
    ];
    const floor = quads([
      [
        [
          [-60, FEET, 40],
          [60, FEET, 40],
          [60, FEET, EDGE],
          [-60, FEET, EDGE],
        ],
        [0, 1, 0],
        flat,
      ],
      [
        [
          [-60, FEET, EDGE],
          [60, FEET, EDGE],
          [60, FEET - 9, EDGE],
          [-60, FEET - 9, EDGE],
        ],
        [0, 0, -1],
        [
          [0, 50],
          [120, 50],
          [120, 59],
          [0, 59],
        ],
      ],
    ]);
    const tube = (a: Vec3, b: Vec3, r: number): [Vec3[], Vec3, [number, number][]][] => {
      const d = unit(plus(b, a, -1));
      const x = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const y = cross(d, x);
      const iron: [number, number][] = [
        [-1, 0],
        [-1, 0],
        [-1, 0],
        [-1, 0],
      ];
      return Array.from({ length: 14 }, (_, s) => {
        const [from, to] = [(s / 14) * 2 * Math.PI, ((s + 1) / 14) * 2 * Math.PI];
        const at = (p: Vec3, angle: number): Vec3 =>
          plus(plus(p, x, r * Math.cos(angle)), y, r * Math.sin(angle));
        const half = (from + to) / 2;
        const n = unit(plus(plus([0, 0, 0], x, Math.cos(half)), y, Math.sin(half)));
        return [[at(a, from), at(a, to), at(b, to), at(b, from)], n, iron];
      });
    };
    const rail = EDGE + 0.6;
    const posts = Array.from({ length: 9 }, (_, i) => -55 + 14.5 * i).flatMap((x) =>
      tube([x, FEET, rail], [x, FEET + 10.4, rail], 0.26),
    );
    const iron = quads([
      ...tube([-60, FEET + 10.4, rail], [60, FEET + 10.4, rail], 0.32),
      ...tube([-60, FEET + 5.4, rail], [60, FEET + 5.4, rail], 0.18),
      ...posts,
    ]);
    return { floor, iron };
  };

  const drawn = (p: Program, m: Mesh): void => {
    gl.uniform3fv(p("lo"), m.lo);
    gl.uniform3fv(p("size"), m.size);
    gl.bindVertexArray(m.array);
    gl.drawElements(gl.TRIANGLES, m.count, m.type, 0);
  };

  const release = (m: Mesh): void => {
    gl.deleteVertexArray(m.array);
    for (const b of m.buffers) gl.deleteBuffer(b);
  };
  const drop = (): void => {
    for (const m of meshes.values()) release(m);
    meshes.clear();
    if (set !== null) {
      release(set.floor);
      release(set.iron);
      set = null;
    }
    if (shadows !== null) {
      gl.deleteTexture(shadows.texture);
      gl.deleteFramebuffer(shadows.frame);
      shadows = null;
    }
    forgetSpread();
    here = 0;
  };
  function forgetSpread(): void {
    if (spread === null) return;
    gl.deleteRenderbuffer(spread.depth);
    for (const { texture, frame } of spread.pictures) {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
    }
    spread = null;
  }

  const bytes = async (name: string): Promise<ArrayBuffer> => {
    const answer = await fetch(new URL(`./shore/${name}.bin`, document.baseURI));
    if (!answer.ok) throw new Error(`${name}: ${String(answer.status)}`);
    return answer.arrayBuffer();
  };

  /** What casts shadows seen from the sun, when what it covers moved. */
  const cast = (s: Shot, wide: number): number[] => {
    const centre: Vec3 = s.half > 9 ? [0, -1, 0] : s.at;
    const light = product(
      // prettier-ignore
      [1 / s.half, 0, 0, 0, 0, 1 / s.half, 0, 0, 0, 0, -2 / 79, 0, 0, 0, -81 / 79, 1],
      looking(plus(centre, SUN, 40), centre, [0, 1, 0]),
    );
    const side = wide > 1000 ? 2048 : 1024;
    if (shadows?.side !== side) {
      if (shadows !== null) {
        gl.deleteTexture(shadows.texture);
        gl.deleteFramebuffer(shadows.frame);
      }
      const texture = gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, side, side);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      const frame = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
      gl.drawBuffers([gl.NONE]);
      shadows = { texture, frame, side, of: "" };
    }
    const of = [...centre, s.half].map((v) => v.toFixed(4)).join();
    if (shadows.of === of) return light;
    shadows.of = of;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadows.frame);
    gl.viewport(0, 0, side, side);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const p = program("cast", CAST, CUT);
    gl.uniformMatrix4fv(p("light"), false, light);
    gl.uniform1i(p("map"), 0);
    gl.activeTexture(gl.TEXTURE0);
    // Only her hair's picture is read, where it is cut through.
    gl.bindTexture(gl.TEXTURE_2D, pictures.get("shore/hair"));
    for (const [part, m] of meshes) {
      if (part === "brows" || part === "lashes") continue;
      gl.uniform1f(p("cut"), part === "hair" ? 0.4 : 0);
      drawn(p, m);
    }
    gl.uniform1f(p("cut"), 0);
    if (set !== null) drawn(p, set.iron);
    return light;
  };

  /** What a program of the shore is told of the camera and the light. */
  interface Seen {
    eye: Vec3;
    vp: number[];
    light: number[];
    soft: number;
    gain: number;
  }
  const lit = (name: string, fragment: string, seen: Seen): Program => {
    const p = program(name, MESH, fragment);
    gl.uniformMatrix4fv(p("vp"), false, seen.vp);
    gl.uniformMatrix4fv(p("light"), false, seen.light);
    gl.uniform3fv(p("eye"), seen.eye);
    gl.uniform3fv(p("sun"), SUN);
    gl.uniform1f(p("soft"), seen.soft);
    gl.uniform1f(p("gain"), seen.gain);
    gl.uniform1i(p("shade"), 2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, shadows?.texture ?? null);
    gl.activeTexture(gl.TEXTURE0);
    return p;
  };

  const background = (
    seen: Seen,
    frame: { fwd: Vec3; right: Vec3; up: Vec3; tanHalf: number; aspect: number },
    aside: [number, number],
    time: number,
  ): void => {
    const p = program("back", WHOLE, BACK);
    gl.uniform3fv(p("eye"), seen.eye);
    gl.uniform3fv(p("right"), frame.right);
    gl.uniform3fv(p("up"), frame.up);
    gl.uniform3fv(p("fwd"), frame.fwd);
    gl.uniform3fv(p("sun"), SUN);
    gl.uniform1f(p("tanHalf"), frame.tanHalf);
    gl.uniform1f(p("aspect"), frame.aspect);
    gl.uniform1f(p("water"), FEET - 9);
    gl.uniform1f(p("time"), time);
    gl.uniform1f(p("gain"), seen.gain);
    gl.uniform2fv(p("aside"), aside);
    whole();
    if (set === null) return;
    const stone = lit("stone", STONE, seen);
    drawn(stone, set.floor);
    drawn(stone, set.iron);
  };

  /** What is behind, out of focus: drawn small, spread, then laid under her. */
  const soften = (view: View, dof: number, paint: () => void): WebGLTexture | null => {
    const [w, h] = [Math.max(2, view.width >> 2), Math.max(2, view.height >> 2)];
    const size = `${String(w)}x${String(h)}`;
    if (spread?.size !== size) {
      forgetSpread();
      const depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      const targets = [0, 1].map(() => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texStorage2D(gl.TEXTURE_2D, 1, floats ? gl.RGBA16F : gl.RGBA8, w, h);
        for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
          gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
        for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
          gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
        const frame = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
        return { texture, frame };
      });
      spread = { size, w, h, depth, pictures: targets };
    }
    const [a, b] = spread.pictures;
    if (a === undefined || b === undefined) return null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.frame);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    paint();
    gl.disable(gl.DEPTH_TEST);
    const p = program("spread", WHOLE, SPREAD);
    gl.uniform1i(p("map"), 0);
    gl.uniform1f(p("gain"), 1);
    gl.activeTexture(gl.TEXTURE0);
    for (const [from, to, x, y] of [
      [a, b, 1.6, 0],
      [b, a, 0, 1.6],
      [a, b, 0.7, 0],
      [b, a, 0, 0.7],
    ] as const) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame);
      gl.bindTexture(gl.TEXTURE_2D, from.texture);
      gl.uniform2f(p("stride"), (x * dof) / w, (y * dof) / h);
      whole();
    }
    gl.enable(gl.DEPTH_TEST);
    return a.texture;
  };

  const person = (seen: Seen): void => {
    const way = ALONG;
    const tipSide = unit(cross(way, PALM));
    const show = (part: Part, p: Program): void => {
      const m = meshes.get(part);
      if (m !== undefined) drawn(p, m);
    };
    const picture = (p: Program, name: string, unitOf: number, given: string): void => {
      gl.activeTexture(gl.TEXTURE0 + unitOf);
      gl.bindTexture(gl.TEXTURE_2D, pictures.get(given));
      gl.uniform1i(p(name), unitOf);
    };
    const skin = lit("skin", SKIN, seen);
    picture(skin, "map", 0, "shore/skin");
    gl.uniform3fv(skin("foldA"), creases.a);
    gl.uniform3fv(skin("foldB"), creases.b);
    gl.uniform1fv(skin("foldW"), creases.wide);
    gl.uniform3fv(skin("tipAt"), PRINT);
    gl.uniform3fv(skin("tipWay"), way);
    gl.uniform3fv(skin("tipSide"), tipSide);
    gl.uniform3fv(skin("palmOut"), PALM);
    gl.uniform1f(skin("palmar"), 0);
    show("skin", skin);
    gl.uniform1f(skin("palmar"), 1);
    show("hand", skin);
    const cloth = lit("cloth", CLOTH, seen);
    for (const [part, rough, sheen] of [
      ["suit", 0.82, 0.18],
      ["shoes", 0.42, 0],
    ] as const) {
      picture(cloth, "map", 0, `shore/${part}`);
      picture(cloth, "bumps", 1, `shore/${part}-normals`);
      gl.uniform1f(cloth("rough"), rough);
      gl.uniform1f(cloth("sheen"), sheen);
      show(part, cloth);
    }
    const eyes = lit("eyes", EYES, seen);
    picture(eyes, "map", 0, "shore/eyes");
    show("eyes", eyes);
    const hair = lit("hair", HAIR, seen);
    picture(hair, "map", 0, "shore/hair");
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    show("hair", hair);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // Last, what is thin and see-through.
    const fine = lit("fine", FINE, seen);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const part of ["brows", "lashes"] as const) {
      picture(fine, "map", 0, `shore/${part}`);
      show(part, fine);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  };

  const scene = (view: View, moment: Moment): void => {
    const s = shoreShot(moment.place, moment.lean, moment.zoom);
    const aspect = view.width / view.height;
    const tan = Math.tan((s.fov * Math.PI) / 360);
    const fitted = fit(tan, aspect);
    const eye = plus(s.at, s.dir, s.dist);
    const fwd = unit(plus(s.at, eye, -1));
    const right = unit(cross(fwd, [0, 1, 0]));
    const up = cross(right, fwd);
    const near = Math.max(0.02, s.dist * 0.05);
    const far = 4000;
    // prettier-ignore
    const lens = [1 / (fitted * aspect), 0, 0, 0, 0, 1 / fitted, 0, 0, -view.aside[0], -view.aside[1], (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    set ??= quay();
    const seen: Seen = {
      eye,
      vp: product(lens, looking(eye, s.at, up)),
      light: cast(s, view.width),
      soft: 0.06 / (2 * s.half),
      gain: GAIN * moment.seen,
    };
    const frame = { fwd, right, up, tanHalf: fitted, aspect };
    const behind =
      s.dof > 0.04
        ? soften(view, s.dof, () => {
            background({ ...seen, gain: 1 }, frame, view.aside, moment.time);
          })
        : null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, view.into);
    gl.viewport(0, 0, view.width, view.height);
    // The country's depths, under, are not hers.
    gl.clear(gl.DEPTH_BUFFER_BIT);
    if (behind === null) background(seen, frame, view.aside, moment.time);
    else {
      const copy = program("copy", WHOLE, COPY);
      gl.disable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, behind);
      gl.uniform1i(copy("map"), 0);
      gl.uniform1f(copy("gain"), seen.gain);
      whole();
      gl.enable(gl.DEPTH_TEST);
    }
    person(seen);
    // The points drawn after are over her: her depths are not theirs.
    gl.clear(gl.DEPTH_BUFFER_BIT);
    for (const unitOf of [2, 1, 0]) {
      gl.activeTexture(gl.TEXTURE0 + unitOf);
      gl.bindTexture(gl.TEXTURE_2D, null);
    }
    gl.bindVertexArray(null);
  };

  const veil = (view: View, moment: Moment): void => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, view.into);
    gl.viewport(0, 0, view.width, view.height);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = program("cloud", WHOLE, CLOUD);
    gl.uniform1f(p("aspect"), view.width / view.height);
    // Its billows grow as one falls into it.
    gl.uniform1f(p("near"), 1.5 * Math.exp(-(moment.place - SWITCH) * 120));
    gl.uniform1f(p("amount"), moment.cloud);
    gl.uniform1f(p("gain"), GAIN);
    whole();
  };

  return {
    want(yes) {
      if (yes === wanted) return;
      wanted = yes;
      const mine = ++generation;
      if (!yes) {
        drop();
        return;
      }
      Promise.all(
        PARTS.map(async (name) => {
          const [corners, index] = await Promise.all([bytes(`${name}-v`), bytes(`${name}-i`)]);
          return [name, corners, index] as const;
        }),
      )
        .then((all) => {
          if (mine !== generation) return;
          for (const [name, corners, index] of all) meshes.set(name, packed(name, corners, index));
        })
        // Without her meshes the points stand for her still.
        .catch(() => undefined);
    },
    step(dt) {
      const come =
        meshes.size === PARTS.length && SHORE_PICTURES.every((name) => pictures.here(name) > 0);
      here = come ? Math.min(1, here + dt * 1.8) : 0;
    },
    get ready() {
      return here * here * (3 - 2 * here);
    },
    draw(view, moment) {
      if (moment.seen > 0.002 && meshes.size === PARTS.length) scene(view, moment);
      if (moment.cloud > 0.002) veil(view, moment);
    },
  };
}
