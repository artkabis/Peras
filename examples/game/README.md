# Manhattan au jet pack

**[Play it in your browser](https://artkabis.github.io/Peras/game/)**: Midtown Manhattan at night, at its real scale: 8,851 buildings where they stand, from the East River to the Hudson and from 22nd to 68th Street, Times Square and its screens, yellow cabs, a park, two rivers, passers-by, rain, snow, mist, fireworks and a soundtrack. Walk, run, tag PERAS on the walls, then light the jet pack and fly to the crowns of the towers. Nine places have a show that plays when the player comes near, one key away (`1` to `9`, `0` for the cemetery, or `G` and the button "Lieux"): the ball of Times Square, the doors of the Rockefeller Center that burst with bills, our giant Crab on the Empire State Building, the lions of the Public Library, the lightning of the Chrysler Building, Grand Central that stops the world but the player, the gust of the Flatiron, the balloons of 34th Street and the flags of the United Nations. One can enter each of the nine buildings (`E` at a door, or "Entrer" in the list): nine rooms and 76 things to search, kept in the browser. In the street, a drone delivers dismissals, benches charge by the second and everyone has a citizen's score; an ambulance by subscription comes after a hard fall, and Central Park has a cemetery of 24 abandoned packages, their names invented. The humour is black. Keyboard and mouse, or two thumbs on a phone. The page is in French.

`src/game.peras` computes what moves in numbers each frame: the sparks of the fireworks (`sparks`), the pigeons (`flock`), the traffic (`traffic`), the rain and snow (`rain`), the mist (`mist`), the dust (`dust`), the blocks of the endless city (`city`) and the music (`music`). `vite-plugin-peras` compiles it with `perasc` when the page is built (`--allocator tlsf`), and the page imports its functions as a module of JavaScript. The rest, the drawing in WebGL and the game itself, is the JavaScript of `index.html`. The engine of each simulation can be switched in the page's lab (L): objects, typed arrays, or Peras.

It is a demo, not a measure: the figures the lab shows come from the player's machine, under no protocol (decision 0054).

Build: `cargo build --release -p perasc`, then `pnpm --filter peras-example-game build`; `pnpm --filter peras-example-game dev` to play it locally.

## Credits

- Characters and their animations: [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) by Kay Lousberg, CC0.
- The cars are made by the code, of no real make.
- `public/data/*.js` hold those models as the game reads them, their vertices and animations in base64, one file each to stay under the repository's limit of 1 MiB a file.
- The city: [NYC Open Data](https://opendata.cityofnewyork.us), "Building Footprints" (outlines, heights of the roofs, years) and "Centerline" (the streets), turned into `public/data/midtown.js` by `node scripts/game-manhattan.mjs`. The setbacks of the towers, the shape of five famous ones, the facades, the shops and the signs are drawn by the code: they are not surveyed. The rooms inside the buildings are invented. The blocks north, south and beyond the rivers are invented, and the rivers are narrower than they are.
- The costumed characters, the adverts and the bills (a parody, worth nothing) are made here, of no real brand.
- Fonts: Big Shoulders Display, Barlow and Bangers, from Google Fonts (SIL Open Font License), loaded by the page.
