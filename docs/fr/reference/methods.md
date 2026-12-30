# Méthodes intégrées

Chaque méthode que fournit le langage, par type. Cette page est vérifiée face au compilateur : une méthode absente d’ici, ou listée ici mais inconnue du compilateur, fait échouer les tests.

## Nombres

### Conversions

| Méthode                                   | Sur         | Donne                            | État                                         |
| ----------------------------------------- | ----------- | -------------------------------- | -------------------------------------------- |
| `toI32()`, `toI64()`                      | tout nombre | la valeur dans ce type entier    | <span class="status compiled">compilé</span> |
| `toF32()`, `toF64()`                      | tout nombre | la valeur dans ce type flottant  | <span class="status compiled">compilé</span> |
| `toI8()`, `toI16()`                       | tout nombre | la valeur dans ce type entier    | <span class="status checked">vérifié</span>  |
| `toU8()`, `toU16()`, `toU32()`, `toU64()` | tout nombre | la valeur dans ce type non signé | <span class="status checked">vérifié</span>  |

Depuis un flottant, les conversions arrondissent vers zéro et saturent ; entre entiers, elles gardent les bits de poids faible.

### Arithmétique

| Méthode                                              | Sur         | Donne                                                                                                          | État                                         |
| ---------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `abs()`                                              | tout nombre | la valeur absolue ; reboucle pour le plus petit entier                                                         | <span class="status compiled">compilé</span> |
| `wrappingAdd(b)`, `wrappingSub(b)`, `wrappingMul(b)` | entiers     | le résultat rebouclé, comme `+`, `-`, `*`                                                                      | <span class="status compiled">compilé</span> |
| `checkedAdd(b)`, `checkedSub(b)`, `checkedMul(b)`    | entiers     | `Some(résultat)`, ou `None` en cas de dépassement                                                              | <span class="status compiled">compilé</span> |
| `min(b)`, `max(b)`                                   | tout nombre | le plus petit, le plus grand ; `NaN` si l’un des deux l’est, et `-0` avant `0`, comme `Math.min` et `Math.max` | <span class="status compiled">compilé</span> |
| `clamp(lo, hi)`                                      | tout nombre | la valeur, relevée à `lo`, abaissée à `hi` ; `NaN` reste `NaN`                                                 | <span class="status compiled">compilé</span> |

```peras build
export fn wrapped(a: i32): i32 {
  return a.wrappingMul(3).abs();
}
```

### En texte

| Méthode      | Sur                  | Donne                                                                                                                     | État                                         |
| ------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `toString()` | nombres, et booléens | les chiffres décimaux, après `-` si négatif ; pour un flottant, sa forme la plus courte ; `true` ou `false`, une `String` | <span class="status compiled">compilé</span> |

Le texte est celui qu’écrit `String()` en JavaScript pour la même valeur. Un flottant reçoit le moins de chiffres qui se relisent en le même nombre : `0.1`, `0.30000000000000004`, en notation simple de `0.000001` jusqu’à `1e21`, avec un exposant au-delà (`1e-7`, `1e+21`), et `NaN`, `Infinity`, `-Infinity` ; les deux zéros donnent `0`. JavaScript n’a pas de `f32` : un `f32` reçoit le moins de chiffres qui se relisent en ce même `f32`, arrondis comme le fait `toPrecision`, donc `0.1` et non le `0.10000000149011612` du `f64` qu’il devient. Le runtime le demande à l’hôte, le chargeur, qui appelle `String()` lui-même : le texte est celui de JavaScript par construction, comme pour les fonctions de `Math`.

```peras build
export fn label(count: i64, done: bool): String {
  return count.toString() + " items, done: " + done.toString();
}
```

| Méthode      | Sur                                                  | Donne                                                  | Statut                                       |
| ------------ | ---------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------- |
| `toFixed(d)` | flottants, et entiers de 32 bits ou moins (`number`) | la valeur avec `d` décimales, de 0 à 100, une `String` | <span class="status compiled">compilé</span> |

