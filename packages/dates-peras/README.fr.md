# dates-peras

_English version: [README.md](README.md)._

Les dates du calendrier et les fuseaux horaires ([décision 0090](../../docs/fr/decisions/0090-dates-and-time-zones.md)). Les noms sont ceux de `Temporal` : les mois comptent à partir de 1, lundi est le jour 1 de la semaine, et une date qui n’existe pas donne `None`, jamais le deux du mois suivant. Un module qui ne l’importe pas ne paie rien, et celui qui l’importe ne livre que ce qu’il appelle.

<!-- not published -->

_Pas encore publié sur npm : c’est un paquet du [dépôt de Peras](https://github.com/artkabis/Peras)._

<!-- /not published -->

```sh
npm install dates-peras
```

```peras
import { PlainDate } from "dates-peras";

export fn due(text: String): String {
  const issued = PlainDate.parse(text);
  if (issued.isNone()) {
    return "not a date";
  }
  return issued.addDays(30).toIso();
}
```

**`PlainDate`**, une date sans heure ni fuseau :

- `PlainDate.of(2026, 12, 24)` et `PlainDate.parse("2026-12-24")` donnent une `Option` ; `PlainDate.fromEpochDays(n)` la date `n` jours après le 1er janvier 1970, et `date.toEpochDays()` l’inverse.
- `date.year()`, `date.month()`, `date.day()`, ou les trois d’un coup, `date.fields()` ; `date.weekday()`, de 1, lundi, à 7.
- `date.addDays(n)` ; `date.addMonths(n)`, qui donne le dernier jour du mois quand celui-ci n’a pas ce jour ; `date.daysUntil(other)`, `date.isBefore(other)`, `date.toIso()`.

**`PlainDateTime`**, une date et l’heure de sa journée, sans fuseau : `PlainDateTime.parse("2026-12-24T09:30")`, `PlainDateTime.fromEpochMs(ms)` et `at.toEpochMs()` lus en UTC, `at.date`, `at.hour()`, `at.minute()`, `at.second()`, `at.millisecond()`, `at.toIso()`.

**Un instant** est un nombre de millisecondes depuis 1970, le `Date.now()` de JavaScript : `instantToIso(ms)` l’écrit comme `toISOString()`, `parseInstant(text)` le lit, et donne `None` quand le texte ne dit pas son décalage, `Z` ou `+01:00`. `isLeapYear(year)` et `daysInMonth(year, month)` les complètent.

## Dans un module managed

Sa moitié managed, `src/index.apeiron`, contient les mêmes dates et les fuseaux, dont les règles sont celles du moteur (`Intl`) :

- `now()`, l’instant ; `hereZone()`, le fuseau de la machine, `"Europe/Paris"`.
- `inZone(ms, zone)`, la date et l’heure que montrent les horloges d’un fuseau, `None` pour un fuseau que le moteur ne connaît pas.
- `fromZone(at, zone)`, l’instant en retour. Au changement d’heure, une heure montrée deux fois est la première, et une heure sautée est décalée du changement, comme le fait `Temporal`.

L’import est le même, `from "dates-peras"` : chaque mode prend sa moitié ([décision 0091](../../docs/fr/decisions/0091-packages-in-managed-modules.md)). Un module owned ne lit ni l’horloge ni un fuseau : la page lui donne l’instant, ou la date.

## À savoir

Une année est entre -271 821 et 275 760, comme celles de JavaScript ; rien ne vérifie que `addDays` y reste. Dans un module owned, les quatre programmes mesurés prennent 0,03 à 0,84 du temps qu’ils prennent avec `Date` ; dans un module managed, 0,08 à 1,13.
