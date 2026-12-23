# Sending data to WebGPU

_French translation: [../../fr/guide/webgpu.md](../../fr/guide/webgpu.md)._

WebGPU reads neither JavaScript's memory nor WebAssembly's: what the GPU draws is copied to it, at least once. A numeric array of an owned module already lies in memory as the GPU wants it, `f32` after `f32`, so one line sends it, with one copy and no conversion. Peras adds nothing to do it, because everything it tried added weight and no speed ([decision 0084](../decisions/0084-a-bridge-to-webgpu.md)).

## One line a frame

The kernel moves the particles, in arrays the page made once ([frames that do not allocate](frame.md)):

```peras build
@frame
export fn step(x: inout Array<f32>, vx: Array<f32>, dt: f32): void {
  for (let i = 0; i < x.length && i < vx.length; i++) {
    x[i] = x[i] + vx[i] * dt;
  }
}
```

The page lends its arrays to the kernel, then gives the GPU a view of the one that changed:

```js
import { step, __perasHeap } from "./particles.peras";

const x = __perasHeap.array("f32", 65536);
const vx = __perasHeap.array("f32", 65536);

const adapter = await navigator.gpu.requestAdapter();
const device = await adapter.requestDevice();
const buffer = device.createBuffer({
  size: x.length * 4, // four bytes for an f32
  usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
});

function frame() {
  step(x, vx, 1 / 60);
  device.queue.writeBuffer(buffer, 0, x.view());
  // …encode the pass that draws `buffer`, then submit it…
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

`writeBuffer` takes its copy before it returns: the kernel may write the array again at once.

## What the GPU expects

- **The type**: `f32`, `i32` and `u32` are those of WGSL, the GPU's language. It has no `f64`: keep in `f32` what is drawn.
- **The size**: `writeBuffer` writes a multiple of four bytes. An array of `u8` whose length is not one is made a little longer.
- **The layout**: an array of structures is kept in columns, one for each field. Give each field its own array and its own vertex buffer, as above, rather than interleaving them.

## Keeping the view

`x.view()` makes a small object at each call. A page that wants less garbage keeps it, and makes it again when it has gone stale: the module's memory grew, which detaches its buffer, or the array changed length.

```js
let view = x.view();

function send() {
  if (view.buffer.byteLength === 0 || view.length !== x.length) view = x.view();
  device.queue.writeBuffer(buffer, 0, view);
}
```

An array changed for another of the same length needs a new view too, which this test does not see: take `x.view()` again where the page makes that change.

## What it gives, measured

Decision 0084 drew 65,536 particles from two buffers written at each frame. A view made each time took 0.410 ms a frame in the page and left 615 bytes of garbage; the view kept, 496 bytes, about 120 fewer. Its time, 0.961 of the first (0.907 to 0.988), is too close to what the same code measured twice differs by (0.964 to 1.021): keep the view for the garbage, not for speed. Measured in Chromium with a GPU emulated by the processor; no other browser and no real graphics card were measured.