`x.toFixed(2)` écrit ce qu’écrit le `toFixed` de JavaScript, dans les deux modes : la valeur exacte du flottant arrondie à `d` décimales, une égalité loin de zéro, donc `(2.5).toFixed(0)` vaut `"3"`, `(1.005).toFixed(2)` vaut `"1.00"` puisque `1.005` est un peu en dessous, et `(-0.0001).toFixed(2)` vaut `"-0.00"` ; à partir de `1e21`, le même texte que `toString()`. Hors de 0 à 100 décimales, elle lève une `RangeError`, comme celle de JavaScript. Un module managed appelle celle de JavaScript, sans rien ajouter à la page ; un module owned la demande à l’hôte, comme pour `toString()`, avec de la place pour 100 décimales au plus. Un `i64` est un `bigint` en JavaScript, qui n’a pas de `toFixed` : convertissez-le d’abord avec `toF64()`. Les autres formats, un séparateur de milliers ou une devise, passent par un bloc `extern` vers `Intl.NumberFormat`.

```peras build
export fn price(amount: f64, count: i32): String {
  return `${count} × ${amount.toFixed(2)} € = ${(amount * count.toF64()).toFixed(2)} €`;
}
```

### Flottants

| Méthode                                                       | Donne                                                                                                                                                           | État                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `sqrt()`                                                      | la racine carrée ; NaN en dessous de zéro                                                                                                                       | <span class="status compiled">compilé</span> |
| `floor()`, `ceil()`                                           | arrondi vers le bas, vers le haut                                                                                                                               | <span class="status compiled">compilé</span> |
| `trunc()`                                                     | sans ce qui suit la virgule, arrondi vers zéro                                                                                                                  | <span class="status compiled">compilé</span> |
| `sign()`                                                      | `1`, `-1`, ou la valeur elle-même quand elle est un zéro ou NaN ; d’un entier, `n.clamp(-1, 1)`                                                                 | <span class="status compiled">compilé</span> |
| `round()`                                                     | arrondi au plus proche, les moitiés vers le haut, comme `Math.round`                                                                                            | <span class="status compiled">compilé</span> |
| `roundEven()`                                                 | arrondi au plus proche, les moitiés au pair, comme un `Uint8ClampedArray` stocke un nombre ; une instruction dans un module owned (décision 0047, prototype f3) | <span class="status compiled">compilé</span> |
| `sin()`, `cos()`, `tan()`                                     | trigonométrie, en radians                                                                                                                                       | <span class="status compiled">compilé</span> |
| `asin()`, `acos()`, `atan()`                                  | l’angle dont elle est le sinus, le cosinus ou la tangente, en radians                                                                                           | <span class="status compiled">compilé</span> |
| `sinh()`, `cosh()`, `tanh()`, `asinh()`, `acosh()`, `atanh()` | les fonctions hyperboliques, et la valeur dont elle est la fonction                                                                                             | <span class="status compiled">compilé</span> |
| `exp()`, `log()`                                              | `e` à la puissance de la valeur, le logarithme naturel                                                                                                          | <span class="status compiled">compilé</span> |
| `log2()`, `log10()`, `cbrt()`                                 | le logarithme de base 2 et de base 10, la racine cubique                                                                                                        | <span class="status compiled">compilé</span> |
| `expm1()`, `log1p()`                                          | `exp(x) - 1` et `log(1 + x)`, exacts près de zéro                                                                                                               | <span class="status compiled">compilé</span> |
| `pow(b)`                                                      | la valeur à la puissance `b`                                                                                                                                    | <span class="status compiled">compilé</span> |
| `atan2(x)`                                                    | sur `y`, l’angle du point `(x, y)`, en radians                                                                                                                  | <span class="status compiled">compilé</span> |
| `hypot(b)`                                                    | `sqrt(a * a + b * b)`, le même dans les deux modes ; le `Math.hypot` de JavaScript peut différer au dernier chiffre                                             | <span class="status compiled">compilé</span> |
| `isNaN()`, `isFinite()`                                       | s’il est NaN ; s’il n’est ni NaN ni infini ; aussi écrits `Number.isNaN(x)` et `Number.isFinite(x)`                                                             | <span class="status compiled">compilé</span> |

