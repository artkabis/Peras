# Tableaux, chaînes et options

Les options, les tableaux et les chaînes sont compilés. Tableaux et chaînes vivent sur le tas, avec un seul propriétaire chacun : la page [mémoire](memory.md) en donne les règles.

## `Array<T>`

Une liste extensible de valeurs d’un même type, écrite `[a, b, c]`. Ses éléments vivent sur le tas, dans la mémoire du module. <span class="status compiled">compilé</span>

```peras build
export fn evens(n: i32): Array<i32> {
  let found: Array<i32> = [];
  for (let i = 0; i < n; i++) {
    if (i % 2 == 0) {
      found.push(i);
    }
  }
  return found;
}

export fn first(xs: Array<i32>): i32 {
  if (xs.length == 0) {
    return -1;
  }
  return xs[0];
}

export fn scale(xs: inout Array<f64>, k: f64): void {
  for (let i = 0; i < xs.length; i++) {
    xs[i] = xs[i] * k;
  }
}
```

| Membre       | Donne                                                         |
| ------------ | ------------------------------------------------------------- |
| `xs.length`  | le nombre d’éléments, un `i32`                                |
| `xs.push(x)` | ajoute `x` à la fin                                           |
| `xs.pop()`   | retire le dernier élément : `Option<T>`, `None` si vide       |
| `xs[i]`      | l’élément à l’indice `i`                                      |
| `xs[i] = v`  | le remplace ; `+=` et les autres, `++` et `--` marchent aussi |
| `xs.copy()`  | un nouveau tableau avec les mêmes éléments                    |

**Les indices sont vérifiés.** Un indice hors de `0` à `xs.length - 1` arrête le programme avec une `RangeError`, avant de toucher la mémoire. `push` fait de la place au besoin, en la doublant, si bien qu’ajouter des éléments un par un coûte un temps constant chacun, en moyenne.

Un tableau contient n’importe quel type : nombres, booléens, chaînes, tableaux, structures, options de nombres. Un tableau de structures garde un buffer par champ, ses colonnes : `points[i].x` lit un nombre dans la colonne `x`, et une boucle sur `x` seul ne touche rien d’autre. Un tableau de chaînes ou de tableaux les possède : le libérer les libère, et `copy()` les copie aussi. Deux limites restent : `pop()` sur un tableau de chaînes ou de tableaux, qui donnerait une option en contenant une, et `==` entre de tels tableaux.

```peras build
struct Point {
  x: f64;
  y: f64;
}

export fn centroid(points: Array<Point>): Point {
  let sx = 0.0;
  let sy = 0.0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  const n = points.length.toF64();
  return Point(sx / n, sy / n);
}

export fn shift(points: inout Array<Point>, dx: f64): void {
  for (let i = 0; i < points.length; i++) {
    points[i].x += dx;
  }
}
```

### Remplis d’un coup, et l’indice

Comme en JavaScript, `new Array(n).fill(value)` crée un tableau de `n` éléments, et `Array.from({ length: n }, (_, i) => …)` un tableau dont les éléments sont tirés de leur indice ; et la flèche donnée à `map`, `filter`, `find`, `findIndex`, `some` et `every` peut prendre l’indice après l’élément ([décision 0088](../decisions/0088-ranges-filled-arrays-and-the-index.md)). <span class="status compiled">compilé</span>

```peras build
export fn weighted(prices: Array<f64>): Array<f64> {
  return prices.map((price, rank) => price * (rank + 1).toF64());
}

export fn sieve(n: i32): Array<bool> {
  let prime = new Array(n).fill(true);
  for (let i = 2; i < n; i++) {
    if (prime[i]) for (let k = i * 2; k < n; k += i) prime[k] = false;
  }
  return prime;
}

export fn squares(n: i32): Array<i32> {
  return Array.from({ length: n }, (_, i) => i * i);
}
```

Chaque place contient une copie de la valeur : `new Array(3).fill(row)` donne trois lignes, là où JavaScript donne trois fois la même. Une longueur sous zéro arrête le programme. `new Array(n)` seul et `{ length: n }` ailleurs ne veulent rien dire, et sont refusés.

### Une file

`xs.shift()` retire le premier élément, `None` s’il n’y en a pas, et `xs.unshift(x)` en met un à cette place : un tableau est une file, comme en JavaScript ([décision 0089](../decisions/0089-a-queue.md)). <span class="status compiled">compilé</span>

