import { COUNT, N, release, universe, type Content, type Fields } from "./cosmos.ts";
import * as bend from "./bend.peras";
import * as matter from "./matter.peras";
import { bodies } from "./people.ts";
import { race } from "./race.ts";
import * as star from "./tear.peras";
import { __perasHeap as heap } from "./matter.peras";

// The worker: every heavy computation, away from the frames. It follows the
// universe state by state, and between two states makes the shape the reader
// is about to need, the nearest first.

export type Order =
  | { kind: "start"; seed: number }
  | { kind: "form"; id: string; count: number }
  | {
      kind: "portrait";
      id: string;
      count: number;
      picture: Uint8Array;
      wide: number;
      high: number;
    }
  | { kind: "bend" }
  | { kind: "tear" }
  | { kind: "race"; rounds: number }
  /** Another universe, from the same first ripples: the `run`th asked. */
  | ({ kind: "what"; run: number } & Content);
export type News =
  | { kind: "state"; index: number; a: number; data: Uint16Array; ms: number; run?: number }
  | { kind: "ready"; cluster: [number, number, number]; gathered: number; ms: number }
  /** The `run`th universe asked, followed to today. */
  | { kind: "made"; run: number; gathered: number; ms: number }
  | { kind: "form"; id: string; small: boolean; data: Uint16Array }
  /** The ways of light around a black hole, `wide` columns of them. */
  | { kind: "bend"; data: Float32Array; wide: number }
  | ({ kind: "tear" } & Passage)
  | { kind: "round"; done: number }
  | { kind: "race"; peras: number; plain: number }
  | { kind: "failed"; why: string };

/** A star torn by the black hole, told moment by moment. */
export interface Passage {
  /** Where each slice of it is, half precision, as tear.peras tells it. */
  data: Uint16Array;
  wide: number;
  high: number;
  /** Seconds it lasts. */
  span: number;
  /** How much the disc shines of it, at each moment. */
  feast: Float32Array;
  /** Where its middle is, then what comes back first, three numbers each. */
  ways: Float32Array;
}
type Maker = typeof matter.galaxy;
/** What draws a shape from a picture's bytes, sent with the order. */
type Drawing = (
  out: ReturnType<typeof heap.array<"u16">>,
  count: number,
  picture: ReturnType<typeof heap.array<"u8">>,
  wide: number,
  high: number,
) => void;
/** Those that a picture draws: a photograph, or the people's mesh. */
const drawn: Record<string, Drawing> = {
  galaxie: matter.portrait,
  lumiere: matter.firstLight,
  quasar: matter.jets,
  // The person, drawn on the mesh of the first of the people, its hard hat
  // left at the detector: the hat's corners are painted, high up, from one
  // corner of the people's picture.
  humain: (out, count, packed) => {
    const { corners, faces, starts } = bodies(packed.view());
    const own = corners.subarray(9 * (starts[0] ?? 0), 9 * (starts[2] ?? 0));
    const hat = (i: number): boolean => {
      const v = own[9 * i + 7] ?? 0;
      return v > 0.89 && v < 0.95 && (own[9 * i + 1] ?? 0) > 1.45;
    };
    const kept: number[] = [];
    for (let f = starts[1] ?? 0; f < (starts[3] ?? 0); f++) {
      const three = [faces[3 * f] ?? 0, faces[3 * f + 1] ?? 0, faces[3 * f + 2] ?? 0];
      if (!three.every(hat)) kept.push(...three);
    }
    const [at, of] = [heap.array("f32", own.length), heap.array("i32", kept.length)];
    at.view().set(own);
    of.view().set(kept);
    matter.person(out, count, at, of);
    at.release();
    of.release();
  },
};
const makers: Record<string, Maker> = {
  lumiere: (out, count) => {
    matter.firstLight(out, count, [], 0, 0);
  },
  quasar: (out, count) => {
    matter.jets(out, count, [], 0, 0);
  },
  trounoir: matter.vortex,
  trame: matter.weave,
  galaxie: matter.galaxy,
  soleil: matter.system,
  terre: matter.shield,
  cern: matter.country,
  tunnel: matter.beams,
  detecteur: matter.tracks,
  main: matter.hand,
  peau: matter.fingertip,
  vous: matter.egg,
  adn: matter.dna,
  atome: matter.atom,
  proton: matter.proton,
  collision: matter.collision,
  higgs: matter.higgs,
};
/** What the cone shows of a thing too thin to be told from so far. */
const inSmall: Record<string, Maker> = { detecteur: matter.detector };
const say = (news: News, given: Transferable[] = []): void => {
  postMessage(news, { transfer: given });
};
/** Lets the messages that wait come in. */
const breathe = (): Promise<void> =>
  new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(0);
  });

let fields: Fields | null = null;
let spent = 0;

