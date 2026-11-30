# 0052 : Peras à côté de JavaScript : latence, mémoire dans la durée, fils

_Original anglais : [../../en/decisions/0052-beside-javascript.md](../../en/decisions/0052-beside-javascript.md)._

_Statut : protocole enregistré le 2026-11-30, avant toute mesure, comme le demande la règle du projet ; ses définitions testées sur une première version (constat M003). Demandée par le propriétaire le 2026-11-30, après la décision 0051 : où Peras est d’une vraie utilité sur le web à côté de JavaScript. Une étude, non un changement du compilateur : rien n’est installé, et les verdicts disent où un avantage est montré, où il ne l’est pas, et où il est indéterminé._

## Contexte

Ce que le dépôt a mesuré à côté de JavaScript, lu avant d’écrire ceci (constat M020). Le TypeScript des bancs est du JavaScript une fois que V8 l’exécute : « TypeScript » ci-dessous veut dire JavaScript dans V8.

- **La vitesse sur un fil dépend du travail.** Peras digère le flux de capteurs 2,01 à 2,27 fois plus vite que du JavaScript écrit pour la vitesse (décision 0015) et agrège des données 3 fois plus vite que du JavaScript idiomatique, mais à 0,28 à 0,35 de la vitesse du JavaScript écrit pour la vitesse (décision 0014). L’étang prend 0,934 du temps de JavaScript, le jardin 1,107, le grand livre 1,59, P2 1,89 (`bench/parallel`, décision 0046, `bench/frame/PARALLEL.md`) ; les décisions 0049 et 0051 ont trouvé peu à gagner encore sur P2.
- **Mémoire** : à 4 000 000 de lignes, le pic de Peras vaut 0,23 fois celui du JavaScript idiomatique, tandis que le JavaScript écrit pour la vitesse n’ajoute presque rien (décision 0014). Sur une heure, la mémoire de Peras reste à 832 Kio sous TLSF (`bench/arena/LONG.md`), sans JavaScript à côté.
- **Latence** : le 99e centile du flux à 100 000 lignes vaut 31,8 ms en Peras, 66,5 en JavaScript écrit pour la vitesse, 115,2 tel qu’écrit ; mais 1,74 fois sa médiane en Peras, 1,60 et 1,56 en JavaScript (décision 0015, H5 réfutée). Aucune mesure des images d’une scène qui alloue, ni des pauses du ramasse-miettes.
- **Fils**, quatre dans Chromium, face aux workers de JavaScript sur une mémoire partagée : le jardin 0,32 du temps de JavaScript sur un fil, ses workers 0,38 ; l’étang 0,417 contre 0,441 ; P2 0,654 contre 0,566 (`bench/parallel`, `bench/frame/PARALLEL.md`). À quatre fils seulement ; ni montée en charge, ni coût de démarrage des fils.

Ce que le compilateur et son chargeur permettent, lu pour ce protocole :

- **Un module owned n’a pas d’horloge** : `Instant.now()` n’existe que dans un module managed (`agents/today.md`). Chaque image est chronométrée par JavaScript autour d’un appel, dans chaque version de la même façon.
- **Une variable de module ne peut pas être un tableau** (décision 0023) : une scène dont l’état vit d’une image à l’autre le prend prêté, comme `__perasHeap.array("f64", n)` fait par JavaScript et passé `inout` à chaque appel, comme le jardin prend ses pixels.
- **Les fils d’un module sont `navigator.hardwareConcurrency` moins un workers, au plus 15** (`crates/perasc-codegen-wasm/src/lib.rs`, le chargeur), à côté du fil qui appelle : une page mesurée à k fils définit `navigator.hardwareConcurrency` à k avant que le module se charge.
- **Node rapporte les pauses du ramasse-miettes** à un `PerformanceObserver` d’entrées `gc` (`node:perf_hooks`) ; Chromium ne donne à une page aucune entrée de ce genre. Les pauses sont mesurées sous Node seulement.

## Les programmes et les versions

Chaque version d’un programme donne le même résultat que les autres avant que tout temps soit pris, vérifié à chaque série.

