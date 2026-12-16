# Manhattan au jet pack

**[Play it in your browser](https://artkabis.github.io/Peras/game/)**: a 2.5D city at night, made by the code: avenues, towers with lit windows, a park, a river, traffic, passers-by, rain, snow, mist, fireworks and a soundtrack. Walk, run, tag PERAS on the walls, then light the jet pack and fly to the crowns of the towers. Keyboard and mouse, or two thumbs on a phone. The page is in French.

`src/game.peras` computes what moves in numbers each frame: the sparks of the fireworks (`sparks`), the pigeons (`flock`), the traffic (`traffic`), the rain and snow (`rain`), the mist (`mist`), the dust (`dust`), the blocks of the endless city (`city`) and the music (`music`). `vite-plugin-peras` compiles it with `perasc` when the page is built (`--allocator tlsf`), and the page imports its functions as a module of JavaScript. The rest, the drawing in WebGL and the game itself, is the JavaScript of `index.html`. The engine of each simulation can be switched in the page's lab (L): objects, typed arrays, or Peras.

It is a demo, not a measure: the figures the lab shows come from the player's machine, under no protocol (decision 0054).

Build: `cargo build --release -p perasc`, then `pnpm --filter peras-example-game build`; `pnpm --filter peras-example-game dev` to play it locally.

## Credits

- Characters and their animations: [KayKit Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) by Kay Lousberg, CC0.
- Trucks: [Kenney](https://kenney.nl), CC0.
- `public/data/*.js` hold those models as the game reads them, their vertices and animations in base64, one file each to stay under the repository's limit of 1 MiB a file.
- Fonts: Big Shoulders Display, Barlow and Bangers, from Google Fonts (SIL Open Font License), loaded by the page.
