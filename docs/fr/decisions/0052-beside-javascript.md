# 0052 : Peras à côté de JavaScript : latence, mémoire dans la durée, fils

_Original anglais : [../../en/decisions/0052-beside-javascript.md](../../en/decisions/0052-beside-javascript.md)._

_Statut : **ouverte** : L3, la source de Mnémosyne, est mesurée ; L1, L2 et T1 à T3 ne le sont pas. Protocole enregistré le 2026-11-30, avant toute mesure, comme le demande la règle du projet ; ses définitions testées sur une première version (constat M003) ; une troisième scène de latence, L3, la source de Mnémosyne, ajoutée le même jour avant toute mesure. Demandée par le propriétaire le 2026-11-30, après la décision 0051 : où Peras est d’une vraie utilité sur le web à côté de JavaScript. Une étude, non un changement du compilateur : rien n’est installé, et les verdicts disent où un avantage est montré, où il ne l’est pas, et où il est indéterminé._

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

### Une scène ajoutée avant toute mesure : L3, la source de Mnémosyne (2026-11-30)

Demandée par le propriétaire le 2026-11-30 : une longue conversation avec un modèle, Gemini, Claude ou un autre, s’ouvre après des minutes de page blanche dans Chromium ; Peras permettrait-il à l’utilisateur d’agir plus tôt, en ne chargeant que ce que montre la fenêtre, ou en chargeant le reste avec plus d’intelligence. La cause dans une application donnée n’est pas connue ici (constat M001) : le modèle qui relit tout son contexte est le temps du serveur, et aucune page n’y change rien ; le transfert est celui du réseau ; ce qu’une page peut changer, c’est ce qu’elle fait de l’historique une fois qu’elle l’a. Cette scène mesure cette part, et elle seule. Enregistrée avant d’être construite, sous la grille de la décision 0054 ; le propriétaire a demandé qu’elle garde les références du projet et sa manière, la science en son cœur, et qu’elle montre par la beauté et la poésie sans rien ôter à la rigueur.

**L’image.** Sur les tablettes d’or des orphiques (la tablette de Petelia, IVe siècle av. J.-C., au British Museum), il est dit à l’âme de passer la première source qu’elle rencontre et de boire au lac de Mnémosyne, la mémoire, mère des Muses ; la première, des auteurs plus tardifs la nomment Léthé, l’oubli. Une conversation est une mémoire ; une page qui la tient tout entière à la fois s’y noie ; une page qui ne garde dans la lumière que ce que lit l’œil, et laisse le reste reposer dans le Léthé jusqu’à ce que le regard y revienne, est celle qui peut répondre. Peras est la limite posée sur l’illimité : ici, la fenêtre posée sur l’historique.

**La conversation.** Une conversation, la même pour chaque version, générée d’une graine par le hachage du jardin (`lowbias32`, Wellons, 2018) : des messages de paragraphes, de listes, de tableaux et de blocs de code, des longueurs qu’a une longue séance de travail ; à 500, 5 000 et 20 000 messages. Son texte est du Markdown d’un sous-ensemble de CommonMark (CommonMark Spec 0.31.2) énoncé dans la spécification de la scène : paragraphes, emphase, code en ligne, blocs de code, listes, tableaux. Chaque version fait d’un message le même HTML, octet pour octet, vérifié par un SHA-256 du HTML de chaque message avant que tout temps soit pris (G8).

**Les versions**, chacune changeant une chose par rapport à la précédente (constat M043) :

- **A, tout à la fois** : chaque message analysé et mis dans la page sur le fil principal, comme le fait une page écrite d’abord.
- **B, la page laisse le navigateur oublier** : A, avec `content-visibility: auto` sur chaque message (CSS Containment Module Level 2) : chaque message dans la page, ceux hors de vue ni mis en page ni peints.
- **C, une fenêtre sur la mémoire** : seuls les messages en vue et une marge d’un écran au-dessus et au-dessous sont dans la page ; chacun est analysé quand il entre ; le reste est une hauteur. JavaScript sur le fil principal.
- **D, la lecture mise à l’écart** : C, l’analyse faite dans un Web Worker en JavaScript, le HTML rendu.
- **E, la même lecture en Peras** : D, l’analyseur du worker un module Peras owned, construit pour la production.

