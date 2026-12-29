# dates-peras

_Version française : [README.fr.md](README.fr.md)._

Dates of the calendar and time zones ([decision 0090](../../docs/en/decisions/0090-dates-and-time-zones.md)). The names are those of `Temporal`: months count from 1, Monday is the weekday 1, and a date that does not exist is `None`, never the next month's second day. A module that does not import it pays nothing for it, and one that does ships only what it calls.

<!-- not published -->

_Not published on npm yet: it is a package of the [Peras repository](https://github.com/artkabis/Peras)._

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

**`PlainDate`**, a date without a time nor a zone:

- `PlainDate.of(2026, 12, 24)` and `PlainDate.parse("2026-12-24")` give an `Option`; `PlainDate.fromEpochDays(n)` the date `n` days after 1 January 1970, and `date.toEpochDays()` back.
- `date.year()`, `date.month()`, `date.day()`, or the three at once, `date.fields()`; `date.weekday()`, from 1, Monday, to 7.
- `date.addDays(n)`; `date.addMonths(n)`, which gives the month's last day when it has no such day; `date.daysUntil(other)`, `date.isBefore(other)`, `date.toIso()`.

**`PlainDateTime`**, a date and the time of its day, without a zone: `PlainDateTime.parse("2026-12-24T09:30")`, `PlainDateTime.fromEpochMs(ms)` and `at.toEpochMs()` read in UTC, `at.date`, `at.hour()`, `at.minute()`, `at.second()`, `at.millisecond()`, `at.toIso()`.

**An instant** is a number of milliseconds since 1970, JavaScript's `Date.now()`: `instantToIso(ms)` writes it as `toISOString()` does, `parseInstant(text)` reads it, and gives `None` when the text does not say its offset, `Z` or `+01:00`. `isLeapYear(year)` and `daysInMonth(year, month)` complete them.

## In a managed module

Its managed half, `src/index.apeiron`, holds the same dates and the zones, whose rules are the engine's own (`Intl`):

- `now()`, the instant; `hereZone()`, the machine's zone, `"Europe/Paris"`.
- `inZone(ms, zone)`, the date and time a zone's clocks show, `None` for a zone the engine does not know.
- `fromZone(at, zone)`, the instant back. When the clocks change, a time shown twice is the first one, and a time skipped is moved by the change, as `Temporal` does.

The import is the same, `from "dates-peras"`: each mode takes its half ([decision 0091](../../docs/en/decisions/0091-packages-in-managed-modules.md)). An owned module reads neither the clock nor a zone: the page gives it the instant, or the date.

## What to know

A year is between -271,821 and 275,760, as JavaScript's; nothing checks that `addDays` stays there. In an owned module, the four programs measured take 0.03 to 0.84 of the time they take with `Date`; in a managed one, 0.08 to 1.13.
