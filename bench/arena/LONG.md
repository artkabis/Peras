# An hour of fireflies: fragmentation over a long run (finding M045)

_Protocol registered on 2026-11-30, before any measure (finding M003), as finding M045 asks before any decision on memory is reopened. Run by `node scripts/bench-long-run.mjs`; its figures will be added below, the protocol unchanged._

## What is asked

Decisions 0043 (arenas) and 0044 (pools) measured a few hundred frames. M045 asks what an hour of a scene, 216,000 frames at 60 a second, leaves of its memory and of its speed, under TLSF, today's allocator for production, and under an arena reset each frame, decision 0043's a1.

## The program and the versions

- **The fireflies**, decision 0043's W2 (`bench/arena/frame.peras`): 10,000 fireflies on a 64 × 64 grid, each frame the grid built again and each firefly's neighbours gathered, read and forgotten.
- **Departure, said now**: `run(n, frames)` starts from the same positions at each call, so 216 calls of 1,000 frames would repeat one sequence of allocations 216 times, the easiest case an allocator can meet. The script derives from each source a `run(n, frames, start)` whose fireflies start where `start` frames would have left them, the rest of the source unchanged; each call carries on from the last.
- **a0**: today's compiler, `bench/arena/frame.peras`, `--allocator tlsf`.
- **a0 again**: the same module built a second time, the control of the noise (finding M042).
- **a1**: the compiler at `d59e034`, `PERAS_PROTO_ARENA=a1`, `bench/arena/a1/frame.peras`, whose frame is an `arena { … }` block, `--allocator tlsf`. Its compiler is an older one; what it changes besides the arena is a limit said here.

## What is measured, registered now

The three versions in one process, each in its own module, 216 chunks of 1,000 frames, the order of the versions alternating chunk by chunk (finding M017). After each chunk of each version:

1. the time of the chunk;
2. the module's memory, `memory.buffer.byteLength`, which never shrinks, so the last value is the peak;
3. the blocks alive, `__perasHeap.live()`, after the call returned.

Every chunk of every version gives the same total as a0's for that chunk.

## The criteria, registered now

- **Fragmentation** under a version: its memory at the end above its memory after the tenth chunk, 10,000 frames of warming up, by more than one page of 64 KiB, or blocks alive after a call. The definition was tested on a first run of 3 chunks of 10 frames before this was registered (finding M003): a0 grew from 576 to 832 KiB over them, the heap reaching the size a frame needs, which a comparison with the first chunk would have called fragmentation.
- **Slowing down** under a version: the median of its last 10 chunks over the median of chunks 11 to 20, past the warming up, above the same ratio for a0 again by more than 0.05; a0 again's ratio says how much the machine drifts.
- **Verdict**: a0 with neither closes M045 for this scene, TLSF holding over an hour; a0 with either and a1 with neither is the measure a reopened arena decision starts from; both with either is a finding of the allocator, recorded and fixed.

## What this cannot show, said now

One scene, whose fireflies all move alike: the sizes it asks change from frame to frame but follow one pattern. A program whose sizes drift, such as a long text growing, is another measure. Node only: the browsers' engines are not run for an hour here.

## Record

### The run, 2026-11-30

At commit `5c944e4`, every check passed first; Intel Xeon at 2.30 GHz, 4 cores, Node 24.22.1; 216 chunks of 1,000 frames, 10,000 fireflies; every chunk of every version gave a0's total. Each chunk of each version is kept in [long.json](long.json).

| Version  | Memory after chunk 1 | Memory after chunk 10 | Memory at the end (peak) | Blocks alive, at most | Last 10 chunks / chunks 11 to 20 | Median chunk |
| -------- | -------------------- | --------------------- | ------------------------ | --------------------- | -------------------------------- | ------------ |
| a0       | 576 KiB              | 832 KiB               | 832 KiB                  | 0                     | 1.013                            | 3,352.4 ms   |
| a0 again | 576 KiB              | 832 KiB               | 832 KiB                  | 0                     | 1.052                            | 3,348.7 ms   |
| a1       | 640 KiB              | 768 KiB               | 768 KiB                  | 0                     | 1.018                            | 3,119.8 ms   |

### Verdict

- **No fragmentation under a0**: its memory at the end is its memory after the tenth chunk, 832 KiB, not a page more, and no block is alive after any call. a1 neither, at 768 KiB.
- **No slowing down under a0**: 1.013, below a0 again's 1.052, which says how much the machine drifted over the hour; a1 at 1.018.
- **M045 is closed for this scene**: TLSF holds over an hour of the fireflies, 216,000 frames, its memory and its speed where they were after the first ten seconds. Nothing here reopens decisions 0043 or 0044; a1 stays 0.93 of a0's time a frame, as decision 0043 measured, with the costs that made it out.