C face à A et B mesure la fenêtre ; D face à C, le worker ; E face à D, le langage seul.

**Le même parcours pour chacune**, dans une page neuve isolée des autres origines, dans Chromium (`/opt/pw-browsers/chromium`) : ouvrir la conversation à son dernier message, comme s’ouvre une discussion ; taper un mot dans le champ ; défiler jusqu’au premier message en dix secondes et revenir. Mesuré par la page et par le Chrome DevTools Protocol, que Playwright atteint :

1. **le temps jusqu’à un champ utilisable** : du début de la navigation à la première image qui montre un caractère tapé dans le champ, le dernier message dessiné au-dessus ;
2. **les longues tâches du fil principal** (W3C Long Tasks API, une tâche de 50 ms ou plus) : leur nombre et leur somme, à l’ouverture et pendant le défilement ;
3. **le temps occupé du fil principal** : les `TaskDuration`, `ScriptDuration` et `LayoutDuration` de `Performance.getMetrics` ;
4. **les images en retard pendant le défilement** : les images dont l’intervalle dépasse 16,7 ms, par `requestAnimationFrame` ;
5. **la mémoire** : le tas JavaScript utilisé, la mémoire du module pour E, et les nœuds de la page.

**Ce que montre chaque image, une sonde chacune, et jamais un verdict** :

- l’historique est une colonne de tablettes ; celles qui sont dans la page sont éclairées, celles qui sont dans le Léthé sont une eau plus sombre, pour qu’on voie la fenêtre ;
- une lampe s’allume à l’instant où le champ est utilisable : son délai est la sonde 1 ;
- chaque longue tâche tombe dans la source comme une pierre, sa taille sa durée : la sonde 2 ;
- une bougie sous chaque version brûle comme le temps occupé de son fil principal, la bougie de l’observatoire : la sonde 3 ;
- la surface de l’eau tremble à chaque image en retard : la sonde 4 ;
- le niveau de la source est la mémoire tenue : la sonde 5.

Les chiffres sont sous chaque version, avec leurs intervalles ; la légende dit quelle image est quelle sonde. Les images sont tirées des chiffres de la série, après elle ; rien en elles n’est choisi pour plaire.

**Les mathématiques.** À côté de chaque chiffre à chaque taille, comment il grandit : pour chaque version et chaque sonde, l’exposant `k` de `t ≈ c · n^k` sur les trois tailles, par moindres carrés sur les logarithmes, avec son intervalle à 95 % par rééchantillonnage des tours. Une page qui tient tout devrait grandir à peu près linéairement, `k` près de 1 ; une fenêtre ne devrait pas grandir, `k` près de 0. Les tours, le contrôle A/A et le plus petit effet détectable suivent le C2 de la décision 0054 : au moins trois séries A/A de A, et assez de tours pour que la plus grande demi-largeur vaille au plus la moitié de la distance à chaque seuil.

**Les hypothèses, enregistrées maintenant**, numérotées après celles de 0052 :

- **H9, la fenêtre.** À 5 000 messages, le temps de C jusqu’à un champ utilisable vaut au plus 0,50 de celui de A, son intervalle sous 0,50 ; et l’intervalle de son exposant est sous 0,2, là où celui de A est au-dessus de 0,8.
- **H10, la lecture à l’écart.** Pendant le défilement à 5 000 messages, la somme des longues tâches de D vaut au plus 0,50 de celle de C.
- **H11, le langage.** Le temps de E pour analyser la conversation dans son worker vaut au plus 0,90 de celui de D ; le temps de E jusqu’à un champ utilisable et ses longues tâches sont rapportés face à ceux de D avec leurs intervalles, jugés seulement s’ils en sortent.
- **L’attente, dite maintenant pour qu’on puisse la trouver fausse** : l’essentiel du gain est attendu de C, la fenêtre, que tout langage peut écrire ; E ne devrait différer de D que par le temps du worker, que l’utilisateur n’attend pas. Si la mesure dit autre chose, l’enregistrement le dit.

