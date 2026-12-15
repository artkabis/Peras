// The harmony of the spheres (decision 0075), F: the processor of the floor,
// spheres-floor.wat, called as C's processor calls the Peras module: the two
// mixes, in the module's memory, copied into the outputs.
import bytes from "./bytes.js";
import { decode } from "./shim.js";
import { Probe, reportMemory, type ProbeOptions } from "./probe.js";

interface Floor {
  memory: WebAssembly.Memory;
  birth(i: number): void;
  render(n: number): void;
}

class Spheres extends AudioWorkletProcessor {
  readonly floor: Floor;
  readonly mixL: Float64Array;
  readonly mixR: Float64Array;
  readonly probe: Probe;
  n = 0;

  constructor(options: AudioWorkletNodeOptions) {
    super();
    const module = new WebAssembly.Module(decode(bytes));
    this.floor = new WebAssembly.Instance(module, { Math: { cos: Math.cos, sin: Math.sin } })
      .exports as unknown as Floor;
    this.mixL = new Float64Array(this.floor.memory.buffer, 0, 128);
    this.mixR = new Float64Array(this.floor.memory.buffer, 1024, 128);
    this.probe = new Probe(options.processorOptions as ProbeOptions);
    reportMemory(() => this.floor.memory.buffer.byteLength);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const wanted = this.probe.wanted();
    while (this.n < wanted) this.floor.birth(this.n++);
    this.floor.render(this.n);
    const out = outputs[0];
    out?.[0]?.set(this.mixL);
    out?.[1]?.set(this.mixR);
    this.probe.done(this.n);
    return true;
  }
}

registerProcessor("spheres", Spheres);
