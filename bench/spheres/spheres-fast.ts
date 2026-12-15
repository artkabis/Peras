// The harmony of the spheres (decision 0075), B: TypeScript written for
// speed. Every state in one Float64Array, sphere after sphere, partial after
// partial (c, s, cos θ, sin θ); the orbits in another, eight numbers a
// sphere (c, s, cos, sin, age); loops sphere outside, partial in the middle,
// sample inside, into buffers of 128 made once: no allocation in a quantum.
import { Probe, type ProbeOptions } from "./probe.js";

const SAMPLE_RATE = 48000;
const QUANTUM = 128;
const PARTIALS = 12;
const MAX = 4096;

class Spheres extends AudioWorkletProcessor {
  readonly osc = new Float64Array(MAX * PARTIALS * 4);
  readonly orbit = new Float64Array(MAX * 8);
  readonly voice = new Float64Array(QUANTUM);
  readonly mixL = new Float64Array(QUANTUM);
  readonly mixR = new Float64Array(QUANTUM);
  readonly probe: Probe;
  n = 0;

  constructor(options: AudioWorkletNodeOptions) {
    super();
    this.probe = new Probe(options.processorOptions as ProbeOptions);
  }

  birth(i: number): void {
    let ratio = 1;
    for (let k = 0; k < i % 12; k++) {
      ratio *= 1.5;
      if (ratio >= 2) ratio /= 2;
    }
    let octave = 1;
    for (let o = 0; o < Math.floor(i / 12) % 4; o++) octave *= 2;
    const f = 55 * ratio * octave;
    const osc = this.osc;
    for (let p = 1; p <= PARTIALS; p++) {
      const theta = (2 * Math.PI * p * f) / SAMPLE_RATE;
      const at = (i * PARTIALS + p - 1) * 4;
      osc[at] = 1;
      osc[at + 1] = 0;
      osc[at + 2] = Math.cos(theta);
      osc[at + 3] = Math.sin(theta);
    }
    const turn = (2 * Math.PI * 128) / (SAMPLE_RATE * (3 + (i % 7)));
    const o = i * 8;
    this.orbit[o] = 1;
    this.orbit[o + 1] = 0;
    this.orbit[o + 2] = Math.cos(turn);
    this.orbit[o + 3] = Math.sin(turn);
    this.orbit[o + 4] = 0;
  }

  render(n: number): void {
    const { osc, orbit, voice, mixL, mixR } = this;
    const g = 0.1 / Math.sqrt(n);
    mixL.fill(0);
    mixR.fill(0);
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      const co = orbit[o]!;
      const so = orbit[o + 1]!;
      const age = orbit[o + 4]!;
      const gme = g * (0.75 + 0.25 * so) * Math.min(1, age / 38);
      const gl = gme * (0.5 - 0.4 * co);
      const gr = gme * (0.5 + 0.4 * co);
      voice.fill(0);
      for (let p = 0; p < PARTIALS; p++) {
        const at = (i * PARTIALS + p) * 4;
        let c = osc[at]!;
        let s = osc[at + 1]!;
        const dc = osc[at + 2]!;
        const ds = osc[at + 3]!;
        const amp = 1 / (p + 1);
        for (let j = 0; j < QUANTUM; j++) {
          const c2 = c * dc - s * ds;
          s = s * dc + c * ds;
          c = c2;
          voice[j]! += amp * s;
        }
        const r = 1.5 - 0.5 * (c * c + s * s);
        osc[at] = c * r;
        osc[at + 1] = s * r;
      }
      for (let j = 0; j < QUANTUM; j++) {
        mixL[j]! += gl * voice[j]!;
        mixR[j]! += gr * voice[j]!;
      }
      const r = 1.5 - 0.5 * (co * co + so * so);
      const nc = co * r;
      const ns = so * r;
      const dco = orbit[o + 2]!;
      const dso = orbit[o + 3]!;
      orbit[o] = nc * dco - ns * dso;
      orbit[o + 1] = ns * dco + nc * dso;
      orbit[o + 4] = age + 1;
    }
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const wanted = this.probe.wanted();
    while (this.n < wanted) this.birth(this.n++);
    this.render(this.n);
    const out = outputs[0];
    out?.[0]?.set(this.mixL);
    out?.[1]?.set(this.mixR);
    this.probe.done(this.n);
    return true;
  }
}

registerProcessor("spheres", Spheres);
