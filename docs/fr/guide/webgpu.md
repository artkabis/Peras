# Envoyer des données à WebGPU

_Version anglaise : [../../en/guide/webgpu.md](../../en/guide/webgpu.md)._

WebGPU ne lit ni la mémoire de JavaScript ni celle de WebAssembly : ce que le GPU dessine lui est copié, au moins une fois. Un tableau de nombres d’un module possédé est déjà rangé en mémoire comme le GPU l’attend, un `f32` après l’autre ; une ligne suffit donc à l’envoyer, en une copie et sans conversion. Peras n’ajoute rien pour cela, parce que tout ce qui a été essayé ajoutait du poids sans vitesse ([décision 0084](../decisions/0084-a-bridge-to-webgpu.md)).

## Une ligne par image

Le noyau déplace les particules, dans des tableaux que la page a faits une seule fois ([des images qui n’allouent pas](frame.md)) :

```peras build
@frame
export fn step(x: inout Array<f32>, vx: Array<f32>, dt: f32): void {
  for (let i = 0; i < x.length && i < vx.length; i++) {
    x[i] = x[i] + vx[i] * dt;
  }
}
```

La page prête ses tableaux au noyau, puis donne au GPU une vue de celui qui a changé :

```js
import { step, __perasHeap } from "./particles.peras";

const x = __perasHeap.array("f32", 65536);
const vx = __perasHeap.array("f32", 65536);

const adapter = await navigator.gpu.requestAdapter();
const device = await adapter.requestDevice();
const buffer = device.createBuffer({
  size: x.length * 4, // quatre octets par f32
  usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
});

function frame() {
  step(x, vx, 1 / 60);
  device.queue.writeBuffer(buffer, 0, x.view());
  // …encoder la passe qui dessine `buffer`, puis la soumettre…
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

`writeBuffer` prend sa copie avant de rendre la main : le noyau peut récrire le tableau aussitôt.

## Ce que le GPU attend

- **Le type** : `f32`, `i32` et `u32` sont ceux de WGSL, le langage du GPU. Il n’a pas de `f64` : gardez en `f32` ce qui est dessiné.
- **La taille** : `writeBuffer` écrit un multiple de quatre octets. Un tableau de `u8` dont la longueur n’en est pas un est fait un peu plus long.
- **La disposition** : un tableau de structures est tenu en colonnes, une par champ. Donnez à chaque champ son tableau et son tampon de sommets, comme ci-dessus, plutôt que de les entrelacer.

## Garder la vue

`x.view()` crée un petit objet à chaque appel. Une page qui veut moins de déchets le garde, et le refait quand il est périmé : la mémoire du module a grandi, ce qui détache son tampon, ou le tableau a changé de longueur.

```js
let view = x.view();

function send() {
  if (view.buffer.byteLength === 0 || view.length !== x.length) view = x.view();
  device.queue.writeBuffer(buffer, 0, view);
}
```

Un tableau remplacé par un autre de même longueur demande lui aussi une nouvelle vue, ce que ce test ne voit pas : reprenez `x.view()` là où la page fait ce changement.

## Ce que cela donne, mesuré

La décision 0084 a dessiné 65 536 particules depuis deux tampons écrits à chaque image. Une vue refaite chaque fois prend 0,410 ms par image dans la page et laisse 615 octets de déchets ; la vue gardée, 496 octets, environ 120 de moins. Son temps, 0,961 du premier (0,907 à 0,988), ne se distingue pas assez de l’écart entre deux mesures du même code (0,964 à 1,021) : gardez la vue pour les déchets, pas pour la vitesse. Mesuré dans Chromium avec un GPU émulé par le processeur ; ni un autre navigateur ni une vraie carte graphique n’ont été mesurés.
