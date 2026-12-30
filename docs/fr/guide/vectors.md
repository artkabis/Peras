# Vecteurs

_Version anglaise : [../../en/guide/vectors.md](../../en/guide/vectors.md)._

Peras vectorise lui-même beaucoup de boucles : une boucle dont les tours sont indépendants fait quatre `f32` ou `i32`, ou deux `f64`, par instruction, sans rien écrire ([le SIMD du compilateur](../reference/status.md)). Certaines, il ne le peut pas : une réduction de flottants, dont il ne peut pas réordonner les additions, et une boucle qui lit ses voisins. Pour celles-là, un module owned écrit les voies lui-même ([décision 0078](../decisions/0078-vectors-written-by-hand.md)).

## Les types

- `f32x4`, quatre `f32` ; `i32x4`, quatre `i32` ; `f64x2`, deux `f64`. Une valeur de 128 bits, tenue dans un registre : pas de tas, rien à libérer.
- Faits de leurs voies, `f32x4(1.0, 2.0, 3.0, 4.0)`, ou d’une valeur dans chaque voie, `f32x4.splat(0.0)`.
- Lus d’un tableau et réécrits : `xs.vec4(i)` et `xs.setVec4(i, v)` sur `Array<f32>` et `Array<i32>`, `vec2` et `setVec2` sur `Array<f64>`. Les deux bouts sont vérifiés, `i` et sa dernière voie, comme un index l’est ; une boucle écrite `while (i + 3 < xs.length)` voit ses vérifications prouvées et retirées.

## Ce qu’ils font

- `+`, `-`, `*` du même type, voie par voie ; `/` des flottants ; `&`, `|`, `^`, `<<` et `>>` d’`i32x4` ; `-v`. Une voie `i32` boucle, comme celle de WebAssembly.
- `v.lane(k)`, une voie, `k` un nombre écrit dans le code ; `v.sum()`, les voies additionnées dans l’ordre, `((0 + 1) + 2) + 3` ; `a.min(b)` et `a.max(b)`, voie par voie, NaN si l’un l’est, `-0` sous `+0`.
- `v.abs()`, et `v.sqrt()` des flottants.
- `a.eq(b)`, `ne`, `lt`, `le`, `gt`, `ge` d’`f32x4` et d’`i32x4` : un masque `i32x4`, chaque voie `-1` (tous bits à un) ou `0` ; NaN n’est égal à rien. `f32x4.select(mask, a, b)` et `i32x4.select(mask, a, b)` : chaque voie de `a` là où celle du masque n’est pas zéro, de `b` ailleurs.
- `f.toI32x4()`, chaque voie tronquée, saturée, NaN à `0` ; `i.toF32x4()`, chacune au `f32` le plus proche.

Un produit scalaire, la réduction que le compilateur laisse dans l’ordre, en un quart de la chaîne de ses additions :

```peras build
export fn dot(xs: Array<f32>, ys: Array<f32>): f32 {
  let acc = f32x4.splat(0.0);
  let i = 0;
  while (i + 3 < xs.length && i + 3 < ys.length) {
    acc = acc + xs.vec4(i) * ys.vec4(i);
    i += 4;
  }
  let total = acc.sum();
  while (i < xs.length && i < ys.length) {
    total += xs[i] * ys[i];
    i += 1;
  }
  return total;
}
```

Un écrêtage sans branchement, une comparaison et un choix par voie :

```peras build
export fn clamped(xs: inout Array<f32>, low: f32, high: f32): void {
  const lo = f32x4.splat(low);
  const hi = f32x4.splat(high);
  for (let i = 0; i + 3 < xs.length; i += 4) {
    const v = xs.vec4(i);
    const below = v.lt(lo);
    const kept = f32x4.select(below, lo, v.min(hi));
    xs.setVec4(i, kept);
  }
}
```

## Où ils tournent

- **WebAssembly** : une instruction SIMD chacune, le module construit avec le SIMD (par défaut) ; `--simd off`, pour un moteur qui ne l’a pas, refuse un module qui utilise des vecteurs.
- **Modules managed** : chaque vecteur est découpé en ses voies, autant de variables, chaque opération écrite voie par voie avec les mêmes résultats : un `f32` arrondi par `Math.fround`, un `i32` bouclé.
- **Le backend Rust** : les mêmes opérations, dans un petit module à lui.

## Ce que cela donne, mesuré

Décision 0078 : le produit scalaire (W2) à 0,345 de la même boucle écrite voie par voie ; le flou de la caverne (W1) à 1,42 à 1,43 fois le rayon à soixante images par seconde, l’intervalle d’une série sur deux descendant sous la borne que la décision s’était fixée ; une boucle que le compilateur vectorise déjà (W3) à la même vitesse. Chaque module qui n’écrit aucun vecteur est le même qu’avant.

## Pas encore

`u8x16` ; une voie choisie à l’exécution ; les comparaisons et conversions de `f64x2` ; un vecteur comme paramètre ou résultat d’une fonction, refusé avec [E0900](../errors/E0900.md) : écrivez l’opération là où elle sert.
