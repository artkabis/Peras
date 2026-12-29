# Types

## Nombres

| Type  | Taille  | Intervalle                | État                                         |
| ----- | ------- | ------------------------- | -------------------------------------------- |
| `i8`  | 8 bits  | −128 à 127                | <span class="status compiled">compilé</span> |
| `i16` | 16 bits | −32 768 à 32 767          | <span class="status compiled">compilé</span> |
| `i32` | 32 bits | environ ±2,1 × 10⁹        | <span class="status compiled">compilé</span> |
| `i64` | 64 bits | environ ±9,2 × 10¹⁸       | <span class="status compiled">compilé</span> |
| `u8`  | 8 bits  | 0 à 255                   | <span class="status compiled">compilé</span> |
| `u16` | 16 bits | 0 à 65 535                | <span class="status compiled">compilé</span> |
| `u32` | 32 bits | 0 à environ 4,3 × 10⁹     | <span class="status compiled">compilé</span> |
| `u64` | 64 bits | 0 à environ 1,8 × 10¹⁹    | <span class="status compiled">compilé</span> |
| `f32` | 32 bits | IEEE 754 simple précision | <span class="status compiled">compilé</span> |
| `f64` | 64 bits | IEEE 754 double précision | <span class="status compiled">compilé</span> |

Les règles, les mêmes dans chaque backend :

- `+`, `-`, `*` sur les entiers arrêtent le programme sur un dépassement dans un build de debug, le défaut de `perasc build` et du serveur de développement de Vite, par une `RangeError` qui le dit, et rebouclent dans un build de production (`--allocator tlsf`), où vérifier coûterait du temps, comme en Rust ; `wrappingAdd`, `wrappingSub` et `wrappingMul` rebouclent exprès dans les deux, `checkedAdd` et les autres renvoient `None` à la place. Un compteur de boucle `i++` sous `i < borne` n’est pas vérifié : il ne peut pas dépasser ;
- la division et le reste entiers par zéro arrêtent le programme, comme `MIN / -1` ;
- les conversions de flottant vers entier arrondissent vers zéro et saturent ; NaN devient 0 ; entre entiers, `toU8()` et les autres gardent les bits de poids faible, comme le `as` de Rust ;
- à la frontière avec JavaScript, `i64` et `u64` sont des `BigInt` et les autres des nombres ; une valeur que JavaScript donne et que son type ne peut pas contenir est refusée par un build de débogage, son chemin nommé ([décision 0093](../decisions/0093-errors-no-longer-silent.md)), et enveloppée par un build de production, comme un tableau typé de ce type la range (300 donné comme `u8` vaut 44) ; un `u32` ou un `u64` revient positif ou nul ([décision 0024](../decisions/0024-integer-types.md)). Un `Array<u8>` est rangé un octet par élément, et un `PerasArray` de `u8`, `i8`, `i16`, `u16`, `u32` ou `u64` se voit comme son tableau typé ;
- aucune conversion d’une valeur n’est implicite ([E0210](../errors/E0210.md)) ; un littéral prend le type auquel il sert ([décision 0030](../decisions/0030-numeric-literals.md)).

### Littéraux

| Forme                       | Exemple                   | Type                                                     |
| --------------------------- | ------------------------- | -------------------------------------------------------- |
| décimal                     | `42`, `1_000_000`         | le type entier ou flottant du contexte, `i32` par défaut |
| hexadécimal, octal, binaire | `0xFF`, `0o755`, `0b1010` | idem                                                     |
| flottant                    | `3.14`, `1.5e-3`, `2e10`  | le type flottant du contexte, `f64` par défaut           |

Un littéral qui ne tient pas dans son type est une erreur ([E0212](../errors/E0212.md)).

## `bool`

`true` ou `false`. Les conditions doivent être des `bool` ([E0217](../errors/E0217.md)). <span class="status compiled">compilé</span>

## `void`