```peras build
export fn reached(next: Array<Array<i32>>): i32 {
  let seen = new Array(next.length).fill(false);
  let queue = [0];
  let count = 0;
  while (queue.length > 0) {
    const at = queue.shift().unwrapOr(0);
    if (seen[at]) continue;
    seen[at] = true;
    count += 1;
    for (const n of next[at]) queue.push(n);
  }
  return count;
}
```

JavaScript déplace chaque élément à chaque `shift` d’un long tableau, ce que V8 fait des centaines de fois plus lentement au-delà de quelques dizaines de milliers d’éléments. Peras laisse la place vide et les déplace rarement : une file de 100 000 ne coûte pas plus qu’une file de 100. Dans un module géré, cela vaut pour une variable locale qui ne sert qu’à `push`, `shift` et `length` ; tout autre tableau a le `shift` du moteur.

### Un propriétaire par tableau

Un tableau a un seul propriétaire. `let ys = xs;`, un `return` ou un argument passé à un paramètre `sink` le **déplace** : `xs` ne peut plus servir ([E0204](../errors/E0204.md)) tant qu’il ne reçoit pas une nouvelle valeur. Pour garder les deux, déplace une copie, `xs.copy()`. Le compilateur libère chaque tableau quand la portée de son propriétaire se termine ; tu n’écris jamais `free`. Les règles sont sur la page [mémoire](memory.md).

### Un élément est une valeur

