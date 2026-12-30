# Try Peras

_French translation: [../fr/try.md](../fr/try.md)._

Six pictures drawn by Peras, and four programs that give a value. Change a number in one of them: the picture follows as you type. The compiler itself, compiled to WebAssembly, checks each change and gives its diagnostics as `perasc` does on the command line. Nothing is installed and nothing leaves the page: the compiler runs in a worker of this page, the module it builds in another, stopped after five seconds.

<div id="peras-try"><p>This page needs JavaScript and WebAssembly to run the compiler.</p></div>

## Draw your own

A program that exports `frame` draws. The page gives it the pixels of a picture of 640 by 400, sixty times a second, with their width and height, the seconds gone by, and where the finger or the mouse is, `-1.0` when it is nowhere. This one is whole; put it in place of the program above:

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

- A pixel is one number: opaque, then its blue, its green and its red, from 0 to 255 each.
- `frame` declares the parameters it reads, in this order: `pixels`, `width`, `height`, `time`, `x`, `y`; one it must pass over takes a leading `_`, `_time`.
- What lasts from one image to the next, the sparks of the fireworks for instance, is held in [module variables](guide/basics.md#module-variables); `start`, if the program exports it, fills them once, before the first image, and is given the width and the height.
- `@frame` has the compiler prove that an image makes no block of memory ([frames that allocate nothing](guide/frame.md)).
- An index past the end, or a sum past what a number holds, stops the program and says where; one that never ends is stopped after five seconds.

A program with no `frame` gives values: **Run** calls every exported function without parameters and shows what each returns.

## The same compiler

The compiler gives here the same module, byte for byte, as `perasc build` on the command line, for every example of the guide and of the repository ([decision 0072](decisions/0072-playground.md)). Only owned modules are compiled here, the default of `perasc build`; managed modules, `.apeiron`, are a later step. To install Peras on a machine, see [getting started](guide/getting-started.md).
