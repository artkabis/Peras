# The Shield of Achilles

_French translation: [README.fr.md](README.fr.md)._

A demo of idea I050 ([ideas](../../docs/en/ideas.md)): the cosmos Hephaestus forged on Achilles' shield, held by the ring of the river Ocean, explored through a viewport. `shield.peras` draws it tile by tile, Anaximander's Earth and its wheels of fire at the centre, the vortex of the apeiron outward, richer toward the edge; `app.js` keeps a fixed budget of 96 tiles in the module's memory, fetches those the viewer is about to see and gives back those behind. `shield.ts` is the same scene in TypeScript, pixel for pixel, whose tiles the page keeps in a `Map` with no limit, for the comparison.

It is a demo, not a measure: the figures it shows come from the viewer's machine, under no protocol. The scene of phase 6's study of memory streamed by proximity would be measured under a protocol registered first (decision 0054).

Build: `perasc build examples/shield/shield.peras --allocator tlsf --out <folder>`, the TypeScript transpiled beside it as `shield-ts.js`, then `index.html` and `app.js` in the same folder. `index.html` holds the page's content only: the artifact that publishes it adds the document's skeleton.
