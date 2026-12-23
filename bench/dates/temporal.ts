// Decision 0090, D1 to D5 with `Temporal`, shown beside: no page can count on
// it yet, and it decides nothing.
export function invoices(text: string, today: string): number {
  const now = Temporal.PlainDate.from(today);
  const months: number[] = new Array<number>(12).fill(0);
  let late = 0;
  for (const line of text.split("\n")) {
    const [date = "", amount = ""] = line.split(",");
    const due = Temporal.PlainDate.from(date).add({ days: 30 });
    if (Temporal.PlainDate.compare(due, now) < 0) late += 1;
    months[due.month - 1] = (months[due.month - 1] ?? 0) + Number(amount);
  }
  let sum = late;
  for (let m = 0; m < 12; m++) sum += (months[m] ?? 0) * (m + 1);
  return sum;
}

export function calendar(years: number): number {
  let sum = 0;
  for (let year = 1800; year < 1800 + years; year++) {
    for (let month = 1; month <= 12; month++) {
      const first = Temporal.PlainDate.from({ year, month, day: 1 });
      sum = sum * 3 + Math.ceil((first.dayOfWeek - 1 + first.daysInMonth) / 7);
      sum %= 1000003;
    }
  }
  return sum;
}

export function journal(lines: number): number {
  let sum = 0;
  for (let i = 0; i < lines; i++) {
    const at = Temporal.Instant.fromEpochMilliseconds(1766500000000 + i * 7654321);
    const text = at.toString({ fractionalSecondDigits: 3 });
    sum += Temporal.Instant.from(text).epochMilliseconds % 1000;
  }
  return sum;
}

export function subscriptions(count: number): number {
  const epoch = Temporal.PlainDate.from("1970-01-01");
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const start = epoch.add({ days: 19000 + (i % 3000) });
    sum += epoch.until(start.add({ months: 1 + (i % 24) })).days;
  }
  return sum;
}

export function meetings(count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const at = 1735689600000 + (i % 1500) * 86400000 + (600 + ((i * 7) % 360)) * 60000;
    for (const zone of ["Europe/Paris", "America/New_York", "Asia/Kolkata"]) {
      const local = Temporal.Instant.fromEpochMilliseconds(at)
        .toZonedDateTimeISO(zone)
        .toPlainDateTime();
      sum += local.hour * 60 + local.minute;
      sum += (local.toZonedDateTime(zone).epochMilliseconds / 60000) % 1000;
    }
  }
  return sum;
}
