# 0083: Memory streamed by proximity

_French translation: [../../fr/decisions/0083-memory-streamed-by-proximity.md](../../fr/decisions/0083-memory-streamed-by-proximity.md)._

_Status: **closed on 2026-12-22, p0 stays**, by the owner's word ("Clore 0083 et passer à WebGPU"): s1 failed K3 on J2, and nothing new lands; the store and p0 not made a package, the scene not built. Protocol registered on 2026-12-22, before any prototype or measure, as the rule of the project asks. It answers idea I063, the study the owner proposed on 2026-11-23, redefined without `Pool<T>` by the owner on 2026-12-22 ("La redéfinir sans Pool"), and phase 6's order ("Enchaîne pour finaliser la phase 6 dans l'ordre", I062); the typed channel it needs landed first, [decision 0082](0082-arrays-a-module-keeps.md) ("Canal typé dans 0082", "Atterrir c2"). Under the owner's rule of 2026-11-17, the option chosen must be an improvement, never a regression; if none is, the decision says so and nothing lands._

## Context

What Peras and the game do today, read before writing this (findings M019, M064):

- **The study as the roadmap wrote it** ([roadmap](../reference/roadmap.md), phase 6): a managed module tells an owned one which fixed-size chunks the user is about to need (the viewport, the pointer's speed, the next step of a task), the owned module keeping a fixed budget of them; its policy, a score, measured against a plain LRU and against loading nothing ahead, on a realistic application, with probes, shown as the garden of Apeiron was (decision 0013). It was to be built on `Pool<T>`, which [decision 0044](0044-pools.md) measured and did not keep.
- **What it can be built on now**: TLSF, the allocator every build uses; the `@frame` rule ([decision 0081](0081-the-frame-rule.md)), which proves that a function makes nothing; an owned module keeping its arrays in module variables, which a managed module drives with numbers only ([decision 0082](0082-arrays-a-module-keeps.md)), its store of 200 squares of the city already measured there (P2, nearest first); the framebuffer as a package (`framebuffer-peras`).
- **A realistic application already streams by proximity**: the game's endless city (`examples/game/index.html`, `cityStep`). Each square of 120 m is a chunk of fixed size, at most 160 buildings of 9 floats, drawn by the kernel `city` of `game.peras` into a slot of a pool of 640, made once. Each frame frees the squares farther than the reach plus a square and a half, and builds the nearest missing squares of a disc around the player, nearest first, at most six a frame. The reach is 4 to 11 squares by the device and the quality chosen, a disc of 50 to 380 squares: **the budget of 640 never binds**, and nothing looks ahead of the player.
- **A user without the study** has the game's rule: a disc around the player, nearest first, its budget larger than the disc (finding M053's baseline).

## Redefined without `Pool<T>`

