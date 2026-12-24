# Modules

Un programme d’une certaine taille se découpe en fichiers. Un module owned (`.peras`) importe ce que d’autres modules owned exportent : des fonctions, des structures et des énumérations ([décision 0022](../decisions/0022-owned-modules.md)).

## Exporter et importer

`export` marque ce qu’un autre fichier peut importer. Ici `shapes.peras` exporte une structure, une énumération et deux fonctions, et garde `half` pour lui :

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

Un autre fichier les importe par leur nom, depuis le chemin du fichier, relatif à lui-même :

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

Les deux fichiers ont un `half` privé : un nom non exporté appartient au fichier.

- **Le chemin** commence par `./`, nomme un fichier `.peras`, extension comprise, et reste dans le dossier du fichier qui importe ou en dessous : `./shapes.peras`, `./lib/shapes.peras`. Un nom nu, `"geometry"`, est un paquet (plus bas).
- **Une structure ou une énumération importée** est celle du fichier qui la déclare. Importée deux fois, par deux fichiers, elle est un seul type.
- **Un nom se prend une fois.** Un nom importé que le fichier déclare aussi, ou importe d’un autre fichier, est refusé ([E0244](../errors/E0244.md)).

## Un build, un module

`perasc build main.peras` suit les imports. Chaque fichier atteint est compilé dans le même module WebAssembly, avec une seule mémoire et un seul allocateur :

- une valeur passée d’un fichier à l’autre n’est pas copiée, et la propriété est vérifiée d’un fichier à l’autre comme au sein d’un seul ;
- les optimisations du compilateur voient les fonctions de chaque fichier, et le moteur WebAssembly peut inliner un appel d’un fichier à l’autre comme au sein d’un seul ;
- JavaScript n’appelle que ce qu’exporte le fichier construit. Construit seul, `shapes.peras` exporte ses propres fonctions.
- Importer une structure ou une énumération importe ses méthodes, comme une classe apporte ses méthodes en TypeScript : après `import { Rect } from "./shapes.peras"`, `r.area()` et `Rect.square(3)` appellent celles que `shapes.peras` déclare dans son `impl Rect`. Un type qu’un fichier rencontre seulement dans la fonction d’un autre fichier, sans l’importer, apporte aussi ses méthodes. Un module managed n’en prend aucune : elles sont compilées dans le WebAssembly, pas exportées vers JavaScript ([décision 0059](../decisions/0059-generics-and-methods-across-files.md)).

## Les cycles sont refusés

Chaque fichier est vérifié contre ce qu’exportent les fichiers qu’il importe, donc ceux-ci sont vérifiés d’abord. Un fichier qui dépend de lui-même, directement ou par d’autres, est refusé, avec le chemin du cycle ([E0250](../errors/E0250.md)). Déplacez ce que les fichiers du cycle partagent dans un troisième fichier, que chacun d’eux importe.

## Paquets

Le code qu’un autre projet a écrit vient comme un paquet npm, installé par pnpm comme tout autre ([décision 0073](../decisions/0073-packages.md)) :

```sh
pnpm add geometry
```

Un fichier l’importe par son nom nu, pour son entrée, ou par son nom et un fichier qu’il liste :

```text
import { Vec2, distance } from "geometry";
import { Rect } from "geometry/shapes.peras";
```

- **Où il est trouvé.** Comme Node trouve un paquet : dans le `node_modules` du dossier du fichier qui importe, ou d’un dossier au-dessus, depuis le chemin réel du fichier. Un paquet qui en importe un autre trouve la version qu’il a demandée, par les liens de pnpm ; deux versions d’un paquet dans un build sont compilées côte à côte, comme deux types.
- **Ce qu’il expose** est ce que son `package.json` liste sous `"peras"` : une entrée, ou son entrée et d’autres fichiers.

  ```json
  {
    "name": "geometry",
    "version": "2.0.0",
    "peras": { ".": "./src/index.peras", "./shapes.peras": "./src/shapes.peras" },
    "files": ["src"]
  }
  ```

- **Un build, un module** toujours : les fichiers d’un paquet sont compilés dans le module du fichier qui les importe, comme ceux du projet.
- **Refusés**, avec ce qu’il faut faire ([E0244](../errors/E0244.md)) : un paquet non installé (`pnpm add` et son nom), un fichier que le paquet ne liste pas. Un paquet dont les fichiers ont changé sous la même version est refusé par pnpm lui-même, d’après l’intégrité que garde son fichier de verrou.
- **Pas encore** : un paquet qui exporte une fonction générique (les fonctions génériques ne passent pas encore d’un fichier à l’autre), et un module managed (`.apeiron`) qui importe un paquet de Peras, dont Vite résout les imports nus comme du JavaScript.

Un module géré importe un paquet de la même façon ([décision 0091](../decisions/0091-packages-in-managed-modules.md)). Les méthodes d’une structure ne passent qu’entre fichiers d’un même mode : un paquet fait pour les deux a donc deux moitiés, que son `package.json` nomme, `"peras": "./src/index.peras"` et `"apeiron": "./src/index.apeiron"`. L’import ne change pas, `from "geometry"` : chaque module prend la moitié de son mode, et un module géré prend la moitié possédée, ses fonctions seules, quand il n’y en a pas d’autre.

## Pas encore

- **Une structure ou une énumération générique** s’importe quand ses paramètres de type n’ont pas de contrainte, et elle est refaite pour chaque type où elle sert, avec ses méthodes, par le fichier qui la déclare : `Stack<i32>`, `Stack<String>`, `Stack<Array<f64>>` et `Stack<Stack<i32>>` fonctionnent, et `Stack<Point>` aussi quand `Point` est une structure ou une énumération du fichier qui importe : ce fichier la décrit par ses champs, et le fichier du générique fabrique l’instance pour une copie de celle-ci, la même valeur pour les deux ([décision 0059](../decisions/0059-generics-and-methods-across-files.md)). Une avec contrainte, `Box<T: Measured>`, et **les fonctions génériques** ne s’importent pas encore.
- **Renommer un import**, `import { a as b }`, n’existe pas.

## Outillage

- `perasc build --json` liste les fichiers dont le module est fait, sous `inputs`.
- Le plugin Vite les surveille : changer un fichier importé reconstruit ce qui l’importe.
- Une erreur dans un fichier importé s’affiche dans ce fichier.
- Un module managed (`.apeiron`) qui importe un module owned n’a besoin de rien de plus : ce module est construit avec les fichiers qu’il importe ([modules managed](managed.md)).
