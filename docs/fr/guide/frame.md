# Des images qui n’allouent pas

_Version anglaise : [../../en/guide/frame.md](../../en/guide/frame.md)._

Une fonction appelée à chaque image, soixante fois par seconde, ne devrait créer ni tableau ni chaîne : dans un module possédé, chacun est un bloc de la mémoire WebAssembly, et un bloc pour lequel la mémoire n’a plus de place la fait grandir. Quand elle grandit, chaque vue que JavaScript en garde, les pixels du canvas compris, devient caduque. Marquée `@frame`, une fonction est prouvée par le compilateur ne rien créer ([décision 0081](../decisions/0081-the-frame-rule.md)).

## La règle

Une fonction `@frame` ne peut pas créer de bloc du tas (un tableau, une chaîne, une table, une copie, l’environnement d’une valeur de fonction), en agrandir un (`push`, `append`), appeler une valeur de fonction, ni appeler une fonction qui fait l’une de ces choses. Elle peut lire et écrire les tableaux qu’on lui donne, calculer sur des nombres et des vecteurs, boucler, et appeler les fonctions qui tiennent la même règle. Le compilateur refuse celle qui l’enfreint par [E0252](../errors/E0252.md), à son nom, et nomme la fonction à travers laquelle elle alloue :

```peras error E0252
fn grow(xs: inout Array<f32>): void {
  xs.push(1.0);
}

@frame
export fn step(xs: inout Array<f32>): void {
  grow(&xs);
}
```

Ce dont une image a besoin est créé une fois, avant les images, et donné comme tableau `inout` :

```peras build
@frame
export fn fade(pixels: inout Array<u8>, k: i32): void {
  for (let i = 0; i < pixels.length; i++) {
    pixels[i] = ((pixels[i].toI32() * k) >> 8).toU8();
  }
}
```

Une chaîne de `map` et de `filter` qui finit par un nombre ne crée aucun bloc non plus, là où elle est une seule boucle ([méthodes](../reference/methods.md#une-chaîne-est-une-seule-boucle)) :

```peras build
@frame
export fn brightest(pixels: Array<i32>, least: i32): i32 {
  return pixels
    .filter((p) => p > least)
    .map((p) => p * 3)
    .reduce((most, p) => most.max(p), 0);
}
```

## Depuis JavaScript

Un tableau donné à une fonction `@frame` est un `PerasArray`, créé une fois par `__perasHeap.array` et passé à chaque image sans copie. Un tableau JavaScript ordinaire est refusé par une `TypeError` qui nomme le paramètre, au lieu d’être copié dans la mémoire du module comme pour une fonction ordinaire : cette copie est l’allocation que la règle tient à l’écart.

`@frame` appartient aux modules possédés (`.peras`) : la mémoire d’un module géré est celle du ramasse-miettes, et l’attribut y est refusé ([E0243](../errors/E0243.md)). Tout autre attribut, ou `@frame` devant ce qui n’est pas une fonction, est refusé ([E0104](../errors/E0104.md)).

## Ce qu’elle donne, mesuré

Décision 0081 : les huit noyaux du jeu, marqués `@frame`, sont tous acceptés ; son module est le même et son chargeur a 3 594 octets de moins, les chemins de copie partis. Sur 18 000 images, trois vols de chaque construction, le travail des images est le même que sans la règle (1,033, dans les 0,088 dont diffèrent deux vols d’une même construction), et les noyaux n’ont jamais agrandi la mémoire : elle a grandi une fois, par des tableaux que la page a créés elle-même en JavaScript.
