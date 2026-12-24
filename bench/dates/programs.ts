// Decision 0090, D1 to D4 as a TypeScript developer writes them with `Date`.
const DAY = 86400000;

// D1: a line an invoice, `2026-01-31,1250`, due 30 days later.
export function invoices(text: string, today: string): number {
  const now = Date.parse(today);
  const months: number[] = new Array<number>(12).fill(0);
  let late = 0;
  for (const line of text.split("\n")) {
    const [date = "", amount = ""] = line.split(",");
    const issued = Date.parse(date);
    if (Number.isNaN(issued)) continue;
    const due = new Date(issued + 30 * DAY);
    if (due.getTime() < now) late += 1;
    const month = due.getUTCMonth();
    months[month] = (months[month] ?? 0) + Number(amount);
  }
  let sum = late;
  for (let m = 0; m < 12; m++) sum += (months[m] ?? 0) * (m + 1);
  return sum;
}

// D2: the weeks a month's page shows, for each month of `years` years.
export function calendar(years: number): number {
  let sum = 0;
  for (let year = 1800; year < 1800 + years; year++) {
    for (let month = 0; month < 12; month++) {
      const first = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
      const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      sum = sum * 3 + Math.ceil((first + days) / 7);
      sum %= 1000003;
    }
  }
  return sum;
}

// D3: a log's timestamps written, then read back.
export function journal(lines: number): number {
  let sum = 0;
  for (let i = 0; i < lines; i++) {
    const text = new Date(1766500000000 + i * 7654321).toISOString();
    sum += Date.parse(text) % 1000;
  }
  return sum;
}

// D4: each subscription ends 1 to 24 months later, the last day of the month
// when it has no such day.
export function subscriptions(count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const start = new Date(DAY * (19000 + (i % 3000)));
    const day = start.getUTCDate();
    const end = new Date(start);
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1 + (i % 24));
    const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0));
    end.setUTCDate(Math.min(day, last.getUTCDate()));
    sum += end.getTime() / DAY;
  }
  return sum;
}

// D5: instants shown in three zones, then turned back into instants.
const formats = new Map<string, Intl.DateTimeFormat>();

function shownAs(at: number, zone: string): Date {
  let format = formats.get(zone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formats.set(zone, format);
  }
  const parts: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(at)) parts[type] = Number(value);
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = parts;
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second));
}

function instantOf(local: Date, zone: string): number {
  const utc = local.getTime();
  const guess = utc - (shownAs(utc, zone).getTime() - utc);
  return utc - (shownAs(guess, zone).getTime() - guess);
}

export function meetings(count: number): number {
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const at = 1735689600000 + (i % 1500) * DAY + (600 + ((i * 7) % 360)) * 60000;
    for (const zone of ["Europe/Paris", "America/New_York", "Asia/Kolkata"]) {
      const local = shownAs(at, zone);
      sum += local.getUTCHours() * 60 + local.getUTCMinutes();
      sum += (instantOf(local, zone) / 60000) % 1000;
    }
  }
  return sum;
}
