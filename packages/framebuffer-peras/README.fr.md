# framebuffer-peras

_English version: [README.md](README.md)._

Un framebuffer de pixels RGBA pour les modules possédés de Peras : un `u32` par pixel, `r | g << 8 | b << 16 | a << 24`, les octets que lit un canvas, montrés par une vue sur la mémoire du module sans copier un pixel ([décision 0047](../../docs/fr/decisions/0047-framebuffer.md), f3). Les méthodes qu’appelle une image, `setPixel`, `clear`, `byteAt`, `Rgba8.of` et `word`, sont marquées `@frame` : le compilateur prouve qu’elles ne créent rien ([décision 0081](../../docs/fr/decisions/0081-the-frame-rule.md)), si bien que la mémoire où se dessine une image ne grandit pas pendant qu’elle se dessine.

<!-- not published -->

_Pas encore publié sur npm : c’est un paquet du [dépôt de Peras](https://github.com/artkabis/Peras)._

<!-- /not published -->

```sh
npm install framebuffer-peras
```

```peras
import { Framebuffer, Rgba8 } from "framebuffer-peras";

export fn first(): Framebuffer {
  return Framebuffer.new(320, 180);
}

@frame
export fn draw(fb: inout Framebuffer, t: f64): void {
  fb.clear(Rgba8.of(0.0, 0.0, 0.0, 255.0));
  fb.setPixel(10, 10, Rgba8.of(255.0 * t, 128.0, 0.0, 255.0));
}
```

- `Framebuffer.new(width, height)` : une image de pixels noirs et transparents, créée une fois ; la seule fonction qui alloue.
- `Rgba8.of(r, g, b, a)` : une couleur de quatre nombres, chacun borné de 0 à 255 et arrondi comme le stocke un `Uint8ClampedArray` ; `c.word()`, son `u32`.
- `fb.setPixel(x, y, c)`, `fb.clear(c)`, `fb.byteAt(i)` : écrire un pixel, remplir l’image, lire son octet `i` dans l’ordre d’un canvas.

Installé comme paquet ([décision 0073](../../docs/fr/decisions/0073-packages.md)) : son `package.json` nomme `src/index.peras` sous `"peras"`.
