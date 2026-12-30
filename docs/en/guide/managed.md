# Managed modules

A Peras file is one of two kinds, set by its extension ([decision 0008](../decisions/0008-managed-mode.md)):

- an **owned** module, `.peras`, compiles to WebAssembly: memory it manages itself, checked at compile time, for computation;
- a **managed** module, `.apeiron`, compiles to JavaScript: values the garbage collector manages, for the rest of the application. It waits with `async` and `await`, and calls owned modules by importing them.

Both are written in the same language. A managed module is compiled to a plain ES module, which runs wherever JavaScript does. <span class="status compiled">compiled</span>

```apeiron build
import { mean } from "./stats.peras";

async fn load(n: i32): Promise<Array<number>> {
  let xs: Array<number> = [];
  for (let i = 0; i < n; i++) {
    xs.push(i.toF64() / 10.0);
  }
  return xs;
}

export async fn report(n: i32): Promise<String> {
  const xs = await load(n);
  return `mean ${mean(xs)} of ${xs.length} values`;
}
```

`mean` runs in WebAssembly; `report` in JavaScript.

## Values belong to the garbage collector

In a managed module, nothing moves and nothing is lent: assigning or passing an array, a map or a set shares it, as in JavaScript. A structure is a value, as in an owned module: its copy is its own, made only where some statement of the module could tell the two apart ([decision 0077](../decisions/0077-structures-shared-or-copied.md)). A parameter is read-only, as in an owned module; an `inout` one is changed in place, and its caller sees the change:

```apeiron build
export fn record(log: inout Array<String>, line: String): void {
  log.push(line);
}

export fn twice(): i32 {
  let log: Array<String> = [];
  record(&log, "a");
  record(&log, "b");
  return log.length;
}
```

A number, a boolean, a string or an option is copied when it is passed: an `inout` one could not reach its caller, and is refused, as is `sink`, which gives a value away, and `parallel for`, which shares memory between threads ([E0243](../errors/E0243.md)):

```apeiron error E0243
export fn bump(n: inout i32): void {
  n += 1;
}
```

