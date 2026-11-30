// A Web Worker of the second scene: it draws the rows it is given of
// bench/frame/plasma-rows.ts over the page's SharedArrayBuffers, and answers
// when done. What a developer writes to split a frame between workers.
import { render } from "../../../bench/frame/plasma-rows.ts";

export interface Job {
  pixels: SharedArrayBuffer;
  palette: SharedArrayBuffer;
  columns: SharedArrayBuffer;
  rows: SharedArrayBuffer;
  width: number;
  t: number;
  top: number;
  bottom: number;
}

let views: [Uint8ClampedArray, Uint8ClampedArray, Float64Array, Float64Array] | undefined;
onmessage = (event: MessageEvent<Job>) => {
  const j = event.data;
  views ??= [
    new Uint8ClampedArray(j.pixels),
    new Uint8ClampedArray(j.palette),
    new Float64Array(j.columns),
    new Float64Array(j.rows),
  ];
  render(...views, j.width, j.t, j.top, j.bottom);
  postMessage(0);
};
