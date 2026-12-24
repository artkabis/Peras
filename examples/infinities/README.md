# The two infinities

_Version française : [README.fr.md](README.fr.md)._

A journey along one timeline, from the first instant of the universe to a cluster of galaxies today, moved by a cursor on a computer or a phone (idea I077). It is the first of two halves: the galaxies, the black holes and the way down to the particles come next. The page is in French.

`pnpm --filter peras-example-infinities dev`, or `build`, which writes one file, `dist/index.html`, some 30 KB compressed, the WebAssembly in it.

## What is computed

`src/universe.peras`, an owned module, on the reader's device:

- **The ripples**: a Gaussian field drawn from a seed, given the spectrum of Eisenstein and Hu (1998) with the slope and the height Planck measured in 2018.
- **Gravity**: 262,144 masses in a cube of 150 Mpc, moved by Zel'dovich's approximation to the 65th million year, then by a particle-mesh code in 40 steps: the masses shared on a mesh of 64³, Poisson's equation solved by two Fourier transforms, each mass pulled and moved. The largest waves grow as the theory of small ripples says, to 1 % in a look.
- **The dates**: the age from Friedmann's equation, light's weight counted: 13.79 billion years today, 372,000 years at the first light, held by a test.
- **The strings**: exact solutions of the equation of a closed relativistic string (Turok, 1984).

The colours of the hot gas are Planck's law seen by an eye. The same ripples are shown from one end to the other: what is a bright spot in the first light becomes a cluster.

## What is not

Each chapter says whether it is **observed**, a **model** or a **hypothesis**. The size of the strings on the screen is invented, and no experiment has shown one. The contrasts of the first light are amplified, a hundred thousand times smaller in the sky. The colours of the web follow its density, not its light. A mass weighs 500 billion suns: a galaxy is a point here.

"Mesurer Peras" times one step of gravity in Peras and in JavaScript written for speed, on the same numbers, and checks that both agree. It is a look on one device, not a registered measure.