Le résultat d’une fonction qui ne renvoie rien. <span class="status compiled">compilé</span>

## Structures

`struct Nom { champ: Type; … }` : une valeur faite de champs nommés, construite avec `Nom(…)` et copiée par affectation. Voir [les structures](../guide/structures.md). <span class="status compiled">compilé</span>

## `Array<T>`

Une liste extensible de valeurs de type `T`, de n’importe quel type, écrite `[a, b]`. Voir [les collections](../guide/collections.md#arrayt). <span class="status compiled">compilé</span>

## `String`

Du texte en UTF-8, écrit `"…"` ; sa `length` compte des octets. Voir [les collections](../guide/collections.md#string). <span class="status compiled">compilé</span>

## `Option<T>`

`Some(valeur)` ou `None` : une valeur qui peut être absente. Peras n’a ni `null` ni `undefined` ; JavaScript voit une option vide comme `undefined`. <span class="status compiled">compilé</span>

## Tuples

`(i32, String)` : quelques valeurs de types fixes, sans noms de champs, écrites `(1, "a")` et lues avec `.0`, `.1`. Un tuple est une structure : gardé comme ses champs, il ne coûte rien. JavaScript voit un tableau, `[number, string]`. <span class="status compiled">compilé</span>

```peras build
fn minmax(xs: Array<i32>): (i32, i32) {
  let lo = xs[0];
  let hi = xs[0];
  for (const x of xs) {
    if (x < lo) {
      lo = x;
    }
    if (x > hi) {
      hi = x;
    }
  }
  return (lo, hi);
}

export fn spread(xs: Array<i32>): i32 {
  const range = minmax(xs);
  return range.1 - range.0;
}
```

## Alias de types

`type Meters = f64;` donne un autre nom à un type, interchangeable avec lui ; `type Grid<T> = Array<Array<T>>;` prend des paramètres de type. Un alias ne peut pas se contenir lui-même ([E0232](../errors/E0232.md)). <span class="status compiled">compilé</span>

```peras build
type Meters = f64;
type Grid<T> = Array<Array<T>>;

export fn cells(g: Grid<i32>, width: Meters): f64 {
  return g.length.toF64() * width;
}
```

Deux alias de `f64` se mélangent librement : c’est le même type. Une valeur qui ne doit pas se mélanger avec sa représentation, comme un `UserId` qui n’est pas un `OrderId`, est une structure, `struct UserId { value: i64; }` : gardée comme son champ, elle ne coûte rien à l’exécution.

## Des types qui ont leur page

- Les énumérations, et `Result<T, E>`, `Ok(valeur)` ou `Err(erreur)` : [énumérations et match](../guide/enums.md).
- `Map<K, V>` et `Set<T>` : [collections](../guide/collections.md#mapk-v-et-sett).
- Les types de fonctions, `(i32) => i32` : [les fonctions comme valeurs](../guide/functions.md#les-fonctions-comme-valeurs).
- `Rc<T>`, une valeur partagée par plusieurs détenteurs : [partager une valeur](../guide/memory.md#partager-une-valeur).
- Les paramètres de type, sur les fonctions, structures et énumérations : [génériques](../guide/generics.md) ; les méthodes et les interfaces : [méthodes et interfaces](../guide/methods.md).
- `f32x4`, `i32x4` et `f64x2` : [vecteurs écrits à la main](../guide/vectors.md).
- `Duration` et `Instant` : [le temps](../guide/managed.md#le-temps).

## Pas dans le langage

Les unions de TypeScript, `A | B`, s’écrivent comme une [énumération](../guide/enums.md), dont `match` vérifie les cas ; `null` et `undefined` comme une `Option<T>` ; `any`, `unknown` et `object` n’ont pas d’équivalent, une valeur venue de l’extérieur étant lue avec [`T.fromJson(texte)`](../guide/managed.md#json). [Venir de TypeScript](../guide/typescript.md) donne ce que chaque forme devient.
