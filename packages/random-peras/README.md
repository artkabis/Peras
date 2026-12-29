# random-peras

_Version française : [README.fr.md](README.fr.md)._

Random numbers with a seed, for a game that replays, a test or a simulation: the same seed gives the same numbers, in every engine ([decision 0085](../../docs/en/decisions/0085-constants-and-seeded-random.md)). `Math.random()` takes no seed. A module that does not import it pays nothing for it.

<!-- not published -->

_Not published on npm yet: it is a package of the [Peras repository](https://github.com/artkabis/Peras)._

<!-- /not published -->

```sh
npm install random-peras
```

```peras
import { Random } from "random-peras";

export fn dice(seed: i32, n: i32): Array<i32> {
  let r = Random.new(seed);
  let out: Array<i32> = [];
  for (let i = 0; i < n; i++) {
    out.push(r.below(6) + 1);
  }
  return out;
}
```

- `Random.new(seed)`: the generator of a seed, any `i32`; two seeds that follow each other give nothing alike.
- `r.next()`: an `f64` from 0, which it may give, to 1, which it never gives, with 32 bits of chance.
- `r.below(n)`: an `i32` from 0 to `n - 1`. Some values come more often than others by at most `n` in 2³².
- `r.bits()`: 32 random bits, a `u32`.

None of them allocates: a `@frame` function may draw at every frame. The generator is a structure, given as `inout` to a function that draws from it; kept in a structure of the program, it is saved and restored with it.

**Never for a secret.** A password, a token or a draw for money takes `crypto.getRandomValues` in the page.

Its generator is sfc32, by Chris Doty-Humphrey: of the three measured, the fastest on two programs of three and among those with 128 bits of state. A managed module (`.apeiron`) does not see the methods of an owned package: there, copy `src/index.peras` as a `.apeiron` file, it compiles as it is.
