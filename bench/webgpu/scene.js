// Decision 0084: the scene, the same for every option. `run(option, n,
// frames)` moves n particles by the module's `@frame` kernel and draws them by
// WebGPU, the two vertex buffers written each frame by the option:
//   g0  `xs.view()` each frame, given to `writeBuffer`;
//   g1  a view kept, made again only when it went stale;
//   g2  the module's memory given to `writeBuffer` with the array's offset,
//       no view made (what a `write` method of the loader would do).
// It gives each frame's work in the page, the heap and the module's pages
// every 600 frames, and whether the GPU's buffers equal the module's arrays.
import { step, seed, __perasHeap as heap } from "./particles.js";

const SHADER = `
struct Out { @builtin(position) p: vec4f, @location(0) c: vec4f };
@vertex fn vs(@location(0) x: f32, @location(1) y: f32) -> Out {
  var o: Out;
  o.p = vec4f(x, y, 0.0, 1.0);
  o.c = vec4f(0.5 + 0.5 * x, 0.5 + 0.5 * y, 0.8, 1.0);
  return o;
}
@fragment fn fs(i: Out) -> @location(0) vec4f { return i.c; }
`;

/** A writer of `array` into `buffer`, by `option`. */
function writer(option, queue, buffer, array) {
  if (option === "g0") return () => queue.writeBuffer(buffer, 0, array.view());
  if (option === "g1") {
    let view = array.view();
    return () => {
      if (view.buffer.byteLength === 0 || view.length !== array.length) view = array.view();
      queue.writeBuffer(buffer, 0, view);
    };
  }
  // g2: the memory itself, the array's bytes found once.
  const first = array.view();
  const memory = first.buffer;
  const at = first.byteOffset;
  const bytes = first.byteLength;
  return () => queue.writeBuffer(buffer, 0, memory, at, bytes);
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[s.length >> 1];
};

window.run = async (option, n, frames) => {
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter.requestDevice();
  // Kept referenced: the collections the harness forces would take them.
  window.gpu = { adapter, device };
  device.addEventListener("uncapturederror", (e) => console.error("webgpu:", e.error.message));
  void device.lost.then((info) => {
    if (info.reason !== "destroyed") console.error("webgpu lost:", info.reason, info.message);
  });
  // Drawn into a texture: in this headless Chromium, presenting to a canvas
  // breaks WebGPU's instance (decision 0084's record); the drawing is the same.
  const format = "rgba8unorm";
  const target = device.createTexture({
    size: [256, 256],
    format,
    usage: GPUTextureUsage.RENDER_ATTACHMENT,
  });
  const module = device.createShaderModule({ code: SHADER });
  const attribute = (location) => ({
    arrayStride: 4,
    attributes: [{ shaderLocation: location, offset: 0, format: "float32" }],
  });
  const pipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: { module, entryPoint: "vs", buffers: [attribute(0), attribute(1)] },
    fragment: { module, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "point-list" },
  });
  const usage = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
  const bx = device.createBuffer({ size: n * 4, usage });
  const by = device.createBuffer({ size: n * 4, usage });
  const px = heap.array("f32", n);
  const py = heap.array("f32", n);
  const vx = heap.array("f32", n);
  const vy = heap.array("f32", n);
  seed(px, py, vx, vy);
  const writeX = writer(option, device.queue, bx, px);
  const writeY = writer(option, device.queue, by, py);
  const times = new Float64Array(frames);
  // The bytes the page allocates, read each frame without a collection: the
  // sum of the heap's rises (the garbage a frame makes is collected later).
  let allocated = 0;
  let last = performance.memory?.usedJSHeapSize ?? 0;
  const heaps = [];
  const pages = [];
  const reading = () => {
    globalThis.gc?.();
    heaps.push(performance.memory?.usedJSHeapSize ?? 0);
    pages.push(px.view().buffer.byteLength / 65536);
  };
  reading();
  for (let f = 0; f < frames; f++) {
    await new Promise(requestAnimationFrame);
    const t0 = performance.now();
    step(px, py, vx, vy, 1 / 60);
    writeX();
    writeY();
    times[f] = performance.now() - t0;
    const now = performance.memory?.usedJSHeapSize ?? 0;
    if (now > last) allocated += now - last;
    last = now;
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: target.createView(),
          loadOp: "clear",
          storeOp: "store",
          clearValue: [0, 0, 0, 1],
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0, bx);
    pass.setVertexBuffer(1, by);
    pass.draw(n);
    pass.end();
    device.queue.submit([encoder.finish()]);
    if ((f + 1) % 600 === 0) {
      reading();
      last = performance.memory?.usedJSHeapSize ?? 0;
    }
  }
  // The GPU's buffers read back, against the module's arrays.
  const same = async (buffer, array) => {
    const back = device.createBuffer({
      size: n * 4,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(buffer, 0, back, 0, n * 4);
    device.queue.submit([encoder.finish()]);
    await back.mapAsync(GPUMapMode.READ);
    const gpu = new Uint32Array(back.getMappedRange());
    const own = new Uint32Array(array.view().buffer, array.view().byteOffset, n);
    for (let i = 0; i < n; i++) if (gpu[i] !== own[i]) return false;
    return true;
  };
  await device.queue.onSubmittedWorkDone();
  const ok = (await same(bx, px)) && (await same(by, py));
  const sorted = [...times].sort((a, b) => a - b);
  device.destroy();
  return {
    ok,
    median: median(times),
    p99: sorted[Math.floor(sorted.length * 0.99)],
    heaps,
    pages,
    frames: times.length,
    allocated,
    isolated: crossOriginIsolated,
  };
};
window.ready = true;