async function follow(seed: number): Promise<void> {
  const work = universe(seed);
  // The mesh itself, the ripples not grown yet: in place of a density, which
  // is the mean's everywhere, what each point's ripple is.
  const mesh = new Uint16Array(4 * N * N * N);
  for (let index = 1; ; index++) {
    const from = performance.now();
    const next = work.next();
    spent += performance.now() - from;
    if (next.done === true) {
      for (let i = 0; i < N * N * N; i++) {
        mesh[4 * i] = ((i % N) * 65536) / N;
        mesh[4 * i + 1] = ((Math.floor(i / N) % N) * 65536) / N;
        mesh[4 * i + 2] = (Math.floor(i / N / N) * 65536) / N;
        mesh[4 * i + 3] = (next.value.ripples[i] ?? 0) * 257;
      }
      say({ kind: "state", index: 0, a: 0, data: mesh, ms: spent }, [mesh.buffer]);
      fields = next.value.fields;
      say({ kind: "ready", cluster: next.value.cluster, gathered: next.value.gathered, ms: spent });
      return;
    }
    const { a, data } = next.value;
    say({ kind: "state", index, a, data, ms: spent }, [data.buffer]);
    await breathe();
  }
}

/** The universe asked last: the ones before it are left where they are. */
let latest = 0;
let drawnBy = 0;
/** The universe of another content, its states sent as they come. */
async function wonder(content: Content, run: number): Promise<void> {
  latest = run;
  const work = universe(drawnBy, 1, content);
  let took = 0;
  for (let index = 1; run === latest; index++) {
    const from = performance.now();
    const next = work.next();
    took += performance.now() - from;
    if (next.done === true) {
      release(next.value.fields);
      say({ kind: "made", run, gathered: next.value.gathered, ms: took });
      return;
    }
    const { a, data } = next.value;
    say({ kind: "state", index, a, data, ms: took, run }, [data.buffer]);
    await breathe();
  }
  work.return(undefined as never);
}

/** The points in the order that makes each the neighbour, in one shape, of
 * what it neighbours in another; then sent. */
function deal(id: string, out: ReturnType<typeof heap.array<"u16">>, count: number): void {
  matter.arrange(out, count);
  const data = out.view().slice();
  out.release();
  say({ kind: "form", id, small: false, data }, [data.buffer]);
}
/** A shape of `count` points: whole, or small, for the cone. */
function form(id: string, count: number): void {
  const small = count < COUNT;
  const make = (small ? inSmall[id] : undefined) ?? makers[id];
  if (make === undefined) return;
  const out = heap.array("u16", 4 * count);
  make(out, count);
  if (!small) {
    deal(id, out, count);
    return;
  }
  const data = out.view().slice();
  out.release();
  say({ kind: "form", id, small, data }, [data.buffer]);
}

/** Half precision, all that a phone filters. */
function halved(from: Float32Array): Uint16Array {
  const bits = new Uint32Array(from.buffer, from.byteOffset, from.length);
  const out = new Uint16Array(from.length);
  for (let i = 0; i < from.length; i++) {
    const v = (bits[i] ?? 0) + 4096;
    const [sign, power] = [(v >>> 16) & 0x8000, (v >>> 23) & 255];
    out[i] = power < 113 ? sign : sign | (Math.min(power - 112, 30) << 10) | ((v >>> 13) & 1023);
  }
  return out;
}
function passage(): Passage {
  const [wide, high] = [128, 768];
  const own = star.__perasHeap;
  const [table, feast] = [own.array("f32", 12 * wide * high), own.array("f32", high)];
  star.tear(table, feast, wide, high);
  const all = table.view().slice();
  const ways = new Float32Array(6 * high);
  for (let j = 0; j < high; j++)
    for (const [k, slice] of [wide / 2, Math.round(0.86 * wide)].entries())
      for (let x = 0; x < 3; x++) ways[6 * j + 3 * k + x] = all[4 * (j * wide + slice) + x] ?? 0;
  const told = {
    data: halved(all),
    wide,
    high,
    span: star.span(),
    feast: feast.view().slice(),
    ways,
  };
  table.release();
  feast.release();
  return told;
}

addEventListener("message", (e: MessageEvent<Order>) => {
  const order = e.data;
  const fail = (error: unknown): void => {
    say({ kind: "failed", why: error instanceof Error ? error.message : String(error) });
  };
  try {
    switch (order.kind) {
      case "start":
        drawnBy = order.seed;
        follow(order.seed).catch(fail);
        break;
      case "what":
        wonder({ matter: order.matter, lambda: order.lambda }, order.run).catch(fail);
        break;
      case "form":
        form(order.id, order.count);
        break;
      case "portrait": {
        const { id, count, picture, wide, high } = order;
        const [out, pixels] = [heap.array("u16", 4 * count), heap.array("u8", picture.length)];
        pixels.view().set(picture);
        drawn[id]?.(out, count, pixels, wide, high);
        pixels.release();
        // A large screen asks four times the points of a small one.
        if (count < COUNT) {
          const data = out.view().slice();
          out.release();
          say({ kind: "form", id, small: true, data }, [data.buffer]);
        } else deal(id, out, count);
        break;
      }
      case "bend": {
        const [wide, high] = [512, 128];
        const table = bend.__perasHeap.array("f32", 2 * wide * (high + 1));
        bend.bend(table, wide, high);
        const data = table.view().slice();
        table.release();
        say({ kind: "bend", data, wide }, [data.buffer]);
        break;
      }
      case "tear": {
        const told = passage();
        say({ kind: "tear", ...told }, [told.data.buffer, told.feast.buffer, told.ways.buffer]);
        break;
      }
      default:
        if (fields !== null)
          race(fields, order.rounds, (done) => {
            say({ kind: "round", done });
          })
            .then((ms) => {
              say({ kind: "race", ...ms });
            })
            .catch(fail);
    }
  } catch (error) {
    fail(error);
  }
});
