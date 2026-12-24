# Décision 0090 : les dates et les fuseaux horaires

[English version](../../en/decisions/0090-dates-and-time-zones.md)

_Statut : atterrie le 2026-12-24, sur la parole du propriétaire : le paquet `dates-peras` (d1) et les fuseaux du moteur (z1), qui manquent cinq bornes de K3 à trois endroits (F392). Protocole enregistré le 2026-12-23, avant tout prototype et toute mesure ; mesuré le même jour. Cinquième et dernier point de l’inventaire de la phase 3 (idée I071), dans l’ordre retenu par le propriétaire ; il répond à ce que la [décision 0039](0039-durations-and-instants.md) avait laissé pour plus tard. Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression ; si rien ne l’est, la décision le dit et rien n’atterrit._

## Contexte

Ce que le compilateur répond aujourd’hui, interrogé le 2026-12-23 : `Date.now()` et `Date.parse(s)` donnent E0200, `new Date(ms)` donne E0104. `Duration` et `Instant` se construisent ; `Instant` est l’horloge de la page, qui part avec la page et ne connaît aucun calendrier. Aucun fichier Peras du dépôt ne contient de date ; son TypeScript lit `Date.now()` 15 fois et écrit `toISOString()` 8 fois.

Un développeur TypeScript a deux moyens :

- **`Date`**, un nombre de millisecondes avec le calendrier en méthodes. Ses pièges sont connus : les mois comptent à partir de 0, `"2026-12-23"` est lu en UTC et `"2026-12-23T00:00"` dans le fuseau de la machine, le 30 février devient le 2 mars sans un mot, un mois ajouté au 31 janvier tombe en mars, et seuls deux fuseaux peuvent être demandés, celui de la machine et UTC ;
- **`Temporal`**, le standard fait pour le remplacer : `PlainDate`, `PlainDateTime`, `ZonedDateTime`. Il est dans le Chromium de ce conteneur (158), et dans Node 24 derrière une option seulement.

Ce que le code permet, lu et essayé avant d’écrire ceci : un module possédé n’appelle pas JavaScript (E0242), il ne lit donc ni l’horloge ni les règles d’un fuseau ; un module géré appelle un fichier JavaScript par un bloc `extern`. Les méthodes d’une structure passent d’un fichier `.peras` à un module possédé, et d’un fichier `.apeiron` à un module géré, jamais du premier au second : un paquet qui sert aux deux contient sa source deux fois. Un paquet écrit en Peras n’ajoute rien au compilateur, comme `random-peras` ([décision 0085](0085-constants-and-seeded-random.md)).

## Les options

**Les dates.**

- **d0, aujourd’hui** : l’arithmétique du calendrier écrite à la main sur des entiers, aussi bien qu’elle peut l’être ; le plancher de la vitesse.
- **d1, un paquet, `dates-peras`, une date gardée en jours** : `PlainDate`, un seul `i32`, les jours depuis 1970, et `PlainDateTime`, une date et les millisecondes de sa journée. Les noms sont ceux de `Temporal`, les mois à partir de 1, lundi le jour 1 de la semaine. Une date qui n’existe pas donne `None` : `PlainDate.of(2026, 2, 30)`, `PlainDate.parse("2026-02-30")`. Un mois ajouté au 31 janvier donne le dernier jour de février, comme `Temporal`.
- **d2, le même paquet, une date gardée en année, mois et jour** : lire un champ ne coûte rien, ajouter des jours ou comparer coûte plus. Ce que le programme écrit est le même qu’avec d1.
- **d3, des types du compilateur**, avec les noms de d1 ou de d2. Le code serait celui du paquet, intégré sur place comme l’est celui du paquet, donc pas plus rapide ; construit seulement si d1 et d2 manquent tous deux K2 ou K5, son budget d’octets étant alors enregistré d’après un squelette, jamais deviné ici (M069).
- **Pas une option** : le `Date` de JavaScript dans le compilateur. Il apporterait ses pièges, et un module possédé ne peut pas l’appeler.

**Les fuseaux.**

- **z1, les règles du moteur** : dans la moitié gérée du paquet, un petit fichier JavaScript demande à `Intl.DateTimeFormat` le décalage d’un fuseau à un instant ; le paquet change un instant en date et heure du fuseau, et l’inverse. Une heure qui n’existe pas ou qui vient deux fois, au changement d’heure, est résolue comme `Temporal` le fait par défaut. Un module possédé reçoit le décalage, comme il reçoit la graine d’un hasard.
- **z2, les règles livrées avec le paquet** : les deux modes les auraient. Les règles compilées de cette machine font 646 395 octets avant toute compression, et elles changent plusieurs fois par an : une page devrait être reconstruite pour rester juste. Pas construite : la borne de K4 est de 3 Kio.

## Les programmes

- **D1**, des factures : 10⁵ dates lues d’un texte, `"2026-12-23"`, 30 jours ajoutés, les retards comptés, les totaux par mois.
- **D2**, un calendrier : les semaines de chaque mois de 400 ans, d’après le jour de la semaine du premier.
- **D3**, un journal : 10⁵ horodatages en millisecondes écrits comme `toISOString()` les écrit, puis relus.
- **D4**, des abonnements : 10⁵ dates déplacées de 1 à 24 mois, le dernier jour du mois gardé dans les bornes.
- **D5**, des réunions, en géré seulement : 10⁴ instants montrés dans trois fuseaux, puis rechangés en instants.

