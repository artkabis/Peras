# Control flow

## `if` and `else`

The condition is a `bool`, in parentheses; the branches are blocks or single statements.

```peras build
export fn clamp(x: i32, low: i32, high: i32): i32 {
  if (x < low) {
    return low;
  } else if (x > high) {
    return high;
  }
  return x;
}
```

Peras has no ternary operator `a ? b : c`: an `if` says the same, and reads the same in every language.

## `while`

```peras build
export fn digits(n: i64): i32 {
  let count = 1;
  let rest = n / 10;
  while (rest != 0) {
    count++;
    rest = rest / 10;
  }
  return count;
}
```

## `for`

The three-part loop of C and JavaScript: an initialization, a condition, an update.

```peras build
export fn sum_to(n: i32): i64 {
  let total: i64 = 0;
  for (let i = 1; i <= n; i++) {
    total += i.toI64();
  }
  return total;
}
```

## `parallel for`

A counted loop whose turns do not see each other can run them on several threads at once ([decision 0007](../decisions/0007-threads-over-shared-memory.md)). Each turn may read anything the loop does not change, and write only the elements at its own index:

```peras build
export fn brighten(pixels: Array<i32>, out: inout Array<i32>, gain: i32): void {
  parallel for (let i = 0; i < pixels.length; i++) {
    out[i] = pixels[i] * gain;
  }
}
```

A turn may call a function that changes nothing: that makes or releases no string or array, writes no element and no module variable, and calls no function value, nor does any function it calls. And it may write a part of an array of its own: in a turn counted by `b`, `let band = xs.part(b, k)` is the elements `b * k` to `(b + 1) * k` of `xs`, which the turn reads and writes as `band[j]`; the parts of two turns never overlap ([decision 0031](../decisions/0031-useful-parallel-loops.md)). A frame splits so into bands of rows:

```peras build
fn shade(x: f64, y: f64): f64 {
  return (x * x + y * y).sqrt();
}

export fn draw(pixels: inout Array<f64>, width: i32, height: i32, bands: i32): void {
  const rows = height / bands;
  parallel for (let b = 0; b < bands; b++) {
    let band = pixels.part(b, rows * width);
    for (let r = 0; r < rows; r++) {
      for (let x = 0; x < width; x++) {
        band[r * width + x] = shade(x.toF64(), (b * rows + r).toF64());
      }
    }
  }
}
```

The compiler proves it: a turn that assigns a variable declared outside the loop, writes elsewhere than its index or its parts, reads at another index an array the loop writes, calls a function that changes something, makes or releases a string or an array, or leaves the loop with `break` or `return` is refused, with its reason ([E0241](../errors/E0241.md)). The results are then those of the loop run in order, bit for bit. Built with `--threads on`, the turns run on every core of a page that can share memory, and on one thread elsewhere: see [Peras and JavaScript](javascript.md#threads). Built without, the loop runs as any other. <span class="status compiled">compiled</span>

## `for…of`

Walks the elements of an array:

```peras build
export fn total(prices: Array<f64>): f64 {
  let sum = 0.0;
  for (const price of prices) {
    sum += price;
  }
  return sum;
}
```

The loop reads the length again at each turn. During the loop, the array cannot grow, shrink or be replaced ([E0207](../errors/E0207.md)); its elements can change.

### Places, keys and values

`xs.entries()` gives each element with its place, and a map its entries; the loop takes the pair apart, as in TypeScript ([decision 0094](../decisions/0094-chains-walks-and-pairs.md)). <span class="status compiled">compiled</span>

```peras build
export fn numbered(lines: Array<String>): Array<String> {
  let out: Array<String> = [];
  for (const [i, line] of lines.entries()) {
    out.push(`${i + 1}. ${line}`);
  }
  return out;
}

export fn cheapest(prices: Map<String, f64>): String {
  let best = "";
  let low = Infinity;
  for (const [name, price] of prices) {
    if (price < low) {
      low = price;
      best = name.copy();
    }
  }
  return best;
}

export fn total(prices: Map<String, f64>): f64 {
  let sum = 0.0;
  for (const price of prices.values()) {
    sum += price;
  }
  return sum;
}
```

Each name is its part of the pair, read where it is: nothing is copied, and the loop makes no array of the pairs, the keys or the values it walks. A part the loop does not need is left out, `[, price]`, or named `_`.

### `forEach`

`xs.forEach((x, i) => { … });` is that same loop: its body may change the variables around it, and its `return` goes on to the next element. On a map it takes the value, then the key, as in JavaScript. <span class="status compiled">compiled</span>

```peras build
export fn spent(amounts: Array<f64>): f64 {
  let total = 0.0;
  amounts.forEach((amount) => {
    if (amount < 0) {
      return;
    }
    total += amount;
  });
  return total;
}
```

`break` is refused there, as in JavaScript: a loop that stops before the end is a `for…of` ([E0117](../errors/E0117.md)).

## `break` and `continue`

`break` leaves the innermost loop, `continue` goes to its next turn (after the update of a `for`).

```peras build
export fn first_multiple(of: i32, above: i32): i32 {
  let n = above + 1;
  while (true) {
    if (n % of == 0) {
      break;
    }
    n++;
  }
  return n;
}
```

```peras build
export fn odd_sum(n: i32): i32 {
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (i % 2 == 0) {
      continue;
    }
    sum += i;
  }
  return sum;
}
```

## Increments and compound assignments

`x++`, `x--`, `+=`, `-=`, `*=`, `/=`, `%=` are statements, not expressions: `a = b++` does not exist, so the order of side effects is never in doubt.

Next: [structures](structures.md).
