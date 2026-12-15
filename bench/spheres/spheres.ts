// The harmony of the spheres (decision 0075), A: TypeScript as usually
// written, a synthesiser as the tutorials of the Web Audio API write one.
// Each sphere is an object holding its partials, each partial an object
// with a `next()`; `process()` goes sample by sample. The operations and
// their order are the specification's, so that it gives the same bits as
// every other version; the style is a first program's, not slowed on purpose.
import { Probe, type ProbeOptions } from "./probe.js";

const SAMPLE_RATE = 48000;
const PARTIALS = 12;

/** One harmonic of a sphere: a sine turned by a rotation each sample. */
class Partial {
  c = 1;
  s = 0;
  readonly cos: number;
  readonly sin: number;
  readonly amp: number;

  constructor(frequency: number, p: number) {
    const theta = (2 * Math.PI * p * frequency) / SAMPLE_RATE;
    this.cos = Math.cos(theta);
    this.sin = Math.sin(theta);
    this.amp = 1 / p;
  }

  next(): number {
    const c = this.c * this.cos - this.s * this.sin;
    this.s = this.s * this.cos + this.c * this.sin;
    this.c = c;
    return this.amp * this.s;
  }

  /** Back onto the circle, by exact operations. */
  settle(): void {
    const r = 1.5 - 0.5 * (this.c * this.c + this.s * this.s);
    this.c *= r;
    this.s *= r;
  }
}

/** A sphere: its partials, its orbit, its age in quanta. */
class Sphere {
  readonly partials: Partial[] = [];
  orbit = { c: 1, s: 0, cos: 0, sin: 0 };
  age = 0;
  left = 0;
  right = 0;

  constructor(index: number) {
    // A rung of the chain of fifths, brought into the octave.
    let ratio = 1;
    for (let k = 0; k < index % 12; k++) {
      ratio *= 1.5;
      if (ratio >= 2) ratio /= 2;
    }
    const octave = 2 ** (Math.floor(index / 12) % 4);
    const frequency = 55 * ratio * octave;
    for (let p = 1; p <= PARTIALS; p++) this.partials.push(new Partial(frequency, p));
    const period = 3 + (index % 7);
    const turn = (2 * Math.PI * 128) / (SAMPLE_RATE * period);
    this.orbit.cos = Math.cos(turn);
    this.orbit.sin = Math.sin(turn);
  }

  /** The gains of this quantum, from the master gain. */
  prepare(gain: number): void {
    const envelope = Math.min(1, this.age / 38);
    const tremolo = 0.75 + 0.25 * this.orbit.s;
    const g = gain * tremolo * envelope;
    this.left = g * (0.5 - 0.4 * this.orbit.c);
    this.right = g * (0.5 + 0.4 * this.orbit.c);
  }

  next(): number {
    let value = 0;
    for (const partial of this.partials) value += partial.next();
    return value;
  }

  /** The quantum's end: settle every oscillator, turn the orbit, age. */
  finish(): void {
    for (const partial of this.partials) partial.settle();
    const { orbit } = this;
    const r = 1.5 - 0.5 * (orbit.c * orbit.c + orbit.s * orbit.s);
    const c = orbit.c * r;
    const s = orbit.s * r;
    orbit.c = c * orbit.cos - s * orbit.sin;
    orbit.s = s * orbit.cos + c * orbit.sin;
    this.age += 1;
  }
}

class Spheres extends AudioWorkletProcessor {
  readonly spheres: Sphere[] = [];
  readonly probe: Probe;

  constructor(options: AudioWorkletNodeOptions) {
    super();
    this.probe = new Probe(options.processorOptions as ProbeOptions);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    while (this.spheres.length < this.probe.wanted()) {
      this.spheres.push(new Sphere(this.spheres.length));
    }
    const [left, right] = outputs[0] ?? [];
    if (left === undefined || right === undefined) return true;
    const gain = 0.1 / Math.sqrt(this.spheres.length);
    this.spheres.forEach((sphere) => sphere.prepare(gain));
    for (let i = 0; i < left.length; i++) {
      let l = 0;
      let r = 0;
      for (const sphere of this.spheres) {
        const value = sphere.next();
        l += sphere.left * value;
        r += sphere.right * value;
      }
      left[i] = l;
      right[i] = r;
    }
    this.spheres.forEach((sphere) => sphere.finish());
    this.probe.done(this.spheres.length);
    return true;
  }
}

registerProcessor("spheres", Spheres);