**Ce qu’elle ne peut pas montrer, dit maintenant** : le temps du modèle lui-même pour lire un long contexte, sur le serveur, qui est souvent la plus grande part de l’attente ; le réseau ; la page de Gemini ou de tout autre produit, dont le code n’est pas le nôtre ; les formules, dont le moteur de rendu serait une dépendance ; Firefox et Safari, jusqu’au C5 de la décision 0054 ; la vraie machine d’un utilisateur. Une scène écrite par les auteurs du projet, chaque version montrée en entier pour qu’on puisse la battre.

**Construite par** `examples/mnemosyne/`, la page, et `scripts/bench-mnemosyne.mjs`, sa mesure, avec un `--check` exécuté dans la CI (décision 0054, C4) ; les deux commités avant la première série (G2).

#### La spécification visuelle de L3, choisie par le propriétaire (2026-11-30)

Avant que la page soit écrite, le propriétaire a choisi :

- **L’or et le noir des tablettes.** Une feuille d’or sur un fond noir, les deux seules matières : l’or des tablettes éclairées et des chiffres, le noir de la grotte et de l’eau du Léthé, et aucune troisième couleur que la flamme de la lampe. En jetons de couleur de la page, définis une fois ; le texte tracé en or sur noir à un contraste d’au moins 4,5 pour 1 (WCAG 2.2, critère 1.4.3), vérifié par un test de la page, pour que l’or reste une lecture et non seulement un ornement.
- **La vraie conversation, lisible quand elle est éclairée.** Une tablette éclairée porte le texte du message généré qu’elle figure, lisible ; une tablette dans le Léthé est une feuille plus sombre sans lettres. Dans A et B chaque tablette est éclairée, comme chaque message est dans la page ; dans C, D et E seulement la bande que tient la fenêtre.
- **Deux lieux.** Une page à elle, `examples/mnemosyne/`, où le visiteur fait le parcours sur sa machine ; et une troisième scène de l’observatoire (`examples/observatory`), qui rejoue les chiffres enregistrés par `scripts/bench-mnemosyne.mjs` et renvoie à la page.
- **L’exergue** : le passage des deux sources de la tablette de Petelia, en grec, avec une traduction du projet lui-même, pour qu’aucune traduction publiée ne soit reproduite.

**La règle qui empêche l’image de changer la mesure.** La page mesurée est la page nue de chaque version, un champ et son historique, sans grotte : une image dessinée à côté prendrait le fil principal que mesurent les sondes. La grotte est dessinée après, d’après les chiffres enregistrés de la série : chaque tablette éclairée aux instants où son message était dans la page, chaque pierre à l’instant et de la taille de sa longue tâche, la lampe allumée à l’instant mesuré, la bougie et l’eau d’après les chiffres. Le temps du rejeu est celui de la série, montré sur une échelle dessous, pour que l’image se lise face aux chiffres.

**Mouvement et accès.** Sous `prefers-reduced-motion`, l’eau ne tremble pas et les pierres ne tombent pas : chacune est montrée comme une marque sur l’échelle du temps. Chaque chiffre est écrit en texte sous sa grotte, pour que rien ne soit dit par l’image seule.

**Typographie.** Une police à empattements qui a le grec, sous licence libre et servie avec la page, choisie quand la page est écrite et nommée dans son enregistrement ; le code dans la police à chasse fixe qu’utilise déjà le site.

**L’exergue.** La tablette de Petelia, ses vers des deux sources, comme l’édite Bernabé, _Poetae Epici Graeci II, Orphicorum fragmenta_ (OF 476) ; le grec ci-dessous est donné de mémoire dans cette session, qui ne pouvait atteindre l’édition, et doit être collationné sur elle, vers par vers, avant que la page soit publiée :

> Εὑρήσεις δ᾽ Ἀΐδαο δόμων ἐπ᾽ ἀριστερὰ κρήνην,\
> πὰρ δ᾽ αὐτῆι λευκὴν ἑστηκυῖαν κυπάρισσον·\
> ταύτης τῆς κρήνης μηδὲ σχεδὸν ἐμπελάσειας.\
> εὑρήσεις δ᾽ ἑτέραν, τῆς Μνημοσύνης ἀπὸ λίμνης\
> ψυχρὸν ὕδωρ προρέον· φύλακες δ᾽ ἐπίπροσθεν ἔασιν.\
> εἰπεῖν· Γῆς παῖς εἰμι καὶ Οὐρανοῦ ἀστερόεντος.

