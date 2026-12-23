# Décision 0090 : les dates et les fuseaux horaires

[English version](../../en/decisions/0090-dates-and-time-zones.md)

_Statut : protocole enregistré le 2026-12-23, avant tout prototype et toute mesure. Cinquième et dernier point de l’inventaire de la phase 3 (idée I071), dans l’ordre retenu par le propriétaire ; il répond à ce que la [décision 0039](0039-durations-and-instants.md) avait laissé pour plus tard. Selon la règle du propriétaire du 2026-11-17, ce qui atterrit doit être une amélioration, jamais une régression ; si rien ne l’est, la décision le dit et rien n’atterrit._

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
