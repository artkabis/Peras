# Valeurs et variables

## Variables

`let` déclare une variable modifiable, `const` une variable qui ne l’est pas. Le type vient de la valeur, ou s’écrit après deux-points.

```peras build
export fn area(width: f64, height: f64): f64 {
  const scale = 2.0;
  let total: f64 = width * height;
  total = total * scale;
  return total;
}
```

Peras est strict sur les noms, pour garder le code lisible :

- un nom n’est déclaré qu’une fois : ni deux fois dans un même bloc ([E0202](../errors/E0202.md)), ni dans un bloc intérieur, où il cacherait le premier ([E0201](../errors/E0201.md)) ;
- chaque variable est lue au moins une fois ([E0203](../errors/E0203.md)) ; préfixez son nom par `_` pour la garder volontairement ;
- une `const` n’est jamais réaffectée ([E0205](../errors/E0205.md)).

```peras error E0202
export fn twice(a: i32): i32 {
  let a = a * 2;
  return a;
}
```

## Constantes de module

Une `const` hors de toute fonction est une constante de module. Sa valeur est connue à la compilation : littéraux, autres constantes, opérateurs, tableaux, tuples, structures, options et variantes ([E0233](../errors/E0233.md)). Elle est écrite dans le code partout où elle sert : un tableau ou une chaîne constante est donc une nouvelle valeur à chaque usage. <span class="status compiled">compilé</span>

```peras build
const SIDE: i32 = 4;
const AREA: i32 = SIDE * SIDE;
const LABEL: String = "square";

export fn describe(): i32 {
  return AREA + LABEL.length;
}
```

## Variables de module

Un `let` hors de toute fonction est une variable de module : les fonctions du module la partagent, et elle garde sa valeur d’un appel à l’autre, aussi longtemps que vit l’instance du module ([décision 0023](../decisions/0023-module-variables.md)). Dans un module owned, sa valeur initiale est une constante, comme celle d’une constante de module ([E0233](../errors/E0233.md)) : elle est posée avant tout appel ; seuls les tableaux qu’elle tient sont créés au chargement du module. <span class="status compiled">compilé</span>

```peras build
const START: i32 = 10;

struct Point {
  x: i32;
  y: f64;
}

let count = START;
let origin = Point(0, 0.5);

export fn next(): i32 {
  count++;
  origin.x += count;
  return origin.x;
}
```

- Elle tient des nombres et des booléens, ou des structures, énumérations et options de ceux-ci ; ou un tableau de nombres ou de structures de nombres ([décision 0082](../decisions/0082-arrays-a-module-keeps.md)), créé une fois quand le module est instancié, avant tout appel. Les fonctions du module le lisent, l’écrivent, l’agrandissent et le prêtent `inout`, et une fonction `@frame` s’en sert sans allouer ([images](frame.md)), si bien qu’un module managed ne passe au module owned que des nombres :

```peras build
let slots: Array<f32> = [];

export fn reserve(n: i32): i32 {
  for (let i = 0; i < n; i++) {
    slots.push(0.0);
  }
  return slots.length;
}

@frame
export fn paint(slot: i32, v: f32): f32 {
  if (slot < slots.length) {
    slots[slot] = v;
    return slots[slot];
  }
  return -1.0;
}
```

- Le tableau d’une variable de module n’est jamais déplacé hors d’elle ([E0209](../errors/E0209.md)) ni remplacé par un autre (`pool = [1.0]`, [E0900](../errors/E0900.md)) : changez ses éléments, ajoutez-les par `push`, retirez-les par `pop`. Une variable qui tient une chaîne ou un tableau de chaînes est vérifiée mais pas encore compilée ([E0900](../errors/E0900.md)), pas plus qu’un nombre passé en `inout` ; une table ou un ensemble ne peut pas en être une, `Map.new()` n’étant pas une constante ([E0233](../errors/E0233.md)).
- Une `parallel for` ne peut ni en lire ni en écrire une : chaque thread en a sa propre copie ([E0241](../errors/E0241.md)).
- Deux pages, ou deux workers, chargent chacun leur propre instance du module, donc chacun a ses propres valeurs. Le `let` d’un module managed est un `let` JavaScript.
- Un module importé dans un worker de type module, même par un `import` statique, reçoit chaque message que la page envoie au worker pendant son chargement, dans l’ordre : son chargeur les garde et les donne aux écouteurs du worker une fois ajoutés ([décision 0058](../decisions/0058-a-module-in-a-worker.md)).

## Nombres

| Type                      | Valeurs                     |
| ------------------------- | --------------------------- |
| `i8`, `i16`, `i32`, `i64` | entiers signés              |
| `u8`, `u16`, `u32`, `u64` | entiers non signés          |
| `f32`, `f64`              | nombres à virgule flottante |