> Tu trouveras, à gauche de la demeure d’Hadès, une source,\
> et près d’elle, debout, un cyprès blanc :\
> de cette source, ne t’approche pas même un peu.\
> Tu en trouveras une autre : du lac de Mémoire,\
> une eau froide qui s’écoule ; des gardiens se tiennent devant.\
> Dis : Je suis enfant de la Terre et du Ciel étoilé.

- **2026-11-30, étapes 1 et 2 de L3** : la conversation et le sous-ensemble de Markdown énoncés dans [la source de Mnémosyne](../mnemosyne.md), son analyseur écrit en TypeScript et en Peras, le même HTML octet pour octet sur 22 cas écrits à la main et 3 000 messages de la conversation, tenu par `examples/mnemosyne/test` et `examples/mnemosyne/e2e`.

- **2026-11-30, étape 3 de L3, et écarts avant toute mesure.** Les cinq versions sont écrites (`examples/mnemosyne/pages` : `all.ts` pour A et B, `window.ts` pour C, D et E, le HTML de D et E venu d’un worker, `worker-js.ts` et `worker-peras.ts`), et la mesure est `scripts/bench-mnemosyne.mjs`, son `--check` exécuté dans la CI. Écarts, chacun trouvé en essayant les définitions sur une première version (constat M003), avant la mesure :
  - **la remontée à 5 000 messages seulement**, la taille de H10 : à trois tailles, vingt secondes par parcours pour six versions et 21 tours font plus d’une heure et demie pour cette seule sonde ; l’ouverture est mesurée à chaque taille ;
  - **une image est en retard quand elle a été perdue**, son intervalle plus de 1,5 fois l’intervalle médian de la série : les 16,7 ms enregistrées comptaient la gigue de l’horloge d’affichage, des images de 16,8 ms, comme en retard ;
  - **un parcours de chaque version d’abord, écarté** : la première page d’un navigateur neuf payait son démarrage à froid, A à 478 ms là où la même page a pris ensuite 183 ;
  - **la touche est renvoyée jusqu’à ce que la page en ait pris une** : une envoyée quand la navigation commence, avant que le champ existe, était perdue ; le temps jusqu’à un champ utilisable est l’image qui suit à la fois la touche prise et l’historique peint ;
  - **chaque version reçoit la conversation comme des données**, un JSON chargé et analysé sur le fil principal, comme une page reçoit un historique ; D et E la postent ensuite à leur worker, une copie que paie le fil principal.

- **2026-12-01, la première série de la L3, fautive, et les écarts avant la seconde.** La série de 21 tours à `20743e4` est gardée avec sa faute dans [`bench/mnemosyne/flawed-2026-11-30/`](../../../bench/mnemosyne/flawed-2026-11-30/RESULTS.md) et n’est pas lue pour un verdict : le worker de E n’a jamais reçu la conversation (constats M051 et F315), et E a été chronométré sur une page vide, 58 nœuds à chaque taille. Avant la seconde série, au commit qui porte cette entrée :
  - le worker pose son écouteur avant d’attendre quoi que ce soit, l’analyseur attendu à l’intérieur, dans D comme dans E ;
  - **une sonde ajoutée, le message le plus récent lisible** : l’image qui suit l’arrivée de son HTML dans la page. D et E posent leur fenêtre avant que leur worker ait envoyé le moindre HTML, et le temps jusqu’au champ utilisable ne l’attend pas ; les deux temps sont donnés, et les métriques de l’ouverture (temps occupé, nœuds, tas) sont lues une fois les deux atteints ;
  - **la quantité de H11 n’avait pas de sonde**, le temps du worker pour analyser la conversation : elle est ajoutée, le temps passé dans `render` sur toute la conversation, à l’horloge du worker ;
  - un parcours dont la page ne montre jamais son message le plus récent, ou dont le worker ne finit jamais, fait échouer la série au lieu d’être chronométré ;
  - **dit maintenant, avant la seconde série** : dans la première, aucune version n’a eu de longue tâche pendant la remontée, et le rapport de H10 à la somme de C diviserait par zéro ; si la somme de C est encore nulle, H10 est « non montrée », quelle que soit celle de D.

