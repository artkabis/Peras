import { COUNT, N, universe, type Fields } from "./cosmos.ts";
import * as bend from "./bend.peras";
import * as machine from "./machine.peras";
import * as matter from "./matter.peras";
import { race } from "./race.ts";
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
  | { kind: "faces"; name: "tunnel" | "detector" }
  | { kind: "bend" }
  | { kind: "race"; rounds: number };
export type News =
  | { kind: "state"; index: number; a: number; data: Uint16Array; ms: number }
  | { kind: "ready"; cluster: [number, number, number]; ms: number }
  | { kind: "form"; id: string; small: boolean; data: Uint16Array }
  | { kind: "faces"; name: string; data: Float32Array }
  /** The ways of light around a black hole, `wide` columns of them. */
  | { kind: "bend"; data: Float32Array; wide: number }
  | { kind: "round"; done: number }
  | { kind: "race"; peras: number; plain: number }
  | { kind: "failed"; why: string };

type Maker = typeof matter.galaxy;
/** Those that a photograph draws; without it, by laws alone. */
const drawn: Record<string, typeof matter.portrait> = {
  galaxie: matter.portrait,
  lumiere: matter.firstLight,
  quasar: matter.jets,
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
      say({ kind: "ready", cluster: next.value.cluster, ms: spent });
      return;
    }
    const { a, data } = next.value;
    say({ kind: "state", index, a, data, ms: spent }, [data.buffer]);
    await breathe();
  }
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

addEventListener("message", (e: MessageEvent<Order>) => {
  const order = e.data;
  const fail = (error: unknown): void => {
    say({ kind: "failed", why: error instanceof Error ? error.message : String(error) });
  };
  try {
    switch (order.kind) {
      case "start":
        follow(order.seed).catch(fail);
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
        deal(id, out, count);
        break;
      }
      case "faces": {
        const data = Float32Array.from(machine[order.name]());
        say({ kind: "faces", name: order.name, data }, [data.buffer]);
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
