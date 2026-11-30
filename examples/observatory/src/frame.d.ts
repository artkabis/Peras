// What the page imports from decision 0047's module, bench/frame/canvas-f3.peras:
// the declarations vite-plugin-peras would write beside it, kept here so that
// bench/ holds only the benchmark (the plugin runs with `dts: false`).
declare module "*/canvas-f3.peras" {
  export interface PerasKinds {
    u32: Uint32Array;
  }
  export declare class PerasArray<K extends keyof PerasKinds> {
    readonly kind: K;
    readonly length: number;
    view(): PerasKinds[K];
    release(): void;
  }
  export declare const __perasHeap: {
    live(): number;
    array<K extends keyof PerasKinds>(kind: K, init: number | readonly number[]): PerasArray<K>;
  };
  export declare function draw(
    pixels: PerasArray<"u32">,
    width: number,
    height: number,
    t: number,
  ): void;
  export declare function frame(width: number, height: number, t: number): number[];
}

// The second scene's module, bench/frame/plasma-rows.peras, built with threads.
declare module "*/plasma-rows.peras" {
  export interface PerasKinds {
    u32: Uint32Array;
    f64: Float64Array;
  }
  export declare class PerasArray<K extends keyof PerasKinds> {
    readonly kind: K;
    readonly length: number;
    view(): PerasKinds[K];
    release(): void;
  }
  export declare const __perasHeap: {
    live(): number;
    threads(): number;
    array<K extends keyof PerasKinds>(kind: K, init: number | readonly number[]): PerasArray<K>;
  };
  export declare function prepare(palette: PerasArray<"f64">): void;
  export declare function draw(
    pixels: PerasArray<"u32">,
    palette: PerasArray<"f64">,
    columns: PerasArray<"f64">,
    rows: PerasArray<"f64">,
    width: number,
    height: number,
    t: number,
  ): void;
}
