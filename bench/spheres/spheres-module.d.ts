// What the processor uses of the loader perasc writes for spheres.peras
// (its own spheres.d.ts, written at each build, declares the same).
export interface PerasArray {
  view(): Float64Array;
}
export declare const __perasHeap: { array(kind: "f64", init: number): PerasArray };
export declare function birth(osc: PerasArray, orbit: PerasArray, i: number): void;
export declare function render(
  mixL: PerasArray,
  mixR: PerasArray,
  voice: PerasArray,
  osc: PerasArray,
  orbit: PerasArray,
  n: number,
): void;
