// The probe of decision 0075, the same glue in every version: how many
// spheres a quantum holds, and the count of voices and quanta written where
// the page reads them, two Atomics.store a quantum.

/** What the page gives every processor, as `processorOptions`. */
export interface ProbeOptions {
  /** Quanta between two births. */
  every: number;
  /** Spheres at most: the ramp's bound, or the steady load. */
  target: number;
  /** Two Int32 for the page: voices, then quanta; null offline. */
  shared: SharedArrayBuffer | null;
}

export class Probe {
  readonly #every: number;
  readonly #target: number;
  readonly #counts: Int32Array | null;
  #quantum = 0;

  constructor(options: ProbeOptions) {
    this.#every = options.every;
    this.#target = options.target;
    this.#counts = options.shared === null ? null : new Int32Array(options.shared);
  }

  /** The spheres this quantum holds: one more every `every` quanta, from one. */
  wanted(): number {
    return Math.min(this.#target, 1 + Math.floor(this.#quantum / this.#every));
  }

  /** Called once a quantum is written, with the voices it held. */
  done(voices: number): void {
    this.#quantum += 1;
    if (this.#counts !== null) {
      Atomics.store(this.#counts, 0, voices);
      Atomics.store(this.#counts, 1, this.#quantum);
    }
  }
}

/** The bytes of a module's memory, for the page to read on the worklet's session. */
export function reportMemory(bytes: () => number): void {
  (globalThis as { spheresMemory?: () => number }).spheresMemory = bytes;
}