Les constantes ne se déclarent pas, et peuvent être la valeur d’une `const` de module ([décision 0085](../decisions/0085-constants-and-seeded-random.md)) : `Infinity` et `NaN`, un `f32` là où il en faut un ; `Math.PI`, `E`, `LN2`, `LN10`, `LOG2E`, `LOG10E`, `SQRT2`, `SQRT1_2` ; `Number.EPSILON`, `MAX_VALUE`, `MIN_VALUE`, `MAX_SAFE_INTEGER`, `MIN_SAFE_INTEGER`. Les bornes d’un type entier n’ont pas de nom : `-2147483648` est le plus petit `i32`. Le hasard à graine est un paquet, [`random-peras`](../../../packages/random-peras/README.fr.md). Les dates du calendrier et les fuseaux horaires en sont un autre, [`dates-peras`](../../../packages/dates-peras/README.fr.md).

```peras build
const TAU: f64 = 2.0 * Math.PI;

export fn smallest(xs: Array<f64>): f64 {
  let low = Infinity;
  for (const x of xs) {
    low = Math.min(low, x);
  }
  return low;
}

export fn wave(t: f64): f64 {
  return Math.sin(TAU * t);
}
```

WebAssembly n’a pas d’instruction pour `round`, `exp`, `log`, la trigonométrie, `pow` et `atan2` : un module qui s’en sert les importe du `Math` de JavaScript, et ils donnent donc exactement ce que donne JavaScript. Un `f32` est calculé comme un `f64`, puis rearrondi.

## `Array<T>`

| Membre                            | Donne                                                                                                                                                                                                                                               | État                                         |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `length`                          | le nombre d’éléments, un `i32`                                                                                                                                                                                                                      | <span class="status compiled">compilé</span> |
| `push(x)`                         | ajoute `x` à la fin                                                                                                                                                                                                                                 | <span class="status compiled">compilé</span> |
| `pop()`                           | retire et donne le dernier élément, `None` si vide                                                                                                                                                                                                  | <span class="status compiled">compilé</span> |
| `shift()`                         | retire le premier élément : `Option<T>`, `None` si le tableau est vide ; les autres se déplacent rarement, donc une longue file ne coûte pas plus qu’une courte ; dans un module managed, là où le tableau ne sert qu’à `push`, `shift` et `length` | <span class="status compiled">compilé</span> |
| `unshift(x)`                      | ajoute `x` au début ; les autres se déplacent rarement, d’une place à chaque fois dans un module managed                                                                                                                                            | <span class="status compiled">compilé</span> |
| `copy()`                          | un nouveau tableau avec les mêmes éléments                                                                                                                                                                                                          | <span class="status compiled">compilé</span> |
| `toText()`                        | d’un `Array<u8>` : la chaîne que ses octets écrivent, `None` quand ils ne sont pas de l’UTF-8                                                                                                                                                       | <span class="status compiled">compilé</span> |
| `keys()`, `values()`, `entries()` | les rangs, les éléments, chaque rang avec son élément : un tableau, qu’une boucle ou une chaîne qui le parcourt ne crée pas                                                                                                                         | <span class="status compiled">compilé</span> |

### Ordre, morceaux et recherche

| Méthode             | Donne                                                                                                                                                                               | Statut                                       |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `slice(start, end)` | un nouveau tableau des éléments de `start` à `end` ; un négatif compte depuis la fin, au-delà est ramené dedans                                                                     | <span class="status compiled">compilé</span> |
| `part(i, k)`        | dans un tour de `parallel for` compté par `i`, les éléments `i * k` à `(i + 1) * k`, une vue que le tour lit et écrit ([décision 0031](../decisions/0031-useful-parallel-loops.md)) | <span class="status compiled">compilé</span> |
| `concat(other)`     | un nouveau tableau de ses éléments, puis de ceux de `other`                                                                                                                         | <span class="status compiled">compilé</span> |
| `reverse()`         | renverse les éléments, sur place : le tableau est un `let`                                                                                                                          | <span class="status compiled">compilé</span> |
| `sort()`            | trie des nombres par ordre croissant, sur place, comme les tableaux typés de JavaScript : -0 avant +0, NaN à la fin                                                                 | <span class="status compiled">compilé</span> |
| `includes(x)`       | si un élément est égal à `x` ; nombres, `NaN` compris, booléens et chaînes                                                                                                          | <span class="status compiled">compilé</span> |
| `indexOf(x)`        | l’indice du premier élément égal à `x`, ou `-1`                                                                                                                                     | <span class="status compiled">compilé</span> |