Ownership comes back to managed modules for **resources** only: a listener or a timer has one owner, and is released with it ([below](#resources)).

## Numbers keep their meaning

`number` is the managed name of `f64`. The other number types compute exactly as in an owned module, so a function moved from one mode to the other gives the same results:

| Type                  | In JavaScript                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| `i32`, `u32`, smaller | a `number`, wrapped after each operation: `(a + b) \| 0`, `Math.imul`; checked instead in a debug build |
| `i64`, `u64`          | a `bigint`, wrapped to 64 bits; checked instead in a debug build                                        |
| `f32`                 | a `number`, rounded to `f32` after each operation with `Math.fround`                                    |
| `f64`, `number`       | a `number`                                                                                              |

An integer divided by zero throws the `WebAssembly.RuntimeError` an owned module traps with; an index out of bounds, the same `RangeError`, with the same text. Conversions round toward zero and saturate, as they do in an owned module.

```apeiron build
export fn checksum(xs: Array<i32>): i32 {
  let h = 17;
  for (const x of xs) {
    h = h.wrappingMul(31).wrappingAdd(x);
  }
  return h;
}
```

A hash wraps on purpose, and says so: `wrappingMul` wraps around at 32 bits in every build, as in WebAssembly. Written `h * 31 + x`, it would stop on the first overflow in a debug build, which is what an overflow nobody meant should do.

## Strings are JavaScript's

A managed module keeps its strings as JavaScript has them: the DOM and `fetch` speak UTF-16, and nothing is converted. `length`, `slice` and `indexOf` therefore count UTF-16 units there, where an owned module counts bytes of UTF-8: `"é".length` is 1 in a managed module, 2 in an owned one. The text is the same; only its indices differ. The other methods give the same results in both modes: `toUpperCase` changes ASCII letters only, `trim` removes spaces, tabs and line breaks, `split("")` gives the characters.

## Waiting

An `async` function returns a `Promise<T>`; its body returns a `T`. `await` waits for a promise, inside an `async` function only ([E0242](../errors/E0242.md)):

```apeiron error E0242
async fn load(): Promise<number> {
  return 1.0;
}

export fn now(): number {
  return await load();
}
```

An owned module never waits: it computes and returns, and `async`, `await` and `Promise` are refused there.

## Importing owned modules

A managed module imports exported functions from owned modules, by their relative path, in the same folder or below it:

```apeiron build
import { mean } from "./stats.peras";

export fn centered(xs: Array<number>): Array<number> {
  const m = mean(xs);
  return xs.map((x) => x - m);
}
```

Each call is checked against the function's signature, read from the owned module, and converted by its loader as for any JavaScript caller ([types across the boundary](javascript.md#types-across-the-boundary)). Numbers, booleans, strings, the owned module's structures and enumerations, and arrays, options, results, maps and sets of them cross.

A managed module imports the structures and enumerations an owned module exports as it imports its functions, by name, and then makes them, reads them, matches them and passes them across ([decision 0021](../decisions/0021-phases-4-and-5.md)):

```peras build
// shapes.peras
export struct Size {
  width: f64;
  height: f64;
}

export enum Shape {
  Circle(f64),
  Box(Size),
}

export fn area(s: Size): f64 {
  return s.width * s.height;
}
```

```apeiron build
import { Size, Shape, area } from "./shapes.peras";

export fn describe(s: Shape): String {
  return match (s) {
    Circle(r) => `circle ${r}`,
    Box(z) => `box of ${area(z)}`,
  };
}

export fn square(side: number): Size {
  return Size(side, side);
}
```

Both modes give a structure to JavaScript as a plain object, and an enumeration as `{ kind, values }`, so nothing is converted but what the owned module's loader copies in and out. A structure that is generic does not cross, nor a function or a type of the browser; and a managed module cannot declare a type of the same name as one it imports ([E0244](../errors/E0244.md)).

An owned module cannot import a managed one: computation does not call the interface.

## Importing managed modules

A managed module imports another managed module's exported functions, structures and enumerations in the same way, by its relative path ([decision 0080](../decisions/0080-managed-modules-that-import-each-other.md)). Both are JavaScript: every value of a managed module crosses, `Promise`, `Rc`, functions and the browser's types included, and the methods of a structure or an enumeration declared `export` come with it.

```apeiron build
// notes.apeiron
export struct Note {
  title: String;
  done: bool;
}

impl Note {
  fn label(self): String {
    if (self.done) {
      return `[x] ${self.title}`;
    }
    return `[ ] ${self.title}`;
  }
}

export fn note(title: String): Note {
  return Note(title, false);
}
```

```apeiron build
// app.apeiron
import { Note, note } from "./notes.apeiron";

export fn first(titles: Array<String>): String {
  let n = note(titles[0]);
  n.done = true;
  return n.label();
}
```

Each file stays its own ES module: `perasc build app.apeiron` writes `app.js`, which imports `./notes.js`, written next to it; Vite loads `./notes.apeiron` through the plugin. A structure stays a value across files as within one: the file that imports copies, at a call of the other's functions, what it changes in place, so that the other never sees it change. Two files cannot import each other, directly or through others. Split this way, the programs of decision 0080 run at the speed of the same program in one file, and their bundle weighs the same, give or take a hundred bytes.

## Building

`perasc build app.apeiron` writes `app.js` and `app.d.ts`, and builds each owned module it imports at the same relative path: `./lib/stats.peras` becomes `lib/stats.wasm`, `lib/stats.js` and `lib/stats.d.ts`, which `app.js` imports. `--imports source` keeps the imports of `.peras` files as they are, for a bundler that compiles them itself.

With Vite, the plugin compiles both kinds: import `./app.apeiron` from TypeScript as any module. It writes `app.d.apeiron.ts` next to it, for TypeScript.

```ts
import { report } from "./app.apeiron";

document.body.textContent = await report(10);
```

## The browser

A managed module uses the browser directly: `document`, elements, events, a canvas, timers, `fetch` and `storage`, each typed ([browser reference](../reference/browser.md), [decision 0009](../decisions/0009-browser-and-resources.md)). Where the DOM gives `null`, Peras gives `None`, so a missing element is a case the compiler makes you handle:

```apeiron build
export fn greet(name: String): void {
  match (document.getElementById("greeting")) {
    Some(el) => {
      el.textContent = `Hello, ${name}`;
    }
    None => log("no #greeting in the page"),
  }
}
```

An event handler is an arrow function, `button.on("click", (e) => { … })`, or a function of the module by its name, `button.on("click", clicked)`.

## Resources

A listener, a timer and a group are **resources**: each belongs to one variable, and the compiler releases it when that variable goes out of scope, however the block ends. A listener is removed, a timer cleared, a group releases everything added to it. Nothing keeps listening or ticking after its owner is gone, which is how most interfaces leak.

```apeiron build
fn tick(): void {
  log("tick");
}

export fn start(root: Element): Group {
  let group = Group.new();
  const timer = setInterval(Duration.ms(1000), () => tick());
  group.add(timer);
  const listener = root.on("click", (e) => e.stopPropagation());
  group.add(listener);
  return group;
}
```

`start` gives its group to its caller, which releases it when the view goes away: `group.release()` in TypeScript, or `using group = start(root)`. A resource can be given away once: returned, added to a group, or released with `release()`. Replacing the resource of a `let` variable releases the one it held, and a `Slot` of a group, `group.slot()`, holds one resource that arrow functions replace with `set`, as a search does to wait for the user to stop typing ([browser reference](../reference/browser.md)). The compiler refuses one kept by nothing, used after it was given away, or kept by an array or an arrow function, where nothing would release it ([E0245](../errors/E0245.md)).

In debug, the default of `perasc build` and Vite's dev server, a resource collected without being released is reported in the console with the file and line that made it.

## Arrow functions

An arrow function sees the variables around it, and changes those declared with `let`. Its body is a value, `(x) => x * 2`, or statements, `(e) => { … }`, which give a value by `return` when its type is written: `(x: i32): i32 => { … }`.

```apeiron build
export fn counter(button: Element, label: Element): Group {
  let group = Group.new();
  let count = 0;
  const show = () => {
    label.textContent = `${count} clicks`;
  };
  group.add(button.on("click", (_e) => {
    count += 1;
    show();
  }));
  show();
  return group;
}
```

Each call of `counter` keeps its own `count`: two buttons, two counters, as a component of a framework. So does each turn of a loop: the functions made in a `for` keep the number of their turn, as in JavaScript. In a managed module an arrow function is also a value: kept in a variable, passed to a function whose parameter has a function type, `(Event) => void`, returned, and called. A function of the module goes there by its name: `button.on("click", clicked)`.

Where nothing gives the types of its parameters, they are written: `const show = (n: i32) => …`. A function type is written wherever a type is, a field or an array's elements included, `rule.apply(1)` calling the one a field holds; an exported function does not take or give one ([E0238](../errors/E0238.md)). A resource of the function around it cannot be captured, since the arrow function may run after it was released; one made inside the arrow function is its own, released when it returns ([E0245](../errors/E0245.md)). In an owned module, an arrow function copies what it captures when it is made ([functions](functions.md#functions-as-values)).

## Calling JavaScript

Anything else, the rest of the DOM or an npm package, is declared in an `extern` block, with Peras types ([decision 0010](../decisions/0010-calling-javascript.md)):

```apeiron build
extern from "./chart.js" {
  type Chart;
  fn makeChart(canvas: CanvasElement): Chart;
  fn plot(self: Chart, values: Array<number>): i32;
  fn onPoint(self: Chart, f: (i32, number) => void): void;
  async fn load(url: String): Promise<Array<number>>;
}

fn picked(i: i32, value: number): void {
  log(`${i}: ${value}`);
}

export async fn show(canvas: CanvasElement): Promise<i32> {
  const chart = makeChart(canvas);
  chart.onPoint((i, value) => picked(i, value));
  return chart.plot(await load("/values.json"));
}
```

- `type Chart;` is a value JavaScript makes, which Peras only passes along.
- A function whose first parameter is `self` of such a type is a method: `chart.plot(values)` calls `plot` on the object JavaScript gave.
- A parameter of a function type, `(i32, number) => void`, takes an arrow function.

Peras checks every value JavaScript gives back against the type declared, in production too: what a function returns, what its promise gives, what JavaScript passes to a callback. A library that gives a string where `i32` is declared throws a `TypeError` that names the function, `peras: Chart.plot(…) returned the string "3" where its declaration says i32`, before any Peras code sees the value. A declaration that is wrong is found where it is wrong. A resource cannot be given to JavaScript, which would never release it ([E0247](../errors/E0247.md)).

The path is a file, `"./chart.js"`, or an npm package, `"date-fns"`, imported as JavaScript imports it: Vite resolves it, and `perasc build` keeps it as written.

## Time

A duration and an instant are numbers of milliseconds the checker keeps apart ([decision 0039](../decisions/0039-durations-and-instants.md)):

```apeiron build
export fn plan(): String {
  const start = Instant.now();
  const wait = Duration.seconds(1.5) + Duration.ms(250);
  const later = start + wait;
  return `${(later - start).toMs()} ms, ${Duration.minutes(90).toHours()} h`;
}
```

`Duration.ms(x)`, `Duration.seconds(x)`, `Duration.minutes(x)` and `Duration.hours(x)` make a duration, `d.toMs()`, `d.toSeconds()`, `d.toMinutes()` and `d.toHours()` read one; two durations add, a duration times or over a number is one, two durations divided give a number. `Instant.now()` reads the page's clock; two instants subtract into a duration, an instant moves by one. A number where a duration is meant is an error whose fix says the unit, `setTimeout(Duration.ms(300), …)`; two instants added are refused. A time costs a number: compiled, `Duration.ms(x)` is `x`. An owned module has durations but no clock.

A date of the calendar, `2026-12-24`, and the time a zone's clocks show are the package [`dates-peras`](../../../packages/dates-peras/README.md): the time of an `Instant` starts with the page, and knows no calendar.

## JSON

A structure or an enumeration of the module reads itself from a JSON text, and any value of one writes itself as one ([decision 0038](../decisions/0038-json.md)):

```apeiron build
struct Server {
  host: String,
  port: i32,
}

enum Theme {
  Light,
  Dark,
}

struct Settings {
  title: String,
  theme: Theme,
  servers: Array<Server>,
  proxy: Option<String>,
}

export fn describe(text: String): String {
  match (Settings.fromJson(text)) {
    Ok(s) => {
      return `${s.title}: ${s.servers.length} servers`;
    }
    Err(e) => {
      return `invalid: ${e}`;
    }
  }
}

export fn save(s: Settings): String {
  return s.toJson();
}
```

`T.fromJson(text)` gives a `Result<T, String>`. A text that is not JSON, or whose value is not a `T`, is an `Err` the program tests, which names where and what: `servers[0].port: expected an integer from -2147483648 to 2147483647, found "80"`. A missing field is an error unless it is an option; a number that does not fit its integer type is refused, never rounded. An enumeration is written as JSON writes one: a variant without data as its name, `"Dark"`; one with data as an object of one key, `{ "Circle": [2.5] }`. A map is an object, its keys read as their type, `{ "12": "y" }` into a `Map<i32, String>`, and the keys that are positive integers come first, in increasing order, as JavaScript orders an object's. A set is a list. A 64-bit integer is read only when a JSON number holds it exactly, up to 2⁵³ − 1; past it, write it as text. `NaN` and the infinities are written `null`, as JavaScript does.

JSON has no text for a function, an element of the page or a vector: a type that holds one has no `toJson` nor `fromJson` ([E0215](../errors/E0215.md)). A generic type is read as the one the call must give, `const page: Result<Page<i32>, String> = Page.fromJson(text);`.

The reader of each type is made once, the first time it is used: reading 100,000 records takes the time of `JSON.parse` followed by the fields checked by hand, `extern` or not. An owned module reads and writes JSON too, with the same `T.fromJson(text)` and `x.toJson()` ([decision 0067](../decisions/0067-json-in-owned-modules.md), j1w): a reader and a writer made for each type in WebAssembly, the same paths and messages; `u64` and enumerations with data are not read there yet ([E0900](../errors/E0900.md)). It is faster than `JSON.parse` and the object passed on large texts; on many small texts read one by one in Chromium, a managed module is faster still (finding F364).

## Not yet

- **More of the browser, typed**: forms, `requestAnimationFrame`, WebSockets and workers, until then declared in an `extern` block.
- **Generic `extern` functions**, default exports, and reading `.d.ts` files to propose `extern` blocks.
- **Arrays of resources**, and a request as a resource cancelled with its owner.
- **`async` arrow functions**, an arrow function that calls itself, and functions given to or by JavaScript through an export.
- **Options of options**, refused with [E0900](../errors/E0900.md): in JavaScript, `Some(None)` and `None` are both `undefined`.