- **L1, les lucioles image par image** : le W2 de la décision 0043 (`bench/arena/frame.peras`), 10 000 lucioles sur une grille de 64 × 64, à chaque image la grille de tableaux construite de nouveau et les voisines de chaque luciole rassemblées dans un tableau, lues et oubliées : les temporaires qu’un ramasse-miettes doit reprendre. Écrit pour cette étude comme `frame(xs, ys)`, les positions prêtées d’une image à l’autre.
  - **A, JavaScript tel qu’écrit**, `bench/latency/fireflies.ts` : le même code, des tableaux de tableaux et un tableau de voisines par luciole.
  - **B, JavaScript écrit pour la vitesse**, `bench/latency/fireflies-fast.ts` : des tableaux typés, la grille par un tri par comptage dans un seul `Int32Array`, les voisines lues sur place, aucune allocation dans une image.
  - **C, Peras**, `bench/latency/fireflies.peras`, construit pour la production (`--allocator tlsf`).
- **L2, le flux de capteurs lot par lot** : le digest de la décision 0015, ses versions A (`examples/stream/src/digest.ts`), B (`bench/stream/digest-optimized.ts`) et C (`examples/stream/src/telemetry.peras`, `--allocator tlsf`), des lots de 10 000 lignes ; des chaînes, l’autre sorte de déchets.
- **T1 à T3, les fils** : le jardin (`bench/parallel/garden-rows.peras` face à `garden-rows.ts` sur des workers), l’étang (`pond-bands.peras` face à `pond-rows.ts`) et P2 (l’image de la décision 0047, comme `scripts/bench-frame-par.mjs` l’exécute), dans Chromium (`/opt/pw-browsers/chromium`), la page isolée entre origines, les workers de JavaScript et les fils de Peras partageant une mémoire, les deux sur le même nombre de fils.

Le TypeScript est transpilé par `typescript` en ES2022, comme le fait `scripts/bench-frame.mjs` : aucun paquet au-delà de ceux qu’a le projet (constat M004). Le script, `scripts/bench-vs-js.mjs`, avec un `--check` de petites tailles lancé avec chaque vérification du projet, est écrit avant la première mesure et commité avec ses programmes (constat M002).

## Ce qui est mesuré, enregistré maintenant

1. **Latence** (L1, L2), sous Node : chaque version dans un processus à elle, pour que les déchets d’une version ne soient pas ramassés dans le temps d’une autre, les processus dans un ordre qui alterne, cinq processus par version. Un processus exécute 120 images (L1) ou 20 lots (L2) pour chauffer, puis 3 600 images (une minute à 60 par seconde) ou 1 000 lots, chacun chronométré par `performance.now()`. Par version, réunis sur ses processus : la médiane, les 99e et 99,9e centiles et le maximum ; le 99e centile sur la médiane ; les images au-delà de deux fois la médiane de la version, et au-delà de 16,7 ms. Les pauses du ramasse-miettes : leur nombre, leur somme et la plus longue, d’après les entrées `gc`. L1 aussi dans Chromium, une page par version, les mêmes comptes sauf les pauses.
2. **Mémoire dans la durée** (L1), sous Node : chaque version dans un processus à elle, 216 000 images, une heure à 60 par seconde exécutée d’affilée, par tranches de 1 000. Après chaque tranche : son temps ; la mémoire résidente du processus et, pour A et B, le tas utilisé (`process.memoryUsage()`) ; pour C, la mémoire du module (`memory.buffer.byteLength`) et les blocs vivants après l’appel. La dérive, comme la mesure `bench/arena/LONG.md` : la mémoire résidente à la fin sur celle après la dixième tranche ; le temps médian des 10 dernières tranches sur celui des tranches 11 à 20.
3. **Fils** (T1 à T3), dans Chromium : chaque version à 1, 2 et 4 fils, 21 tours de chaque programme dans une page, les versions et les nombres de fils alternés tour par tour (constat M017) ; le temps par image, l’accélération sur la même version à un fil, le temps processeur de tous les fils sur le temps écoulé ; et le temps du chargement du module à la première image dessinée, fils démarrés, dans une page neuve, cinq pages par version.
4. **Octets livrés** : le JavaScript et le WebAssembly de chaque version, bruts et compressés.
5. **Facilité** : les lignes de chaque version, lignes vides et commentaires à part ; les notions qu’elle demande au-delà du JavaScript simple (tableaux typés, workers, mémoire partagée, `Atomics`, `inout`, `parallel for`, ses parts) ; les erreurs rencontrées en l’écrivant, avec leurs codes.
6. **Le bruit** (constat M042) : A et C exécutées chacune comme une seconde version sous un autre nom, dans leurs propres processus (L1, L2, mémoire) ou dans les mêmes tours (fils), A/A et C/C.

