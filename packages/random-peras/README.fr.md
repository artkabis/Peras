# random-peras

_English version: [README.md](README.md)._

Des nombres aléatoires avec une graine, pour un jeu qui se rejoue, un test ou une simulation : la même graine donne les mêmes nombres, dans tous les moteurs ([décision 0085](../../docs/fr/decisions/0085-constants-and-seeded-random.md)). `Math.random()` ne prend pas de graine. Un module qui ne l’importe pas ne paie rien.

<!-- not published -->

_Pas encore publié sur npm : c’est un paquet du [dépôt de Peras](https://github.com/artkabis/Peras)._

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

- `Random.new(seed)` : le générateur d’une graine, n’importe quel `i32` ; deux graines qui se suivent ne donnent rien de semblable.
- `r.next()` : un `f64` de 0, qu’il peut donner, à 1, qu’il ne donne jamais, avec 32 bits de hasard.
- `r.below(n)` : un `i32` de 0 à `n - 1`. Certaines valeurs sortent plus souvent que d’autres, d’au plus `n` sur 2³².
- `r.bits()` : 32 bits aléatoires, un `u32`.

Aucun n’alloue : une fonction `@frame` peut tirer à chaque image. Le générateur est une structure, donnée en `inout` à une fonction qui y tire ; gardé dans une structure du programme, il est sauvé et rétabli avec elle.

**Jamais pour un secret.** Un mot de passe, un jeton ou un tirage pour de l’argent prend `crypto.getRandomValues` dans la page.

Son générateur est sfc32, de Chris Doty-Humphrey : des trois mesurés, le plus rapide sur deux programmes de trois, et l’un de ceux qui ont 128 bits d’état. Un module managed (`.apeiron`) ne voit pas les méthodes d’un paquet owned : copiez-y `src/index.peras` en fichier `.apeiron`, il compile tel quel.
