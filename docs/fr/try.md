# Essayer Peras

_Version anglaise, qui fait foi : [../en/try.md](../en/try.md)._

Six images dessinées par Peras, et quatre programmes qui donnent une valeur. Changez un nombre dans l’un d’eux : l’image suit pendant la frappe. Le compilateur lui-même, compilé en WebAssembly, vérifie chaque changement et donne ses diagnostics comme `perasc` en ligne de commande. Rien n’est installé et rien ne quitte la page : le compilateur tourne dans un worker de cette page, le module qu’il construit dans un autre, arrêté après cinq secondes.

<div id="peras-try"><p>Cette page a besoin de JavaScript et de WebAssembly pour faire tourner le compilateur.</p></div>

## Dessiner la vôtre

Un programme qui exporte `frame` dessine. La page lui donne les pixels d’une image de 640 sur 400, soixante fois par seconde, avec leur largeur et leur hauteur, les secondes écoulées, et où se trouve le doigt ou la souris, `-1.0` quand il n’est nulle part. Celui-ci est entier ; mettez-le à la place du programme ci-dessus :

```peras build
@frame
export fn frame(pixels: inout Array<i32>, width: i32, height: i32, time: f32): void {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const wave = (x.toF32() * 0.03 + time).sin() * (y.toF32() * 0.03).cos();
      const blue = (127.5 + 127.5 * wave).toI32();
      pixels[y * width + x] = (255 << 24) | (blue << 16) | ((y / 2) << 8) | 40;
    }
  }
}
```

- Un pixel est un seul nombre : opaque, puis son bleu, son vert et son rouge, de 0 à 255 chacun.
- `frame` déclare les paramètres qu’elle lit, dans cet ordre : `pixels`, `width`, `height`, `time`, `x`, `y` ; celui qu’elle doit enjamber prend un `_` devant, `_time`.
- Ce qui dure d’une image à l’autre, les étincelles du feu d’artifice par exemple, est tenu dans des [variables de module](guide/basics.md#variables-de-module) ; `start`, si le programme l’exporte, les remplit une fois, avant la première image, et reçoit la largeur et la hauteur.
- `@frame` fait prouver au compilateur qu’une image ne crée aucun bloc de mémoire ([des images qui n’allouent pas](guide/frame.md)).
- Un indice trop loin, ou une somme au-delà de ce qu’un nombre contient, arrête le programme et dit où ; celui qui ne finit jamais est arrêté après cinq secondes.

Un programme sans `frame` donne des valeurs : **Exécuter** appelle chaque fonction exportée sans paramètre et montre ce que chacune renvoie.

## Le même compilateur

Le compilateur donne ici le même module, octet pour octet, que `perasc build` en ligne de commande, pour chaque exemple du guide et du dépôt ([décision 0072](decisions/0072-playground.md)). Seuls les modules owned sont compilés ici, le défaut de `perasc build` ; les modules managed, `.apeiron`, sont une étape suivante. Pour installer Peras sur une machine, voir [les premiers pas](guide/getting-started.md).