Chaque série consigne la machine, les versions de Node et de Chromium et le commit (constat M016).

## Les hypothèses et leurs critères, enregistrés maintenant

Un verdict tient, est réfuté, ou est indéterminé quand le contrôle sur lequel il repose sort de sa bande ou qu’une valeur n’a pu être mesurée (constat M001).

- **H1, des pires images plus courtes.** Sur L1 et sur L2, le 99e centile de C et son maximum valent au plus 0,90 de ceux de A et de B, sous Node. Repose sur A/A et C/C donnant 0,90 à 1,10 pour ces deux chiffres.
- **H2, des images plus régulières.** Sur L1 et sur L2, le 99e centile de C sur sa médiane vaut au plus celui de B. Repose sur les mêmes contrôles.
- **H3, aucune pause.** Sur L1, les images de C ne sont pas allongées par le ramasse-miettes : la somme des pauses pendant les images de C vaut au plus 1 % de leur temps, rapportée pour A et B à côté.
- **H4, moins de mémoire.** Sur L1, le pic de mémoire résidente de C vaut au plus 0,90 de celui de A ; face à B il est rapporté, non jugé.
- **H5, aucune dérive.** Sur 216 000 images, la mémoire résidente de C à la fin est à une page de 64 Kio, ou 1 %, près de sa mémoire après la dixième tranche, aucun bloc vivant après un appel, et sa dérive de temps vaut au plus celle de C/C plus 0,05.
- **H6, plus rapide sur des fils.** Sur au moins deux de T1 à T3, C à 4 fils prend au plus 0,95 du temps des workers de JavaScript à 4 fils, le contrôle C/C entre 0,95 et 1,05.
- **H7, une meilleure montée en charge.** Sur au moins deux de T1 à T3, l’accélération de C de 1 à 4 fils vaut au moins celle de JavaScript.
- **H8, un démarrage plus rapide.** Sur T1 à T3, le temps de C jusqu’à la première image à 4 fils vaut au plus celui de JavaScript.

Ce que les verdicts disent ensemble, dit maintenant : une hypothèse qui tient est un avantage de Peras sur JavaScript montré sur cette machine, pour ces programmes ; une hypothèse réfutée est un avantage qui n’est pas là ; si aucune ne tient, c’est dit simplement, comme la décision 0051 a dit qu’aucune option ne l’était. Aucune ne change le compilateur. Un constat est consigné pour chaque hypothèse réfutée là où les documents du dépôt l’affirment.

## Ce que ceci ne peut pas montrer, dit maintenant

Une machine et son processeur, Node et Chromium : Firefox et Safari, dont les ramasse-miettes diffèrent, ne sont pas exécutés. Les pauses du ramasse-miettes ne se voient que sous Node ; dans Chromium, seulement leur effet sur les images. Les programmes sont ceux du projet, choisis par ses auteurs ; le JavaScript écrit pour la vitesse est écrit par eux aussi, et un meilleur peut exister : B est montré en entier, pour qu’on puisse le battre. Une minute et une heure d’images exécutées d’affilée ne disent rien d’une page oisive entre deux images, où un ramasse-miettes peut travailler sans qu’on le voie. Le nombre de fils est fixé par `navigator.hardwareConcurrency`, que lit le chargeur ; une page qui ne laisse pas le fixer n’est pas mesurée.

## Enregistrement

_À venir : le script et les programmes, les séries, les verdicts._

Les définitions ont été testées avant que ceci soit enregistré (constat M003), sur un premier L1 de 600 images dans un processus Node, l’état de C prêté par deux `__perasHeap.array("f64", 10000)` : A et C donnent le même total, chaque image est chronométrée autour de son appel, les entrées `gc` arrivent pour A et aucune pour C, et les blocs vivants après les appels se lisent. Ses temps ne sont pas rapportés : cette série n’est pas la mesure.
