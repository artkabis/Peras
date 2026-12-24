# The two infinities

_Version française : [README.fr.md](README.fr.md)._

A journey through every size and every age, on one ring that has no end (ideas I077 and I078). At its foot, strings, the smallest and the first; up its left side, time, to a cluster of galaxies; at its top, the reader, a human cell, halfway between the two infinities; down its right side, what is smaller and smaller, back to the strings. The page is in French.

- **The ring** turns under the thumb, or by the arrow keys. A thread on the small ring ties a small thing to the age when the universe was as hot as the light it takes to see it.
- **The light cone** opens while the ring is held: far on one side is the past, each point of matter drawn at the time its light left; on the other, what is inside us, by size.
- **The words** come when they are asked for: a title passes, a label stays, a touch opens the explanation and the scene moves aside.

`pnpm --filter peras-example-infinities dev`, or `build`, which writes one file, `dist/index.html`, some 60 KB compressed, the WebAssembly in it. A browser refuses its worker when the file is opened from the disk: serve it.

## What is computed

`src/universe.peras`, an owned module, on the reader's device:

- **The ripples**: a Gaussian field drawn from a seed, given the spectrum of Eisenstein and Hu (1998) with the slope and the height Planck measured in 2018.
- **Gravity**: 262,144 masses in a cube of 150 Mpc, moved by Zel'dovich's approximation to the 65th million year, then by a particle-mesh code in 40 steps: the masses shared on a mesh of 64³, Poisson's equation solved by two Fourier transforms, each mass pulled and moved. The largest waves grow as the theory of small ripples says, to 1 % in a look.
- **The dates**: the age from Friedmann's equation, light's weight counted: 13.79 billion years today, 372,000 years at the first light, held by a test.
- **Things of today**, `src/matter.peras`: a barred spiral whose arms are where its stars' orbits crowd; a human egg; DNA in its form B; hydrogen's 3d electron, drawn exactly from the square of its wave; a proton by its measured spread of charge; the energy of the Higgs field.
- **The strings**: exact solutions of the equation of a closed relativistic string (Turok, 1984).

The colours of the hot gas are Planck's law seen by an eye. The same ripples are shown from one end to the other: what is a bright spot in the first light becomes a cluster.

## How it is made

- `universe.peras` and `matter.peras` run in a worker (`forge.ts`), which follows gravity state by state and makes the clouds in between. A window slides with the reader: the thing seen, the one before and the two after are held, a far jump first gets a thin cloud. The mark of the progress is the universe's own age.
- `journey.apeiron`, a managed module, holds the stops, the ring's places and the figures.
- The 22 states of the universe are one texture, so that each point may be read at a time of its own: that is the light cone.

## What is not

Each chapter says whether it is **observed**, a **model** or a **hypothesis**. The size of the strings on the screen is invented, and no experiment has shown one. The contrasts of the first light are amplified, a hundred thousand times smaller in the sky. The colours of the web follow its density, not its light. A mass weighs 500 billion suns: a galaxy is a point here.

"Mesurer Peras" times one step of gravity in Peras and in JavaScript written for speed, on the same numbers, and checks that both agree. It is a look on one device, not a registered measure.
