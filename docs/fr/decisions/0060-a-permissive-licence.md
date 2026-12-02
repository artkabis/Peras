# 0060 : Une licence permissive pour le langage, des outils propriétaires pour étudier une application

_Original anglais : [../../en/decisions/0060-a-permissive-licence.md](../../en/decisions/0060-a-permissive-licence.md)._

_Statut : décidée par le propriétaire le 2026-12-02. Elle amende la [décision 0006](0006-licensing.md), dont le cœur ouvert était sous AGPL, et la [décision 0042](0042-queries.md), qui laissait propriétaires le serveur de langage et l’extension VS Code._

## Contexte

La décision 0006 a mis le compilateur, son runtime et ses plugins de build sous AGPL-3.0-or-later, avec une exception de runtime pour que les programmes compilés restent à leurs auteurs. Elle voulait qu’un Peras modifié ne soit jamais enfermé dans un produit. Le 2026-12-02, le propriétaire a dit que ce n’était pas l’intention : les conditions restrictives étaient prévues pour les outils qui étudient une application (son usage du processeur et de la mémoire, ce qu’elle gaspille, ses fuites), qui nourrissent ce que Peras apprend, jamais pour le langage. Le langage, son compilateur et les outils dont un développeur a besoin pour s’en servir doivent porter une licence aussi ouverte que possible, pour que Peras puisse être adopté.

Ce que le propriétaire a pesé ce jour-là, dans la conversation qui a mené ici :

- un copyleft fort est une raison que donnent certaines entreprises pour ne pas utiliser un outil du tout, même un compilateur ; les langages adoptés portent des licences permissives : Rust et ses crates `MIT OR Apache-2.0`, Zig MIT, TypeScript Apache-2.0 ;
- Zig est financé par une fondation qui vit de dons, dont beaucoup viennent d’entreprises dont les produits sont construits dessus ; une licence permissive est ce qui permet à ces produits d’exister ;
- le support d’un éditeur fait partie de l’adoption d’un langage, et un développeur s’attend à ce qu’il soit ouvert et gratuit.

La règle qui veut qu’une décision compare ses options par la mesure porte sur ce que fait le compilateur et sur ce qu’il coûte ; une licence revient au choix du propriétaire, et rien n’a été mesuré ici.

## Décision

1. **Le langage est sous `MIT OR Apache-2.0`**, au choix de qui l’utilise, comme Rust : le compilateur et ses crates, le runtime, les allocateurs et le chargeur JavaScript, les plugins de build (`vite-plugin-peras`, `vitest-peras`, `create-peras`), le site, la documentation et les bancs. Les textes sont dans [LICENSE-MIT](../../../LICENSE-MIT) et [LICENSE-APACHE](../../../LICENSE-APACHE). Apache-2.0 apporte une concession de brevets que MIT n’a pas ; MIT est la plus courte et compatible avec plus de licences.
2. **L’exception de runtime disparaît.** Sous une licence permissive, un programme compilé ne doit rien d’autre que la notice ; il ne reste rien qu’une exception puisse accorder. `RUNTIME-EXCEPTION.md` et sa traduction sont retirés.
3. **Les exemples restent sous 0BSD** : les copier ne demande rien, pas même la notice.
4. **Le support de l’éditeur fait partie du langage.** Une extension VS Code pour Peras est construite dans ce dépôt, sous la même licence, en interrogeant directement `perasc serve` (les requêtes de la [décision 0042](0042-queries.md)) : coloration, erreurs à la saisie, aide à l’optimisation, commandes du projet. Son protocole est une décision à part. Le serveur de langage et l’extension de `peras-tools` ne sont pas déplacés ici et ne sont plus le support d’éditeur de Peras.
5. **Les outils qui étudient une application restent propriétaires**, dans le dépôt privé `peras-tools` : l’analyse de ce qu’une application utilise et gaspille, de ses fuites, des parties que Peras pourrait remplacer. Ils utilisent Peras par ce qu’il publie, comme le disait la décision 0006. Les contrôles de fuites déjà présents dans Peras restent dans le langage : l’allocateur de débogage et `__perasHeap.checkLeaks()`.
6. **Les contributions sont sous la même licence**, telle que le projet la donne : qui ouvre une pull request la place sous `MIT OR Apache-2.0` (section 5 d’Apache-2.0). La concession au propriétaire que demandait la décision 0006, pour vendre Peras sous une licence commerciale, n’est plus nécessaire et est abandonnée.

## Qui pourrait s’y opposer

Chaque commit de ce dépôt au 2026-12-02 est du propriétaire ou a été écrit avec un assistant d’IA sous sa direction et validé par sa signature ; le travail d’aucun contributeur extérieur ne change de licence.

## À vérifier avec un juriste avant une première version

- Si et comment le droit d’auteur s’attache à du code écrit avec un assistant d’IA diffère encore selon les pays (décision 0006) ; sous une licence permissive cela compte moins, rien n’étant vendu, mais la notice nomme ses titulaires.
- Le nom « Peras » n’est protégé par aucune licence ; une marque, si on en veut une, est une démarche à part.

## Conséquences

- Les manifestes déclarent `MIT OR Apache-2.0` ; `examples/` restent en `0BSD`. Le README, le guide de contribution, la vue d’ensemble et le journal des changements le disent, en anglais et en français.
- Chaque dépendance du compilateur était déjà sous une licence compatible avec les deux (MIT, Apache-2.0, BSD, ISC, Unicode, Zlib) ; `cargo deny` les vérifie comme avant.
- Du code repris de Peras dans un produit fermé ne doit que la notice. C’est le prix de l’adoption, accepté.
