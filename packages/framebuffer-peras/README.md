# framebuffer-peras

_Version française : [README.fr.md](README.fr.md)._

A framebuffer of RGBA pixels for Peras's owned modules: one `u32` a pixel, `r | g << 8 | b << 16 | a << 24`, the bytes a canvas reads, shown through a view of the module's memory with no pixel copied ([decision 0047](../../docs/en/decisions/0047-framebuffer.md), f3). The methods a frame calls, `setPixel`, `clear`, `byteAt`, `Rgba8.of` and `word`, are marked `@frame`: the compiler proves they make nothing ([decision 0081](../../docs/en/decisions/0081-the-frame-rule.md)), so the memory a frame is drawn into does not grow while it is drawn.

<!-- not published -->

_Not published on npm yet: it is a package of the [Peras repository](https://github.com/artkabis/Peras)._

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

- `Framebuffer.new(width, height)`: a frame of black, transparent pixels, made once; the only function that allocates.
- `Rgba8.of(r, g, b, a)`: a colour from four numbers, each clamped to 0 to 255 and rounded as a `Uint8ClampedArray` stores it; `c.word()`, its `u32`.
- `fb.setPixel(x, y, c)`, `fb.clear(c)`, `fb.byteAt(i)`: write a pixel, fill the frame, read its byte `i` in a canvas's order.

Installed as a package ([decision 0073](../../docs/en/decisions/0073-packages.md)): its `package.json` names `src/index.peras` under `"peras"`.
