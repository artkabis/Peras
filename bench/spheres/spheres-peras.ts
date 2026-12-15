// The harmony of the spheres (decision 0075), C: the processor of the Peras
// module, spheres.peras. Its arrays are made once in the module's memory and
// lent at each call; the two mixes are copied into the outputs.
import "./shim.js";
import { birth, render, __perasHeap } from "./spheres-module.js";
import { Probe, reportMemory, type ProbeOptions } from "./probe.js";

const MAX = 4096;

class Spheres extends AudioWorkletProcessor {
  readonly osc = __perasHeap.array("f64", MAX * 12 * 4);
  readonly orbit = __perasHeap.array("f64", MAX * 8);
  readonly voice = __perasHeap.array("f64", 128);
  readonly mixL = __perasHeap.array("f64", 128);
  readonly mixR = __perasHeap.array("f64", 128);
  readonly probe: Probe;
  n = 0;

  constructor(options: AudioWorkletNodeOptions) {
    super();
    this.probe = new Probe(options.processorOptions as ProbeOptions);
    reportMemory(() => this.mixL.view().buffer.byteLength);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const wanted = this.probe.wanted();
    while (this.n < wanted) birth(this.osc, this.orbit, this.n++);
    render(this.mixL, this.mixR, this.voice, this.osc, this.orbit, this.n);
    const out = outputs[0];
    out?.[0]?.set(this.mixL.view());
    out?.[1]?.set(this.mixR.view());
    this.probe.done(this.n);
    return true;
  }
}

registerProcessor("spheres", Spheres);
