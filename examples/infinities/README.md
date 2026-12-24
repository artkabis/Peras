# The two infinities

_Version française : [README.fr.md](README.fr.md)._

A journey through every size and every age, on one ring that has no end (ideas I077 to I081). At its foot, strings, the smallest and the first; up its left side, time, to a cluster of galaxies, then one fall, with no cut, through the Milky Way and the Solar System of the day to the Earth, the country of Geneva, the tunnel of the Large Hadron Collider and one of its detectors; at its top, the reader, a human cell, halfway between the two infinities; down its right side, what is smaller and smaller, a collision of protons, the Higgs field, back to the strings. The page is in French.

- **The ring** turns under the thumb, or by the arrow keys. A thread on the small ring ties a small thing to the age when the universe was as hot as the light it takes to see it.
- **The light cone** opens while the ring is held: far on one side is the past, each point of matter drawn at the time its light left; on the other, what is inside us, by size.
- **One matter** makes every shape: the same points, 262,144 on a phone and a million on a computer, are strings, then the universe, a galaxy, a cell, an atom, and flow from one to the next. What is solid, the Earth, the tunnel, the detector, gathers from them.
- **The words** come when they are asked for: a title passes, a label stays, a touch opens the explanation and the scene moves aside.

`pnpm --filter peras-example-infinities dev`, or `build`, which writes one file, `dist/index.html`, some 130 KB compressed, the WebAssembly in it, and its photographs beside it, 3.9 MB, each asked for when the ring comes near its scene. A browser refuses its worker when the file is opened from the disk: serve it.

## What is computed

`src/universe.peras`, an owned module, on the reader's device:

- **The ripples**: a Gaussian field drawn from a seed, given the spectrum of Eisenstein and Hu (1998) with the slope and the height Planck measured in 2018.
- **Gravity**: 262,144 masses in a cube of 150 Mpc, moved by Zel'dovich's approximation to the 65th million year, then by a particle-mesh code in 40 steps: the masses shared on a mesh of 64³, Poisson's equation solved by two Fourier transforms, each mass pulled and moved. The largest waves grow as the theory of small ripples says, to 1 % in a look.
- **The dates**: the age from Friedmann's equation, light's weight counted: 13.79 billion years today, 372,000 years at the first light, held by a test.
- **Things of today**, `src/matter.peras`: the Milky Way, each point born where its picture is bright; the planets where Kepler's equation puts them on the day, held by a test to the transits of Mercury and Venus and to five oppositions; the lines of the Earth's magnetic field; tracks bent as a magnet of 2 teslas bends them; a human egg and what comes to it; DNA in its form B; hydrogen's 3d electron, drawn exactly from the square of its wave; a proton by its measured spread of charge; the energy of the Higgs field.
- **The collider**, `src/machine.peras`: the tunnel, its magnets 14.3 m long every 15.66 m, one of them cut open, and the detector ATLAS as it was in 2005, open, in 38,000 faces.
- **The strings**: exact solutions of the equation of a closed relativistic string (Turok, 1984).

The colours of the hot gas are Planck's law seen by an eye. The same ripples are shown from one end to the other: what is a bright spot in the first light becomes a cluster.

## How it is made

- `universe.peras` and `matter.peras` run in a worker (`forge.ts`), which follows gravity state by state and makes the clouds in between. A window slides with the reader: the thing seen, the one before and the two after are held, a far jump first gets a thin cloud, and the photographs of the others are given back. The mark of the progress is the universe's own age.
- `journey.apeiron` and `path.apeiron`, managed modules, hold the stops, the ring's places, the figures, and the fall of the eye from 26,000 km to a metre: a test holds that it never jumps.
- `arrange`, in `matter.peras`, sorts each shape along one line that fills space (Morton), then deals its points by a golden step: a point has the same neighbours in two shapes, so that one flows into the other, and any first part of the points is still the whole, thinner.
- The 22 states of the universe are one texture, so that each point may be read at a time of its own: that is the light cone.

## The photographs

They are NASA's, made smaller or cut, in `public/`; none is shown as another thing than it is, and each scene names its own.

| Files                                                            | What they are                                                                                                                                           | Credit                                                                                                 |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `earth-day`, `earth-night`, `europe`, `alps`                     | Blue Marble and Black Marble, by [GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api)          | NASA EOSDIS GIBS                                                                                       |
| `earth-clouds`                                                   | The clouds of 22 September 2026, taken from the true colours of VIIRS on NOAA‑20                                                                        | NASA EOSDIS GIBS                                                                                       |
| `geneva`, `geneva-wide`                                          | The median of the clear days of the summer of 2026, HLS (Landsat 8 and 9, Sentinel‑2)                                                                   | NASA EOSDIS GIBS, HLS                                                                                  |
| `geneva-shape`, `earth-shape`                                    | Heights, from ASTER GDEM; the water                                                                                                                     | NASA and METI                                                                                          |
| `milkyway`                                                       | [PIA10748](https://images.nasa.gov/details/PIA10748), drawn from what Spitzer counted                                                                   | NASA/JPL‑Caltech, R. Hurt (SSC)                                                                        |
| `sun`                                                            | [29 March 2014](https://images.nasa.gov/details/GSFC_20171208_Archive_e001163), in the far ultraviolet                                                  | NASA/SDO                                                                                               |
| `planet-moon`                                                    | [PIA00302](https://images.nasa.gov/details/PIA00302), Clementine; its far side, never seen here, repeats the near one                                   | NASA/JPL/USGS                                                                                          |
| `planet-venus`, `planet-uranus`                                  | [PIA23791](https://images.nasa.gov/details/PIA23791), Mariner 10; [PIA18182](https://images.nasa.gov/details/PIA18182), Voyager 2                       | NASA/JPL‑Caltech                                                                                       |
| `planet-mars`, `-jupiter`, `-saturn`, `-neptune`; `sky`, `stars` | [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources), the maps of the Tycho and Hipparcos stars, the 12,000 brightest                         | NASA                                                                                                   |
| `galaxies`                                                       | NGC 1300, NGC 3982, M83, a galaxy seen edge‑on, IC 2560, NGC 2500, IC 5201, NGC 3610, NGC 3923, IC 335, NGC 4639, NGC 3455, their front stars taken out | NASA, ESA, the Hubble Heritage Team (STScI/AURA); ESA/Hubble and NASA; R. de Jong; J. Schmidt; N. Rose |

## What is not

Each chapter says whether it is **observed**, a **model** or a **hypothesis**. The size of the strings on the screen is invented, and no experiment has shown one. The contrasts of the first light are amplified, a hundred thousand times smaller in the sky. The colours of the web follow its density, not its light. A mass weighs 500 billion suns: a galaxy is a point here, and the photographs put on the densest are of galaxies that are elsewhere, drawn some fifteen times too large. The distances of the planets are drawn closer and their sizes far too large; the Moon is brought near; the relief of Geneva is half as high again; the ring's light and the lines of the magnetic field are invisible in truth; the detector is simplified, and its protons go a hundred million times too slowly. The Milky Way's picture is an artist's, from measures: nobody has seen it from outside.

"Mesurer Peras" times one step of gravity in Peras and in JavaScript written for speed, on the same numbers, and checks that both agree. It is a look on one device, not a registered measure.