```peras build
export fn median(samples: Array<f64>): f64 {
  let sorted = samples.copy();
  sorted.sort();
  return sorted[sorted.length / 2];
}
```

`sort()` ordonne les nombres par leurs bits, un tri par base : son temps croît avec la longueur, non avec longueur × log(longueur), et un million de `f64` prennent environ 30 ms dans un navigateur. Il utilise une copie de travail du tableau, rendue avant de terminer.

### Avec une fonction fléchée

Chacune de ces méthodes prend une fonction fléchée, écrite sur place, `(x) => …`, et la compile comme le corps d’une boucle : aucune valeur de fonction, aucun appel à l’exécution. Ses paramètres prêtent les éléments, comme `for…of` : ils sont lus, jamais déplacés. <span class="status compiled">compilé</span>

| Méthode               | Donne                                                                                                                                                                                         | Statut                                       |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `map(f)`              | un nouveau tableau des `f(x)` de chaque élément ; la flèche de `map`, `filter`, `find`, `findIndex`, `some` et `every` peut aussi prendre l’indice, `(x, i) => …`                             | <span class="status compiled">compilé</span> |
| `filter(f)`           | un nouveau tableau des copies des éléments pour lesquels `f(x)` vaut `true` ; sur un tableau temporaire, comme `text.split(" ")`, le même tableau, gardé sur place sans copie                 | <span class="status compiled">compilé</span> |
| `reduce(f, start)`    | `f(acc, x)` replié sur les éléments, depuis `start`, de tout type : nombres, chaînes, tableaux, structures                                                                                    | <span class="status compiled">compilé</span> |
| `find(f)`             | une copie du premier élément pour lequel `f(x)` vaut `true`, ou `None`                                                                                                                        | <span class="status compiled">compilé</span> |
| `findIndex(f)`        | l’indice du premier élément pour lequel `f(x)` vaut `true`, ou `-1`                                                                                                                           | <span class="status compiled">compilé</span> |
| `some(f)`, `every(f)` | si `f(x)` vaut `true` pour un élément, pour tous ; s’arrête dès que c’est connu                                                                                                               | <span class="status compiled">compilé</span> |
| `forEach(f)`          | rien : comme instruction, la boucle sur les éléments, `(x) => { … }` ou `(x, i) => { … }`, dont le corps peut changer les variables autour d’elle ([guide](../guide/control-flow.md#foreach)) | <span class="status compiled">compilé</span> |

```peras build
export fn summary(xs: Array<i32>, words: Array<String>): i32 {
  const evens = xs.filter((x) => x % 2 == 0);
  const total = evens.map((x) => x * 10).reduce((acc, x) => acc + x, 0);
  const long = words.find((w) => w.length > 3).unwrapOr("");
  const line = words.reduce((acc, w) => acc + w + ",", "");
  let n = total + long.length + line.length + xs.findIndex((x) => x > 100);
  if (xs.some((x) => x < 0)) {
    n += 1;
  }
  return n;
}
```

### Une chaîne est une seule boucle

`xs.filter(f).map(g).reduce(h, 0)` ne crée aucun tableau entre ses étapes : le compilateur écrit la seule boucle qu’on écrirait à la main, dans les deux modes ([décision 0094](../decisions/0094-chains-walks-and-pairs.md)). Il le fait quand personne ne peut distinguer les deux :

- **chaque étape est calme** : elle ne change rien hors d’elle, finit toujours, et ne peut pas arrêter le programme, comme le peuvent un indice ou un entier divisé par une variable ; elle peut appeler une fonction du programme dont le corps est calme aussi ;
- **ce qui s’exécute entre deux éléments**, la dernière fonction ou le corps de la boucle, ne change rien de ce que la chaîne lit, n’attend rien, et n’appelle rien que le compilateur ne puisse lire, une valeur de fonction ou JavaScript.

Sinon chaque étape crée son tableau avant que la suivante commence, comme en JavaScript. Ce que le programme donne est le même dans les deux cas. Une chaîne qui finit par un nombre ne crée alors aucun bloc de mémoire, et une fonction marquée `@frame` peut en contenir une ([guide](../guide/frame.md)) :

```peras build
@frame
export fn energy(speeds: Array<f64>, least: f64): f64 {
  return speeds
    .filter((v) => v > least)
    .map((v) => v * v * 0.5)
    .reduce((sum, e) => sum + e, 0);
}
```

### Trier par une clé

| Méthode               | Donne                                                                                | Statut                                       |
| --------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------- |
| `sortBy(f)`           | trie les éléments par la clé `f(x)`, croissante, sur place : le tableau est un `let` | <span class="status compiled">compilé</span> |
| `sortByDescending(f)` | de même, décroissante                                                                | <span class="status compiled">compilé</span> |

```peras build
struct Order {
  id: i32,
  customer: String,
  amount: f64,
}

export fn largest(orders: Array<Order>, count: i32): Array<Order> {
  let sorted = orders.copy();
  sorted.sortByDescending((o) => o.amount);
  return sorted.slice(0, count);
}
```

- **La clé** est un entier de n’importe quel type, un `f32`, un `f64` (`number`) ou une `String`, calculée une fois par élément ([E0249](../errors/E0249.md)). Les nombres sont dans l’ordre de `sort()` : -0 avant +0, NaN à la fin. Les chaînes sont dans l’ordre de leurs points de code Unicode, le même dans les deux modes ; le `<` de JavaScript compare des unités UTF-16, qui ne diffèrent qu’entre les caractères au-delà de U+FFFF et ceux de U+E000 à U+FFFF.
- **Stable** : les éléments de clés égales gardent leur ordre, en décroissant aussi. `sortByDescending` renverse l’ordre des clés : NaN vient donc en premier.
- **Rapide** : les nombres sont triés par leurs bits, un tri par base qui emporte les indices des éléments, en un temps proportionnel à la longueur ; les chaînes par comparaison. Mesuré contre le `sort((a, b) => a.amount - b.amount)` de TypeScript ([résultats](../../../bench/sort/RESULTS.md)) : par un nombre, 3 à 7 fois plus rapide dès 10 000 éléments, dans les deux modes ; par une chaîne, aussi rapide dans un module managed, 1,1 à 1,4 fois dans un module owned.

En venant de TypeScript, chaque ligne du premier bloc s’écrit comme la même ligne du second :

```ts
xs.sort((a, b) => a.amount - b.amount);
xs.sort((a, b) => b.amount - a.amount);
xs.sort((a, b) => a.customer.localeCompare(b.customer));
const ys = xs.toSorted((a, b) => a.amount - b.amount);
xs.sort((a, b) => a.customer.localeCompare(b.customer) || a.amount - b.amount);
```

```peras build
struct Order {
  id: i32,
  customer: String,
  amount: f64,
}

export fn orders(xs: Array<Order>): Array<Order> {
  let sorted = xs.copy();
  sorted.sortBy((x) => x.amount);
  sorted.sortByDescending((x) => x.amount);
  // Par points de code, non selon les règles d’une langue.
  sorted.sortBy((x) => x.customer);
  let ys = sorted.copy();
  ys.sortBy((x) => x.amount);
  // Par client, puis par montant : la dernière clé d’abord, puisque chaque
  // tri garde l’ordre du précédent pour les clés égales.
  ys.sortBy((x) => x.amount);
  ys.sortBy((x) => x.customer);
  return ys;
}
```

Une fonction de comparaison, `sort((a, b) => …)`, n’est pas proposée : une clé dit la même chose dans la plupart des programmes, ne peut pas être incohérente, et laisse le tri comparer les nombres par leurs bits au lieu d’appeler une fonction à chaque comparaison. Trier selon les règles d’une langue, comme le fait `localeCompare`, passe par un bloc `extern` vers `Intl.Collator`.

## `String`

| Membre                                             | Donne                                                                                                                                                                            | État                                         |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `length`                                           | la longueur                                                                                                                                                                      | <span class="status compiled">compilé</span> |
| `copy()`                                           | une nouvelle chaîne avec le même texte                                                                                                                                           | <span class="status compiled">compilé</span> |
| `toUtf8()`                                         | ses octets en UTF-8, un `Array<u8>` à lui, les mêmes dans les deux modes                                                                                                         | <span class="status compiled">compilé</span> |
| `encodeURIComponent()`, ou `encodeURIComponent(s)` | celle de JavaScript : chaque octet sauf les lettres, les chiffres et `-_.!~*'()` écrit `%` et deux chiffres ; une moitié de paire de substitution donne `%EF%BF%BD`, sans erreur | <span class="status compiled">compilé</span> |

Les indices et les longueurs comptent les octets UTF-8, comme `length`. Un indice tombé au milieu d’un caractère recule à son début : une tranche est toujours un texte valide. Chaque méthode qui donne une chaîne en donne une nouvelle ; la chaîne sur laquelle on l’appelle ne change pas.

| Méthode                                       | Donne                                                                                                                                                                                                                               | Statut                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `indexOf(s)`                                  | l’indice en octets du premier `s`, ou `-1`                                                                                                                                                                                          | <span class="status compiled">compilé</span> |
| `includes(s)`, `startsWith(s)`, `endsWith(s)` | si `s` s’y trouve, au début, à la fin                                                                                                                                                                                               | <span class="status compiled">compilé</span> |
| `slice(start, end)`                           | les octets de `start` à `end` ; un négatif compte depuis la fin, au-delà des bornes est ramené dedans                                                                                                                               | <span class="status compiled">compilé</span> |
| `trim()`                                      | sans les espaces, tabulations et retours à la ligne aux deux bouts                                                                                                                                                                  | <span class="status compiled">compilé</span> |
| `toUpperCase()`, `toLowerCase()`              | les lettres ASCII en majuscules ou en minuscules ; les autres caractères inchangés                                                                                                                                                  | <span class="status compiled">compilé</span> |
| `repeat(n)`                                   | le texte `n` fois                                                                                                                                                                                                                   | <span class="status compiled">compilé</span> |
| `padStart(width, fill)`                       | `fill` répété devant le texte jusqu'à `width` (en octets dans un module owned, une coupe au milieu d'un caractère ramenée à son début ; en unités UTF-16 dans un module managed, comme JavaScript) ; `fill` est obligatoire (E0214) | <span class="status compiled">compilé</span> |
| `replace(from, to)`, `replaceAll(from, to)`   | le premier `from`, ou tous, remplacés par `to`, l’un et l’autre pris tels qu’ils sont écrits : ni expression régulière, ni `$&` ; un `from` vide se trouve avant chaque caractère, et à la fin                                      | <span class="status compiled">compilé</span> |
| `split(separator)`                            | les morceaux entre chaque séparateur, un `Array<String>` ; avec `""`, les caractères ; lus aussitôt, comme dans `text.split(" ").filter(…)`, les morceaux sont des vues du texte, pas des copies                                    | <span class="status compiled">compilé</span> |
| `parseI32()`, `parseI64()`                    | `Some(n)` quand le texte est un entier dans l’intervalle, sinon `None` ; voir plus bas                                                                                                                                              | <span class="status compiled">compilé</span> |
| `parseF64()`                                  | `Some(x)` quand le texte est un nombre décimal, sinon `None` ; voir plus bas                                                                                                                                                        | <span class="status compiled">compilé</span> |

```peras build
export fn tidy(line: String): String {
  const fields = line.split(",").map((f) => f.trim().toLowerCase());
  const named = fields.filter((f) => !f.startsWith("#"));
  return named.join(" ").replaceAll("  ", " ");
}
```

`parseI32()` et `parseI64()` sont strictes : le texte est un `+`, un `-` ou rien, puis des chiffres ASCII, et rien d’autre. Ni espace, ni `_`, ni `0x`, ni exposant ; une valeur hors de l’intervalle du type donne `None`, jamais un résultat tronqué. Appliquez `trim()` d’abord si le texte peut porter des espaces.

```peras build
export fn port(text: String): i32 {
  const n = text.trim().parseI32().unwrapOr(-1);
  return n.clamp(-1, 65535);
}
```

`parseF64()` suit la même règle : un signe ou rien, des chiffres avec au plus un point et au moins un chiffre, puis éventuellement `e` ou `E`, un signe ou rien, et des chiffres. Ni espace, ni `_`, ni `Infinity`, ni `NaN`. Le nombre est le `f64` le plus proche, celui que donne `Number` en JavaScript, bit pour bit ; une valeur trop grande donne un infini, trop petite un zéro.

```peras build
export fn cents(price: String): i64 {
  const euros = price.trim().parseF64().unwrapOr(0.0);
  return (euros * 100.0).round().toI64();
}
```

Sur un `Array<String>`, `join(separator)` donne ses chaînes avec `separator` entre chaque paire. <span class="status compiled">compilé</span>

## `Map<K, V>` et `Set<T>`

| Membre                                           | Donne                                                                                           | Statut                                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `Map.new()`, `Set.new()`                         | une table ou un ensemble vide                                                                   | <span class="status compiled">compilé</span> |
| `set(k, v)`, `add(k)`                            | rien ; la clé est prise                                                                         | <span class="status compiled">compilé</span> |
| `get(k)`                                         | `Option<V>`, une copie                                                                          | <span class="status compiled">compilé</span> |
| `has(k)`, `delete(k)`                            | `bool`                                                                                          | <span class="status compiled">compilé</span> |
| `clear()`                                        | rien                                                                                            | <span class="status compiled">compilé</span> |
| `copy()`                                         | une table à elle                                                                                | <span class="status compiled">compilé</span> |
| `size`                                           | `i32`                                                                                           | <span class="status compiled">compilé</span> |
| `keys()`, `values()`, et `entries()` d’une table | leur tableau, dans l’ordre d’insertion, qu’une boucle ou une chaîne qui le parcourt ne crée pas | <span class="status compiled">compilé</span> |
| `forEach(f)`                                     | rien : la boucle sur les entrées, `(valeur, clé) => { … }`                                      | <span class="status compiled">compilé</span> |

Les clés sont des entiers, des booléens ou des chaînes ([E0240](../errors/E0240.md)) ; les valeurs de n’importe quel type. `for (const [k, v] of m)` donne les entrées d’une table dans l’ordre d’insertion. Voir [le guide](../guide/collections.md#mapk-v-et-sett).

## `Option<T>`

| Méthode                | Donne                      | État                                         |
| ---------------------- | -------------------------- | -------------------------------------------- |
| `isSome()`, `isNone()` | si une valeur est présente | <span class="status compiled">compilé</span> |
| `unwrapOr(secours)`    | la valeur, ou `secours`    | <span class="status compiled">compilé</span> |

Le secours de `unwrapOr` n’est évalué que quand il n’y a pas de valeur, dans les deux modes, comme `??` ([décision 0028](../decisions/0028-options-and-moves.md)). Après `if (x.isNone())` dont le bloc sort, une `const` ou un paramètre `x` est sa valeur : voir [le guide](../guide/enums.md#les-options).

## `Result<T, E>`

| Méthode             | Donne                             | État                                         |
| ------------------- | --------------------------------- | -------------------------------------------- |
| `isOk()`, `isErr()` | la variante                       | <span class="status compiled">compilé</span> |
| `unwrapOr(secours)` | la valeur de l’`Ok`, ou `secours` | <span class="status compiled">compilé</span> |

## Structures

| Méthode  | Donne                                                                                         | État                                         |
| -------- | --------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `copy()` | une structure à soi : ses chaînes, tableaux, tables et ensembles refaits, dans les deux modes | <span class="status compiled">compilé</span> |

Une structure qui tient une ressource du navigateur, une valeur de JavaScript ou une fonction n’a pas de `copy()` : une ressource a un seul propriétaire.

```peras build
struct Item {
  name: String;
  tags: Array<String>;
}

export fn renamed(items: Map<String, Item>): Array<Item> {
  let out: Array<Item> = [];
  for (const e of items) {
    let item = e.1.copy();
    item.name += "!";
    out.push(item);
  }
  return out;
}
```

Un membre inconnu est refusé avec la liste de ceux qui existent ([E0215](../errors/E0215.md)). Ce que deviennent les méthodes de JavaScript, et les quelques-unes que Peras n’a pas encore, est dans [venir de TypeScript](../guide/typescript.md).