- **2026-12-01, la seconde série de la L3, et les verdicts.** À `43c7c97`, [bench/mnemosyne/RESULTS.md](../../../bench/mnemosyne/RESULTS.md), les tours bruts à côté. **Un écart** : la série a été arrêtée pendant le tour 19 par un redémarrage du worker de la session ; les 18 tours complets sont gardés, l’ordre alternant neuf fois dans chaque sens, et le tour partiel laissé de côté. Chaque version montre son texte : C, D et E tiennent les mêmes 325 à 460 nœuds. A/A à 5 000 messages, A de nouveau contre A : 1,009 (0,983 à 1,028), une série A/A dans cette série ; le C2 de la décision 0054 en demande trois, donc un écart entre versions plus petit qu’environ 0,05 n’est pas lu.
  - **H9, non montrée, sur une clause sur trois.** À 5 000 messages, le temps de C jusqu’au champ utilisable vaut 0,132 de celui de A (0,125 à 0,138), bien sous 0,50 ; l’exposant de C vaut 0,172 (0,152 à 0,190), sous 0,2 ; celui de A vaut 0,812, son intervalle 0,776 à 0,824, pas entièrement au-dessus de 0,8 comme enregistré. Le gain de la fenêtre est montré bien des fois ; la clause sur la croissance de A ne l’est pas, de 0,024. À 20 000 messages, C prend 0,062 du temps de A, 182 ms contre 3 000.
  - **H10, non montrée**, comme dit avant la série : aucune version n’a eu de longue tâche pendant la remontée, la somme de C vaut 0 ms, et il n’y a rien à diviser par deux. Ce que la remontée montre à la place : B, qui laisse le navigateur sauter ce qui est hors de vue, perd 165 images (134 à 185) de la remontée et garde le fil principal occupé 19 972 ms de ses 20 s ; aucune autre version n’en perd.
  - **H11, non tenue.** Le worker de E analyse la conversation en 1,834 du temps de D (1,705 à 1,871) à 5 000 messages, 1,667 à 500 et 1,683 à 20 000 : l’analyseur en Peras, appelé une fois par message à travers la frontière du module, est plus lent que celui en JavaScript dans un worker ; où va ce temps, les copies de chaque texte à la frontière ou l’analyseur lui-même, n’est pas mesuré ici. L’utilisateur ne l’attend pas : le temps de E jusqu’au champ utilisable vaut 107 ms (105 à 115) contre 115 (107 à 117) pour D, le message le plus récent lisible à 120 contre 115, dans le bruit.
  - **Le pronostic a tenu** : le gain est celui de la fenêtre, qu’une page en JavaScript écrit aussi, et Peras ne change rien de ce que l’utilisateur voit dans cette scène. La scène le dit, et ne met pas les chiffres de Peras plus en avant que cela.

- **2026-12-01, la scène.** Construite à partir de ces tours comme troisième scène de [l’observatoire](../observatory.md), ses données dans `bench/mnemosyne/scene.json`, ses verdicts calculés par la page et testés contre ce registre. Le grec de l’épigraphe est encore donné de mémoire : la seule source atteinte, l’introduction de _The “Orphic” Gold Tablets and Greek Religion_ d’Edmonds (Cambridge, 2011), n’en imprime que l’anglais, qui suit les six vers dans le même ordre et le même sens ; l’édition de Bernabé n’a pas pu être lue depuis ce conteneur, et le grec est à vérifier sur elle avant que la page soit publiée hors du dépôt.

_À venir : un profil du worker de E, en retirant (la frontière seule, l’analyseur seul)._

Les définitions ont été testées avant que ceci soit enregistré (constat M003), sur un premier L1 de 600 images dans un processus Node, l’état de C prêté par deux `__perasHeap.array("f64", 10000)` : A et C donnent le même total, chaque image est chronométrée autour de son appel, les entrées `gc` arrivent pour A et aucune pour C, et les blocs vivants après les appels se lisent. Ses temps ne sont pas rapportés : cette série n’est pas la mesure.
