# 0084: A bridge to WebGPU

_French translation: [../../fr/decisions/0084-a-bridge-to-webgpu.md](../../fr/decisions/0084-a-bridge-to-webgpu.md)._

_Status: protocol registered on 2026-12-22, before any prototype or measure, as the rule of the project asks; the compiler's and the loaders' budgets estimated the same day by a skeleton of g2, built and set aside (+128 bytes to `perasc`, +219 bytes to the loader of every module that uses the heap). It answers idea I059, its scope chosen by the owner on 2026-12-16, a bridge of buffers, and phase 6's last item, ordered by the owner on 2026-12-22 ("Clore 0083 et passer à WebGPU"). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras and the browser do today, read before writing this (findings M019, M064):

- **The scope the owner chose** (I059, 2026-12-16): data computed in the module's memory, sent to the GPU in one copy, without repacking nor a `view()` made again each frame (finding F351, idea I043); bindings for managed modules and shaders written in Peras set aside (I060).
- **WebGPU takes a buffer's bytes from any `ArrayBuffer`**: `queue.writeBuffer(buffer, offset, data, dataOffset, size)` copies `size` bytes of `data` into the GPU's buffer; `data` may be a typed array or the `ArrayBuffer` itself, with a byte offset. Its source needs no alignment but four bytes; 256 bytes is the alignment of a uniform buffer's dynamic offsets on the GPU's side, not of the source.
- **What a page does today**: it calls `xs.view()` on a `PerasArray` each frame, a new typed array each call (F351), and gives it to `writeBuffer`. A view kept between frames is right as long as the module's memory does not grow and the array is not grown; `@frame` ([decision 0081](0081-the-frame-rule.md)) proves the first for the functions a frame calls, and an array a module keeps ([decision 0082](0082-arrays-a-module-keeps.md)) is made once, before any frame.
- **WGSL has no `f64`**: a vertex or storage buffer of the GPU holds `f32`, `i32`, `u32`; the game's kernels compute in `f64`, so a page that sent them would convert each number, which is the repacking the scope leaves out. The scene is written in `f32`.
- **This container's Chromium has WebGPU**, on SwiftShader, the GPU emulated by the processor (`--enable-unsafe-webgpu`, a page served on `127.0.0.1`): a buffer written then read back gave its four numbers on 2026-12-22.
- **A user without this decision** writes `queue.writeBuffer(buffer, 0, xs.view())` each frame (finding M053's baseline).

## The options

- **g0, today**: `xs.view()` each frame, given to `writeBuffer`.
- **g1, a view kept**: the view made once, and made again only when it went stale: its `buffer` detached (the memory grew) or the array's `length` changed. No change to the compiler nor the loader; the pattern written in the guide, its check in two lines.
- **g2, the loader writes**: a method `xs.write(queue, buffer, at)` on `PerasArray`, which gives `writeBuffer` the module's memory itself with the array's byte offset and size, no typed array made at all. It is in the loader of every module that uses the heap, whether it calls it or not.

**Not built**: bindings to WebGPU in managed modules (set aside by the owner, I059); shaders written in Peras (I060); a buffer of the GPU mapped onto the module's memory, which WebGPU does not offer (a mapped range is the GPU's memory, not the page's).

## The estimate, before any prototype (findings M069, M078)

A skeleton of g2 was built on 2026-12-22 at `aa70769` and set aside: the method in the loader's `PerasArray`. **It adds 128 bytes** to `perasc`, and **219 bytes** to the loader of every module that uses the heap (the game's `game.js`, 18,441 → 18,660), whether the module calls it or not. **Budgets, registered now**: **g1, 0 bytes**; **g2, 1 KiB** to `perasc`, and its loaders' growth measured by `check-regression`, where the owner's rule lets only a program that chooses what the decision brings grow.

## The programs

- **S1, the scene**: 65,536 particles moved by a `@frame` kernel of an owned module, their positions and colours kept in module variables (decision 0082) as `Array<f32>`, drawn by WebGPU as points from two vertex buffers written each frame; the same kernel, the same shader and the same page for every option, only the writing of the two buffers differing. In Chromium (SwiftShader), 3,600 frames.
- **S2, larger**: the same with 262,144 particles, 1,200 frames.

## What is measured, registered now

- **Correctness**: after the last frame, the GPU's buffers read back (`mapAsync`) equal the module's arrays, byte for byte, under each option.
- **No cost**: every module of the benchmarks and examples built by `check-regression` against `aa70769`, for g2 its loaders' growth; the compiler's time and size.
- **Speed and processor**: each frame's work in the page (the kernel's call and the two writes), median and 99th percentile, g1 and g2 against g0, five rounds, the order alternated, g0 timed against itself (the A/A).
- **Memory and garbage**: the page's JavaScript heap at every 600 frames, read after a collection forced by the harness (`--js-flags=--expose-gc`); the module's memory in pages at the same readings.
- **Ease**: the page's lines for the writing, and the notions it needs, under each option.

## The criteria, registered now

- **K1, correctness**: the GPU's buffers equal the module's arrays under every option.
- **K2, no cost**: every module identical but, under g2, the loaders that grow, which the rule allows only for a program that calls `write`; the compiler within its option's budget.
- **K3, speed**: the frames' median at most 1.02 of g0's, widened by the A/A, for the option chosen.
- **K4, no garbage**: the heap's growth over S1 at most a tenth of g0's, and the module's memory the same at every reading after the first.
- **K5, ease**: the writing's lines and notions; an option that needs no notion g0 does not ranks first among equals.
- **Choice**: among the options that meet K1 to K4, the better on K5, then the smaller. What lands: the option chosen, a guide page that shows it on S1, and S1 as an example; F351 and I043 answered by it.

## What this cannot show, said now

- SwiftShader is the processor drawing for the GPU: the frames' times include its drawing, the same for every option, and a real GPU's are not measured; the writes, the garbage and the memory are the page's, the same on any GPU. Line G10 of decision 0054, another engine, is not reachable here: Firefox and Safari's WebGPU are not in this container.
- A frame of WebGPU in a page is also a frame of the browser; what the options change is the page's part, and that is what is timed.

## Record

### Departures, written before the measure (2026-12-22)

Decided while the bench was written, after its check mode (one round of 120 frames) had been seen, before any measured run; the criteria are not changed.

- **The arrays are the page's, not the module's.** The protocol keeps the particles in module variables (decision 0082). A page cannot read such an array: an exported function that returns it would move it out (E0209), and nothing else gives JavaScript its address (finding F372). The scene keeps them as `PerasArray`s made once by `__perasHeap.array` and lent to the `@frame` kernel at each frame, as the game does.
- **g2 is measured by its floor** (finding M041): the page itself gives `writeBuffer` the module's memory, with the array's offset and size found once, which is the least a `write` method could cost. The method is not in the compiler; its bytes are the skeleton's.
- **Drawn into a texture, not a canvas.** In this headless Chromium, one frame presented to a canvas breaks WebGPU's instance ("A valid external Instance reference no longer exists" at the next `onSubmittedWorkDone`), reduced to an empty render pass. The pass and its particles are the same; presenting is not measured.
- **One measure added: the bytes allocated a frame**, the sum of the heap's rises read at each frame without a collection. K4 reads the heap after a forced collection, which has already taken the views g0 leaves behind: it sees what is kept, not the garbage it was written for (finding M036's trap). K4 is judged as registered, and this measure is given beside it.