- **The store, owned**: decision 0082's (`bench/module-arrays/store-c2.peras`), a budget of `B` slots of one square each, kept in a module variable and made once; `draw(slot, ci, cj)`, marked `@frame`, fills a slot with a square's buildings by the game's `city` kernel. Nothing is allocated after the start, so the module's memory is the same at every frame (0082's K4).
- **The policy, managed** (`bench/proximity/policy-*.apeiron`, beside 0082's `flight.apeiron`, whose rule is p0's): told each frame the viewer's position, heading and speed, it chooses which squares to draw and which slots to give back, and calls the store's exported functions with numbers (a square's key, a slot), never with an address.
- **The channel between them** is these calls, typed by both modules (decision 0082); no raw address is written from JavaScript.

## The options

All on the same store, the same budget and the same journeys; at most six squares drawn a frame, as the game's.

- **n0, nothing ahead**: a square is drawn when it is in view (within the view distance and the view's angle), and the slot of the farthest square freed when the budget is full.
- **p0, the game's rule**: the disc of the reach around the viewer, nearest first; the farthest freed.
- **l1, LRU**: p0's disc wanted; when the budget is full, the slot of the square least recently in view is given back.
- **s1, a proximity score**: each square scored by its distance to the viewer's position predicted ahead, `p + v·τ` (`τ` the frames that the squares missing take to draw at six a frame), and by its angle to the heading; the best drawn first, the worst given back.

**Not built**: a policy learned from past journeys (a model to train and to ship, and journeys to learn from that a test cannot hold apart from the ones measured); the next step of a task and the pointer's speed in a document, which the roadmap names, have no application in the repository to be measured on, said in "What this cannot show".

## The estimate, before any prototype (findings M069, M078)

No option touches the compiler: each is a program of Peras, in an owned and a managed module, built by today's `perasc` (decision 0082's store and flight built and run on 2026-12-22, P2). **Budget: 0 bytes.** An option that needs the compiler changed stops, and a skeleton gives its budget first.

## The programs

- **The city**: the game's `city` kernel and its layout, the same squares for every option; a square's key its column and its row, on one side of the river, as 0082's store draws it.
- **The budget**: `B = 200` slots, the reach 11 squares (a disc of 380): the budget binds, as a device's memory does when a scene is larger than it.
- **J1, a flight**: 7,200 frames (two minutes at sixty a second), scripted and the same for every option: straight runs at walking speed and at the jet pack's top speed, turns of 90° and 180°, a stop, a dive along a street.
- **J2, wandering**: 7,200 frames of a random walk, its heading and speed changed at random intervals, three seeds, the same for every option.

## What is measured, registered now

Each frame, after the policy and the store have done their work:

- **Hits and misses**: the squares in view, within 6 squares ahead and 45° each side of the heading, drawn or not; the miss rate, the squares in view not drawn over those in view, summed over the journey.
- **The wait**: for each square that comes into view, the frames until it is drawn, median and 95th percentile.
- **Drawn for nothing**: the squares drawn and given back without having been in view.
- **The processor**: the time of each frame's policy and drawing, median and 99th percentile, the policy and the store apart; a frame missed is one whose work passes 8 ms, half a frame at sixty a second.
- **The memory**: the module's pages at every 600 frames; the managed module's heap at the start and at the end.
- **Noise**: the counts are the same at every run of a journey (they are checked so, run twice); the times by five rounds, the options' order alternated, p0 timed against itself (the A/A), its smallest detectable effect from the rounds.
- **Ease**: the policy's lines, the notions it needs, and the errors met writing it, for each option.

The scene: a page, the city seen from above, one pane by option and the same journey in each, every square coloured by its state (drawn, in view, missing, drawn for nothing), the figures beneath it, as the garden shows its probes.

## The criteria, registered now

- **K1, correctness**: every option keeps at most `B` squares, never draws a square twice while it is kept, and a square drawn holds the bytes the kernel gives it drawn alone.
- **K2, a flat memory**: the module's pages the same at every reading after the first, for every option.
- **K3, the score earns its place**: s1's miss rate at most 0.8 of p0's and of l1's, on J1 and on J2's mean, with no more than 1.25 times their squares drawn for nothing; its frames' median at most 1.10 of p0's, widened by the A/A.
- **K4, no frame missed for it**: no option misses more frames than p0, beyond the A/A's.
- **K5, ease**: the policy's lines and notions; a policy that needs no notion p0 does not ranks first among equals.
- **Choice**: s1 if it meets K1 to K4; otherwise the option with the fewest misses among those that meet K1, K2 and K4, p0 if none does better. What lands: the store and the policy chosen as a package of the workspace, with the scene; the game's city moved onto it is a step after this decision, said then.

## What this cannot show, said now

- One application, the city of one game, on one machine; the counts do not depend on the machine, the times do, and they are run again in Chromium for line G10 of decision 0054.
- The next step of a task and a pointer's speed in a document, which the roadmap names as sources, are not measured: no application of the repository has them.
- A budget of 200 against a disc of 380 is one ratio; a second, `B = 300`, is run for the counts only, to say whether the order of the options holds.

## Record

### The prototypes (2026-12-22)

- **Built** at `c1cee40` (`bench/proximity`): decision 0082's store with one more slot, to check a square against the kernel alone; a shared managed module, `world.apeiron`, with J1, J2, the view and the probes; and the four policies, each a managed module that differs from the others by its `choose`. No change to the compiler (0 bytes).
- **A fault of the first s1, found before any measure**: its candidates were taken around the predicted position, sixteen squares ahead at the jet pack's speed, out of view, and it missed 54 % of the squares in view on a first try of J1. The protocol says "each square"; the candidates are now p0's, the disc around the viewer, each scored by its distance to the predicted position.

### The measures (2026-12-22)

`scripts/bench-proximity.mjs`, `bench/proximity/results.json`; Node 24.22, an Intel Xeon at 2.30 GHz, 4 cores; `perasc build --allocator tlsf`, the production build, at `c1cee40`.

- **Counts, `B = 200`** (each run twice, the same both times; every square kept is the kernel's alone): the squares in view missed, and the squares drawn for nothing.

| Journey    | n0         | p0                  | l1              | s1                  |
| ---------- | ---------- | ------------------- | --------------- | ------------------- |
| J1         | 0.04165, 0 | 0.00098, 12,910     | 0.01469, 33,146 | **0.00043**, 14,184 |
| J2, seed 1 | 0.03008, 0 | 0.00105, 0          | 0.00105, 0      | **0.00048**, 0      |
| J2, seed 2 | 0.03805, 0 | **0.00150**, 9,826  | 0.00584, 26,065 | 0.00586, 10,770     |
| J2, seed 3 | 0.03659, 0 | **0.00099**, 11,611 | 0.01651, 33,796 | 0.00444, 12,731     |
| J2's mean  | 0.03491, 0 | **0.00118**, 7,146  | 0.00780, 19,954 | 0.00360, 7,834      |

- **The wait** for a square that comes into view: 0 frames at the median for every option; at the 95th percentile, p0 and s1 0, l1 0 to 3, n0 2 to 4.
- **`B = 300`**, the counts only: the same order on J1 (s1 0.00043, p0 0.00098, l1 0.00101, n0 0.04165) and on J2.
- **Times**, J1, five rounds: a frame's median, n0 0.0128 ms, p0 0.1201, l1 0.0189, s1 0.0835; against p0, n0 0.107, l1 0.158, s1 **0.695** (0.555 to 0.791); the A/A of p0 against itself 0.951 (0.742 to 1.004). The 99th percentile at most 0.332 ms (p0). The policy alone, nothing drawn: n0 0.0115, p0 0.1071, l1 0.0086, s1 0.0754 ms. **No frame missed** by any option (none over 8 ms).
- **Memory**: the store's 65 pages at every reading, for every option; the JavaScript heap over a flight, 199 to 232 KB more.
- **Ease**: the policies, without blank lines and comments, n0 77 lines, p0 79, l1 77, s1 121, on the shared `world.apeiron` of 174; s1's notions, a predicted position and a score, are the ones the others do not need.

### Verdict (2026-12-22)

- **K1, correctness**: met by every option.
- **K2, a flat memory**: met by every option.
- **K3, the score earns its place**: on J1, s1 misses 0.44 of p0's and 0.03 of l1's, with 1.10 times p0's squares drawn for nothing, and its frames at 0.695 of p0's: met there. **On J2's mean it misses 3.05 times p0's** (0.00360 against 0.00118): **not met**. Its prediction looks ahead along a heading the random walk changes, and draws there what the walk does not reach.
- **K4, no frame missed**: met by every option.
- **K5, ease**: n0, p0 and l1 alike, s1 the longest.
- **Choice, by the rule registered**: s1 does not meet K3; among the others, p0 misses least on every journey, and s1 does better than p0 only on J1 and J2's first seed; on the mean of the four journeys p0 misses 0.00113, s1 0.00280: **p0 stays**, the game's rule. Neither a score nor LRU earns its place on this city; LRU misses up to seventeen times p0's on J2. Nothing new lands as a policy; whether the store and p0 land as a package, with the scene, is the owner's word, the scene not yet built.