Chacun est écrit avec d1 et d2 dans les deux modes, avec d0 dans un module possédé (D1 à D4), et en TypeScript avec `Date`, comme un développeur l’écrit. Le TypeScript de D5 utilise `Intl`. Le temps de `Temporal` lui-même est montré à côté, dans Chromium et dans Node avec son option, et ne décide de rien : une page ne peut pas encore compter dessus.

## Les critères

Rapports de temps dans un même processus, 8 passages de 21 tours, chaque version rechargée à chaque passage en partant d’une autre (M061), intervalles à 95 %, constructions de production, en géré aussi (M084), un A/A à côté ; Node et Chromium. Une borne est tenue quand tout l’intervalle est dessous, manquée quand il est tout entier au-dessus, et « pas montrée » entre les deux.

- **K1, juste.** Chaque jour de l’an 1 à 9999 s’accorde avec `Date`, champs, jour de la semaine et texte, dans les deux sens. 10⁵ mois ajoutés s’accordent avec `Temporal`. 10⁵ instants de 1900 à 2100 dans 20 fuseaux, les heures autour de chaque changement d’heure comprises, s’accordent avec `Temporal` dans les deux sens. Une liste de textes faux est refusée, chacun.
- **K2, facile.** Les programmes ne prennent pas plus de lignes que ceux de TypeScript. Les cinq pièges de `Date` nommés plus haut sont écrits en Peras : aucun ne donne une date fausse sans une erreur ou un `None`.
- **K3, rapide.** Sur chacun de D1 à D4, au plus 1,10 du temps de d0 dans un module possédé, au plus 1,00 de celui de TypeScript dans un module possédé, et au plus 1,10 de celui de TypeScript dans un module géré. Sur D5, au plus 1,10 de celui de TypeScript.
- **K4, petit.** Un module qui utilise le paquet grossit d’au plus 3 Kio compressés par rapport à d0 (possédé) ou à TypeScript (géré), pour chaque programme. Un module qui importe une fonction ne porte pas les autres.
- **K5, mémoire.** Au plus 1,10 fois le pic de d0, ou une page de 64 Kio de plus (M037).
- **K6, aucune régression.** Le compilateur n’est pas changé : chaque module identique, `perasc` à l’octet près. Un bug du compilateur rencontré en chemin est son propre constat et sa propre correction.

**Le choix.** Entre d1 et d2, celle qui tient K1 à K6 ; si les deux les tiennent, celle dont les temps, multipliés sur D1 à D4 dans les deux modes, sont les plus bas ; une différence dans la marge de l’A/A donne d1, dont la date est un seul nombre. z1 si elle tient K1 et K3 sur D5 ; sinon les dates atterrissent seules, et les fuseaux restent ouverts.

## Ce qui a été construit, et ce qui change avant la mesure (2026-12-23)

- **Deux coûts du compilateur sont passés d’abord**, chacun son propre constat et sa propre correction, mesurés à part : un module géré prenait les octets d’un texte court dix fois plus lentement que possible (F381, addendum de la [décision 0087](0087-bytes-read-in-managed-modules.md)), et un module possédé livrait les fonctions qu’il n’appelle jamais (F391), sans quoi la seconde ligne de K4 était manquée : D2 prenait 7 641 octets compressés, et en prend 1 194. Un troisième est ouvert : les méthodes d’un type reçu à travers un second fichier géré ne sont pas trouvées (F390) ; les fuseaux sont donc dans le même fichier que les dates.
- **d1 avant et après le compte de ses divisions** : un coup d’œil donnait 1,35 de d0 sur D2 et 1,24 sur D4 ; le jour n’est plus comparé à la longueur du mois qu’après le 28. Ce qui est mesuré plus bas est cette version, pour d1 comme pour d2.
- **d2 se lit comme `Temporal`**, `date.month`, et d1 par une méthode, `date.month()` : les deux programmes diffèrent de cela.

## La mesure : ce que dit la règle (2026-12-23)

[`bench/dates/RESULTS.md`](../../../bench/dates/RESULTS.md), à `e052d2d`, 8 passages de 21 tours, un processeur, Node et Chromium : aucune affirmation publique (G10).