En TypeScript, `const p = points[i]` nomme l’objet que tient le tableau : modifier `p.x` modifie le tableau. En Peras, un élément est une valeur : `const p = points[i]` en lit une copie, et la modifier laisserait l’élément tel quel. Pour changer un élément, écris à travers lui, `points[i].x += 1.0` ; le compilateur refuse une modification d’une telle copie, et dit d’écrire dans l’élément ([E0205](../errors/E0205.md#une-copie-dun-élément)). Le `get` d’une table donne aussi une copie : lis, change, remets, `let list = m.get(k).unwrapOr([]); list.push(i); m.set(k, list);`.

```peras build
struct Point {
  x: f64;
  y: f64;
}

export fn shift(n: i32): f64 {
  let points: Array<Point> = [];
  for (let i = 0; i < n; i++) {
    points.push(Point(i.toF64(), 0.0));
  }
  for (let i = 0; i < points.length; i++) {
    points[i].x += 1.0;
  }
  return points[0].x;
}
```

```peras build
fn total(xs: sink Array<i32>): i32 {
  let sum = 0;
  for (const x of xs) {
    sum += x;
  }
  return sum;
}

export fn twice(): i32 {
  let xs = [1, 2, 3];
  const first = total(xs.copy());
  return first + total(xs);
}
```

### En JavaScript

Un tableau passe la frontière par copie : un tableau JavaScript entre, un nouveau tableau JavaScript sort. Un paramètre `inout` est recopié dans le tableau passé.

```ts
import { evens, scale } from "./numbers.peras";

evens(7); // [0, 2, 4, 6]
const xs = [1, 2, 3];
scale(xs, 2); // xs vaut maintenant [2, 4, 6]
```

TypeScript voit `number[]`, `bigint[]` pour `i64` et `boolean[]` pour `bool` ; un paramètre que la fonction ne fait que lire est `readonly number[]`.

## `String`

Du texte en UTF-8, écrit entre guillemets doubles avec les échappements habituels (`\n`, `\t`, `\"`, `\\`, `\u{1F600}`). Une chaîne vit sur le tas, comme un tableau, et suit les mêmes règles : un seul propriétaire, déplacée par l’affectation, libérée par le compilateur. <span class="status compiled">compilé</span>

```peras build
export fn greeting(name: String): String {
  return "Hello, " + name;
}

export fn is_empty(s: String): bool {
  return s.length == 0;
}

export fn repeat(s: String, n: i32): String {
  let out = "";
  for (let i = 0; i < n; i++) {
    out += s;
  }
  return out;
}
```

| Opération      | Donne                                  |
| -------------- | -------------------------------------- |
| `a + b`        | une nouvelle chaîne, `a` puis `b`      |
| `s += t`       | ajoute `t` à la fin de `s`, sur place  |
| `a == b`, `!=` | si les deux contiennent le même texte  |
| `s.length`     | le nombre d’**octets** en UTF-8        |
| `s.copy()`     | une nouvelle chaîne avec le même texte |

**`length` compte des octets**, comme en Rust et comme la mémoire qu’occupe la chaîne : `"é".length` vaut 2, un emoji 4. La `length` de JavaScript compte plutôt des unités UTF-16 ; les méthodes sur les caractères arrivent avec la [bibliothèque standard](../reference/roadmap.md#phase-3--une-bibliothèque-standard).

### Un texte et ses octets

`text.toUtf8()` donne les octets d’une chaîne en UTF-8, un `Array<u8>` à lui, et `bytes.toText()` la chaîne que des octets écrivent, ou `None` quand ils ne sont pas de l’UTF-8. Un caractère se teste par son nombre, comme le fait `charCodeAt` en JavaScript : `48` à `57` pour un chiffre. Les octets sont les mêmes dans les deux modes ([décision 0086](../decisions/0086-text-and-its-bytes.md)). <span class="status compiled">compilé</span>

```peras build
export fn digits(text: String): i32 {
  let count = 0;
  for (const b of text.toUtf8()) {
    if (b >= 48 && b <= 57) {
      count += 1;
    }
  }
  return count;
}

export fn upper(text: String): Option<String> {
  let bytes = text.toUtf8();
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] >= 97 && bytes[i] <= 122) {
      bytes[i] -= 32;
    }
  }
  return bytes.toText();
}
```

Prenez les octets une fois, avant la boucle : chaque appel relit tout le texte. Pour une partie d’adresse, `encodeURIComponent(text)` est celle de JavaScript, dans les deux modes ([décision 0087](../decisions/0087-bytes-read-in-managed-modules.md)).

### Les chaînes gabarits

Entre accents graves, `${…}` écrit une valeur dans le texte : une chaîne telle quelle, un nombre ou un booléen comme l’écrit `toString()`, donc comme le fait JavaScript. Toute expression y tient, un autre gabarit compris ; `` \` `` et `\${` écrivent les caractères eux-mêmes, et un gabarit peut s’étendre sur plusieurs lignes. <span class="status compiled">compilé</span>

```peras build
export fn label(name: String, count: i64, done: bool, ratio: f64): String {
  return `${name}: ${count} items, done ${done}, ${ratio * 100.0} %`;
}
```

Le compilateur mesure d’abord chaque morceau, puis les écrit dans un seul buffer : une allocation par gabarit, quel que soit le nombre de valeurs. Une structure, un tableau ou une option est refusé ([E0239](../errors/E0239.md)) : le programme dit lesquels de ses champs écrire, et comment. Un gabarit sans `${…}` est un littéral de chaîne ordinaire.

Un littéral est stocké une seule fois dans le module, et copié dans un nouveau buffer là où il sert. En JavaScript, une chaîne passe la frontière par copie, encodée et décodée en UTF-8 ; TypeScript voit `string`. Une fonction exportée ne peut pas prendre une chaîne `inout`, puisqu’une chaîne JavaScript ne change jamais.

Les caractères invisibles qui peuvent réordonner ce que vous lisez, l’attaque « Trojan Source », sont refusés dans le code source ([E0007](../errors/E0007.md)).

## `Option<T>`

Une valeur qui peut être absente : `Some(valeur)` ou `None`. Peras n’a pas de `null` : l’absence est dans le type, et le compilateur oblige à la traiter. <span class="status compiled">compilé</span>

```peras build
export fn half(n: i32): Option<i32> {
  if (n % 2 != 0) {
    return None;
  }
  return Some(n / 2);
}

export fn quarter(n: i32): Option<i32> {
  const h = half(n)?;
  return half(h);
}

export fn half_or(n: i32, fallback: i32): i32 {
  return half(n).unwrapOr(fallback);
}
```

| Méthode ou opérateur       | Donne                                                                |
| -------------------------- | -------------------------------------------------------------------- |
| `o.isSome()`, `o.isNone()` | si une valeur est présente                                           |
| `o.unwrapOr(secours)`      | la valeur, ou `secours`, évalué seulement quand il n’y en a pas      |
| `o?`                       | la valeur ; si elle est absente, la fonction renvoie `None` aussitôt |

`?` est permis dans une fonction qui renvoie une option. L’arithmétique vérifiée renvoie aussi une option : `a.checkedAdd(b)` vaut `None` en cas de dépassement, là où `a + b` reboucle.

```peras build
export fn total(a: i32, b: i32, c: i32): Option<i32> {
  const ab = a.checkedAdd(b)?;
  return ab.checkedAdd(c);
}
```

Une option contient n’importe quel type compilé, structure comprise. Elle ne coûte aucune allocation : c’est un `bool` suivi de la valeur. JavaScript voit la valeur, ou `undefined` :

```ts
import { half } from "./maths.peras";

half(10); // 5
half(7); // undefined
```

La déclaration TypeScript le dit : `half(n: number): number | undefined`.

> Les chaînes et les tableaux ont leurs méthodes, `split`, `slice`, `map`, `filter`, `reduce`, `sortBy` et d’autres : voir les [méthodes](../reference/methods.md) ; ce qui manque encore à un développeur venu de TypeScript est listé par `node scripts/gaps.mjs`, et le reste est dans la [feuille de route](../reference/roadmap.md).

Ensuite : [la mémoire](memory.md).

## `Map<K, V>` et `Set<T>`

Une table garde une valeur pour chaque clé, dans l’ordre où les clés ont été posées la première fois ; un ensemble garde les clés seules. Elles sont hachées avec SipHash-1-3 sous une clé que le chargeur tire pour chaque instance du module, pour que des clés choisies pour se heurter ne coûtent pas plus que les autres ([décision 0005](../decisions/0005-maps-and-sets.md)). <span class="status compiled">compilé</span>

```peras build
struct Stock {
  name: String;
  price: f64;
}

export fn index(text: String): Map<String, Array<i32>> {
  let at: Map<String, Array<i32>> = Map.new();
  let i = 0;
  for (const word of text.split(" ")) {
    let list = at.get(word).unwrapOr([]);
    list.push(i);
    at.set(word.copy(), list);
    i += 1;
  }
  return at;
}

export fn cheapest(stocks: Map<String, Stock>): String {
  let best = "";
  let low = Infinity;
  for (const [name, stock] of stocks) {
    if (stock.price < low) {
      low = stock.price;
      best = name.copy();
    }
  }
  return best;
}
```

Une table se crée avec `Map.new()`, ses types écrits sur sa variable. `m.set(k, v)` prend sa clé et sa valeur, comme `push` : une chaîne tenue ailleurs se donne en `word.copy()`.

| Méthode ou boucle                       | Donne                                                                                           |
| --------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `m.set(k, v)`, `s.add(k)`               | rien ; une clé posée de nouveau garde sa place                                                  |
| `m.get(k)`                              | `Some(valeur)`, une copie, ou `None`                                                            |
| `m.has(k)`                              | si la clé y est                                                                                 |
| `m.delete(k)`                           | si la clé y était, retirée désormais                                                            |
| `m.clear()`                             | rien ; retire toutes les clés                                                                   |
| `m.copy()`                              | une table à elle, clés et valeurs copiées                                                       |
| `m.size`                                | combien de clés, un `i32`                                                                       |
| `for (const [k, v] of m)`               | chaque entrée, sa clé et sa valeur, dans l’ordre ; sous un seul nom `e`, ce sont `e.0` et `e.1` |
| `for (const k of s)`                    | chaque clé d’un ensemble, dans l’ordre                                                          |
| `m.keys()`, `m.values()`, `m.entries()` | leur tableau, dans l’ordre ; une boucle ou une chaîne qui les parcourt n’en crée aucun          |
| `m.forEach((v, k) => { … })`            | la boucle sur ses entrées                                                                       |

- **Les clés** sont des entiers, des booléens ou des chaînes ; toute autre clé est refusée ([E0240](../errors/E0240.md)).
- **Les valeurs** sont de n’importe quel type : nombres, chaînes, tableaux, structures, options, énumérations, autres tables. La table les possède, et les libère quand une clé est posée de nouveau, retirée, vidée, ou la table libérée.
- **Partout** : une table peut être un champ de structure, un élément de tableau, le contenu d’une option ou la valeur d’une autre table ; elle est libérée et copiée avec ce qui la tient.
- **Dans une boucle**, les entrées sont prêtées : un corps qui change la table est refusé ([E0207](../errors/E0207.md)), comme pour un tableau.
- **`get` copie** une valeur qui tient des chaînes ou des tableaux, pour que la table garde la sienne. Une boucle qui lit une grande valeur avec `get` à chaque tour la copie à chaque fois ; `for…of` la prête au contraire.
- **En JavaScript**, une fonction exportée prend et rend une `Map` ou un `Set`, copiés dans l’ordre d’insertion : voir [Peras et JavaScript](javascript.md).