L’arithmétique entière arrête le programme sur un dépassement pendant que vous développez, dans un build de debug, le défaut, et reboucle dans un build de production, de la même façon dans chaque backend, comme en Rust ([types](../reference/types.md)) ; `wrappingAdd`, `wrappingSub` et `wrappingMul` rebouclent exprès. Une division par zéro arrête le programme (un _trap_) : elle ne renvoie jamais une valeur inventée.

Les littéraux prennent le type que demande leur contexte, `i32` et `f64` quand rien ne le fixe. Ils s’écrivent en hexadécimal, en binaire, avec des séparateurs et des exposants :

```peras build
export fn literals(): i64 {
  const mask: i64 = 0xFF_FF;
  const flags: i64 = 0b1010;
  const million: i64 = 1_000_000;
  return mask + flags + million;
}
```

```peras build
export fn tiny(): f64 {
  return 1.5e-3;
}
```

> Chaque type entier est compilé en WebAssembly, ceux sur 8 et 16 bits et les non signés aussi, comme `f32` et `f64` ([décision 0024](../decisions/0024-integer-types.md)).

## Les littéraux prennent le type auquel ils servent

Un littéral entier utilisé là où un flottant est attendu est ce flottant, comme en Swift et en Go ([décision 0030](../decisions/0030-numeric-literals.md)) : `2 * x`, `if (c < 0)`, `v = 1;`, `return 0;`, un argument. Un tableau littéral de nombres prend le type de ses éléments ensemble, un flottant si l’un en est un.

```peras build
export fn bounce(p: f64, v: f64): f64 {
  let x = p + v;
  if (x < 0) {
    x = -x;
  } else if (x > 1) {
    x = 2 - x;
  }
  const weights = [1, 0.5, 0];
  return x * 100 + weights[1];
}
```

## Aucune conversion implicite

Une variable ne change jamais de type en silence. Mélanger deux types de nombres est une erreur : on convertit explicitement, si bien qu’une perte de précision est toujours visible.

```peras error E0210
export fn mean(total: i32, count: i64): i64 {
  return total / count;
}
```

```peras build
export fn mean(total: i32, count: i64): i64 {
  return total.toI64() / count;
}
```

Convertir un flottant en entier arrondit vers zéro et sature : `(1e20).toI32()` vaut le plus grand `i32`, jamais une valeur indéfinie.

`/` sur deux entiers est une division entière, tronquée vers zéro, comme en Rust, Go et Swift : `5 / 2` vaut `2`, là où JavaScript donne `2.5`. Quand son quotient est utilisé là où un flottant est attendu, l’erreur montre la division, même derrière un `const`, et convertit ses opérandes à cet endroit, avant de diviser ([décision 0034](../decisions/0034-integer-division.md)) : convertir le quotient après le laisserait tronqué.

```peras error E0210
export fn steps(count: i32): f64 {
  let total = 0.0;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    total += t;
  }
  return total;
}
```

```peras build
export fn steps(count: i32): f64 {
  let total = 0.0;
  for (let i = 0; i < count; i++) {
    const t = i.toF64() / (count - 1).toF64();
    total += t;
  }
  return total;
}
```

`Math` s’écrit comme en JavaScript, dans les deux modes : `Math.sqrt(x)`, `Math.max(a, b)`, `Math.round(x)`, `Math.PI`, `Math.E` ; chacun est la méthode de son premier argument, `x.sqrt()`, `a.max(b)` ([décision 0035](../decisions/0035-math-as-javascript-writes-it.md)). `Math.round` arrondit un demi vers le haut, comme JavaScript. Sur un entier, déjà entier, `floor`, `round` et `ceil` sont refusés avec leur retrait pour correction ; sur une division entière, l’erreur montre la division et divise en flottants, pour que ce soit la fraction qui soit arrondie : `Math.round(200 / 3)` arrondirait 66, pas 66,67.

```peras build
export fn polar(x: f64, y: f64): f64 {
  return Math.atan2(y, x) * 180 / Math.PI + Math.sqrt(x * x + y * y);
}

export fn percent(done: i32, total: i32): f64 {
  return ((done * 100).toF64() / total.toF64()).round();
}
```

## Booléens

`bool` vaut `true` ou `false`, et une condition doit être un `bool` : Peras n’a pas de valeurs « truthy ».

```peras error E0217
export fn sign(n: i32): i32 {
  if (n) {
    return 1;
  }
  return 0;
}
```

```peras build
export fn sign(n: i32): i32 {
  if (n != 0) {
    return 1;
  }
  return 0;
}
```

`==` et `!=` comparent strictement, comme `===` et `!==` en JavaScript ; Peras n’a pas de `===` ([E0006](../errors/E0006.md)).

## Commentaires

```peras build
// Un commentaire de ligne.
/* Un commentaire de bloc,
   sur plusieurs lignes. */
export fn one(): i32 {
  return 1; // après du code, aussi
}
```

Ensuite : [les fonctions](functions.md).
