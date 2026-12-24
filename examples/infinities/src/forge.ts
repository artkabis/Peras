import { N, universe, type Fields } from "./cosmos.ts";
import * as matter from "./matter.peras";
import { race } from "./race.ts";
import { __perasHeap as heap } from "./matter.peras";

// The worker: every heavy computation, away from the frames. It follows the
// universe state by state, and between two states makes the cloud the reader
// is about to need: the nearest first, thin at first after a long jump.

export type Order =
  | { kind: "start"; seed: number }
  | { kind: "cloud"; id: string; count: number }
  | { kind: "race"; rounds: number };
export type News =
  | { kind: "state"; index: number; a: number; data: Uint16Array; ms: number }
  | { kind: "ready"; cluster: [number, number, number]; ms: number }
  | { kind: "cloud"; id: string; data: Uint16Array }
  | { kind: "round"; done: number }
  | { kind: "race"; peras: number; plain: number }
  | { kind: "failed"; why: string };

const makers: Record<string, typeof matter.galaxy> = {
  galaxie: matter.galaxy,
  vous: matter.egg,
  adn: matter.dna,
  atome: matter.atom,
  proton: matter.proton,
  higgs: matter.higgs,
};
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

addEventListener("message", (e: MessageEvent<Order>) => {
  const order = e.data;
  const fail = (error: unknown): void => {
    say({ kind: "failed", why: error instanceof Error ? error.message : String(error) });
  };
  try {
    if (order.kind === "start") follow(order.seed).catch(fail);
    else if (order.kind === "cloud") {
      const make = makers[order.id];
      if (make === undefined) return;
      const out = heap.array("u16", 4 * order.count);
      make(out, order.count);
      const data = out.view().slice();
      out.release();
      say({ kind: "cloud", id: order.id, data }, [data.buffer]);
    } else if (fields !== null)
      race(fields, order.rounds, (done) => {
        say({ kind: "round", done });
      })
        .then((ms) => {
          say({ kind: "race", ...ms });
        })
        .catch(fail);
  } catch (error) {
    fail(error);
  }
});