|                          | D1, factures          | D2, calendrier        | D3, journal           | D4, abonnements       |
| ------------------------ | --------------------- | --------------------- | --------------------- | --------------------- |
| d1 / d0, possédé         | 1,003 (1,000 à 1,009) | 1,225 (1,220 à 1,231) | 1,106 (1,104 à 1,110) | 1,079 (1,077 à 1,082) |
| le même, Chromium        | 0,999 (0,991 à 1,006) | 1,155 (1,153 à 1,163) | 1,122 (1,121 à 1,125) | 1,046 (1,044 à 1,048) |
| d1 / TypeScript, possédé | 0,216 (0,211 à 0,224) | 0,049 (0,048 à 0,049) | 0,811 (0,808 à 0,813) | 0,062 (0,061 à 0,063) |
| le même, Chromium        | 0,307 (0,302 à 0,312) | 0,029 (0,029 à 0,029) | 0,838 (0,836 à 0,840) | 0,060 (0,060 à 0,060) |
| d1 / TypeScript, géré    | 1,065 (1,035 à 1,095) | 0,144 (0,142 à 0,146) | 0,760 (0,756 à 0,772) | 0,266 (0,263 à 0,269) |
| le même, Chromium        | 1,131 (1,119 à 1,140) | 0,082 (0,081 à 0,082) | 0,835 (0,831 à 0,840) | 0,234 (0,233 à 0,234) |
| d2 / d1, possédé         | 1,046 (1,042 à 1,050) | 0,987 (0,984 à 0,992) | 1,017 (1,014 à 1,018) | 1,518 (1,515 à 1,522) |

- **K1, juste : tenu** par d1, d2 et z1, dans les quatre constructions : chaque jour des années 1 à 9999, 10⁵ mois ajoutés, 10⁵ horodatages, chaque texte faux refusé ; 256 880 heures de 20 fuseaux comme `Temporal`, dans les deux sens, autour de chaque changement d’heure.
- **K2, facile : tenu par d1.** 16, 11, 8, 9 et 17 lignes, là où TypeScript en prend 17, 12, 8, 14 et 38. Les cinq pièges : un mois 0 donne `None` ; un texte sans décalage n’est pas un instant, `parseInstant` donne `None` ; le 30 février donne `None` ; un mois après le 31 janvier est la fin de février ; un fuseau est demandé par son nom, un inconnu donne `None`. **d2 en laisse un** : ses trois champs peuvent être écrits à la main, `PlainDate(2026, 2, 30)`, une date qui n’existe pas et n’en dit rien ; un nombre de jours est toujours une date.
- **K3, rapide : manqué par d1, cinq bornes sur 26, à trois endroits.** Sur D2, 1,225 et 1,155 de d0 ; sur D3, 1,106 et 1,122 ; et D1 géré dans Chromium, 1,131 du temps de TypeScript, 1,065 dans Node. Toutes les autres bornes sont tenues, dont toutes celles face à TypeScript dans un module possédé, et D5 : z1 à 0,334 (0,327 à 0,337) dans Node et 0,403 (0,401 à 0,405) dans Chromium. L’écart de D2 est le prix de K1 : les vérifications de `PlainDate.of` retirées, d1 prenait le temps de d0, lors d’un coup d’œil ; d0 ne refuse jamais une date, et la borne demandait les deux à la fois. Il fait environ 1,5 ns par date. **d2 en manque sept**, D4 surtout, 1,642 et 1,647 de d0, et en laisse une pas montrée.
- **K4, petit : tenu.** 135 à 744 octets de plus que d0, 1 287 à 2 440 de plus que TypeScript.
- **K5, mémoire : tenu**, 29 pages chacun.
- **K6, aucune régression : tenu** tel qu’enregistré ; les deux corrections du compilateur ci-dessus ne sont pas de cette décision.

`Temporal`, à côté : 2,3 à 11 fois le temps de `Date` sur D1 à D4 ; sur D5, 0,282 dans Chromium, plus rapide que z1, et 19 dans Node, derrière son option.

**La règle seule ne fait rien atterrir** : d1 manque K3. d3 n’est pas construite non plus, puisque ni K2 ni K5 n’a manqué, et que son code serait le même. Des deux, d1 avec z1 est la meilleure : les temps de d2, multipliés sur D1 à D4 dans les deux modes dans Node, font 2,42 fois ceux de d1, elle est plus grosse, et elle laisse un piège. Accepter les écarts de d1 est la parole du propriétaire.

## La parole du propriétaire, et l’atterrissage (2026-12-24)

Le propriétaire a accepté d1 avec ses écarts (« Oui, atterris les dates et note les écarts ») : **d1 et z1 atterrissent**, en paquet [`dates-peras`](../../../packages/dates-peras/README.fr.md), non publié ; les écarts sont le constat F392, ouvert. d2 reste dans `bench/dates` telle qu’elle a été mesurée, hors du paquet ; d3 n’a jamais été construite. Le paquet est le code mesuré, déplacé : les octets des cinq programmes sont les mêmes.

Ses deux moitiés contiennent les mêmes dates, et un test échoue quand elles diffèrent ; `packages/vite-plugin-peras/e2e/dates.test.ts` interroge les deux, sur les deux allocateurs. Le compilateur ne change pas avec cet atterrissage.

**Ce qui manque pour une page** : un module géré ne peut pas importer un paquet Peras installé, ce que la [décision 0073](0073-packages.md) prévoyait en cinquième étape et que personne n’a construit ; d’ici là, son dossier est copié à côté de la page ; c’est fait depuis, [décision 0091](0091-packages-in-managed-modules.md). F390, alors ouvert, est corrigé depuis. Les dates de la phase 3 sont faites ; sa dernière ligne est celle des itérateurs d’un tableau.
