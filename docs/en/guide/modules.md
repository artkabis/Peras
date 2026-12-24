# Modules

A program of some size is split into files. An owned module (`.peras`) imports what other owned modules export: functions, structures and enumerations ([decision 0022](../decisions/0022-owned-modules.md)).

## Exporting and importing

`export` marks what another file may import. Here `shapes.peras` exports a structure, an enumeration and two functions, and keeps `half` to itself:

```peras file shapes.peras
export struct Size {
  width: f64;
  height: f64;
}

export enum Shape {
  Circle(f64),
  Box(Size),
}

fn half(x: f64): f64 {
  return x / 2.0;
}

export fn area(s: Size): f64 {
  return s.width * s.height;
}

export fn inner(s: Size): Size {
  return Size(half(s.width), half(s.height));
}
```

Another file imports them by name, from the path of the file, relative to itself:

```peras main
import { Size, Shape, area, inner } from "./shapes.peras";

fn half(x: f64): f64 {
  return x * 0.5;
}

export fn surface(shapes: Array<Shape>): f64 {
  let total = 0.0;
  for (const shape of shapes) {
    total += match (shape) {
      Shape.Circle(r) => 3.14159 * r * r,
      Shape.Box(size) => area(inner(size)),
    };
  }
  return half(total);
}
```

Both files have a private `half`: a name not exported is the file's own.

- **The path** starts with `./`, names a `.peras` file, extension included, and stays in the folder of the importing file or below it: `./shapes.peras`, `./lib/shapes.peras`. A bare name, `"geometry"`, is a package (below).
- **An imported structure or enumeration** is the one of the file that declares it. Imported twice, through two files, it is one type.
- **A name is taken once.** An imported name that the file declares too, or imports from another file, is refused ([E0244](../errors/E0244.md)).

## One build, one module

`perasc build main.peras` follows the imports. Every file it reaches is compiled into the same WebAssembly module, with one memory and one allocator:

- a value passed from one file to another is not copied, and ownership is checked across files as within one;
- the compiler's optimizations see every file's functions, and the WebAssembly engine may inline a call from one file to another as within one file;
- JavaScript calls only what the file built exports. Built alone, `shapes.peras` exports its own functions.
- Importing a structure or an enumeration imports its methods, as a class brings its methods in TypeScript: after `import { Rect } from "./shapes.peras"`, `r.area()` and `Rect.square(3)` call those `shapes.peras` declares in its `impl Rect`. A type a file only meets in another file's function, without importing it, brings its methods too. A managed module takes none: they are compiled into the WebAssembly, not exported to JavaScript ([decision 0059](../decisions/0059-generics-and-methods-across-files.md)).

## Cycles are refused

Each file is checked against what the files it imports export, so those are checked first. A file that depends on itself, directly or through others, is refused, with the path of the cycle ([E0250](../errors/E0250.md)). Move what the files of the cycle share into a third file, which each of them imports.

## Packages

Code another project wrote comes as a package of npm, installed by pnpm as any other ([decision 0073](../decisions/0073-packages.md)):

```sh
pnpm add geometry
```

A file imports it by its bare name, for its entry, or by its name and a file it lists:

```text
import { Vec2, distance } from "geometry";
import { Rect } from "geometry/shapes.peras";
```

- **Where it is found.** As Node finds a package: in the `node_modules` of the importing file's folder, or of a folder above it, from the file's real path. A package that imports another finds the version it asked for, through pnpm's links; two versions of a package in one build are compiled side by side, as two types.
- **What it exposes** is what its `package.json` lists under `"peras"`: one entry, or its entry and other files.

  ```json
  {
    "name": "geometry",
    "version": "2.0.0",
    "peras": { ".": "./src/index.peras", "./shapes.peras": "./src/shapes.peras" },
    "files": ["src"]
  }
  ```

- **One build, one module** still: a package's files are compiled into the module of the file that imports them, as the project's own.
- **Refused**, with what to do ([E0244](../errors/E0244.md)): a package not installed (`pnpm add` and its name), a file the package does not list. A package whose files changed under the same version is refused by pnpm itself, from the integrity its lockfile holds.
- **Not yet**: a package that exports a generic function (generic functions do not cross files yet).

A managed module imports a package the same way ([decision 0091](../decisions/0091-packages-in-managed-modules.md)). A structure's methods cross only between files of one mode, so a package for both has two halves, and its `package.json` names them: `"peras": "./src/index.peras"` and `"apeiron": "./src/index.apeiron"`. The import does not change, `from "geometry"`: each module takes the half of its mode, and a managed one takes the owned half, its functions alone, when there is no other.

## Not yet

- **A generic structure or enumeration** is imported when its type parameters have no constraint, and made again for each type it is used with, with its methods, by the file that declares it: `Stack<i32>`, `Stack<String>`, `Stack<Array<f64>>` and `Stack<Stack<i32>>` work, and so does `Stack<Point>` where `Point` is a structure or an enumeration of the importing file: that file describes it by its fields, and the generic's file makes the instance for a copy of it, the same value to both ([decision 0059](../decisions/0059-generics-and-methods-across-files.md)). One with a constraint, `Box<T: Measured>`, and **generic functions** cannot be imported yet.
- **Renaming an import**, `import { a as b }`, does not exist.

## Tooling

- `perasc build --json` lists the files the module was compiled from, under `inputs`.
- The Vite plugin watches them: changing an imported file rebuilds what imports it.
- An error in an imported file is shown in that file.
- A managed module (`.apeiron`) that imports an owned module needs nothing more: that module is built with the files it imports ([managed modules](managed.md)).
