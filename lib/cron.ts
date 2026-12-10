const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const DOW: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const LIMITS = [
  { min: 0, max: 59, names: {} as Record<string, number> },
  { min: 0, max: 23, names: {} as Record<string, number> },
  { min: 1, max: 31, names: {} as Record<string, number> },
  { min: 1, max: 12, names: MONTHS },
  { min: 0, max: 7, names: DOW },
];

export const DEFAULT_CRON = "*/5 * * * *";

type CronField = { values: Set<number>; any: boolean };

export type CronParts = [CronField, CronField, CronField, CronField, CronField];

function expandToken(token: string, min: number, max: number, names: Record<string, number>): number[] | null {
  const raw = token.trim().toLowerCase();
  if (!raw) return null;
  const [rangePart, stepPart] = raw.split("/");
  const step = stepPart ? Number(stepPart) : 1;
  if (!Number.isInteger(step) || step < 1) return null;

  let start: number;
  let end: number;
  if (rangePart === "*") {
    start = min;
    end = max;
  } else if (rangePart.includes("-")) {
    const [a, b] = rangePart.split("-");
    const left = names[a] ?? Number(a);
    const right = names[b] ?? Number(b);
    if (!Number.isInteger(left) || !Number.isInteger(right)) return null;
    start = left;
    end = right;
  } else {
    const n = names[rangePart] ?? Number(rangePart);
    if (!Number.isInteger(n)) return null;
    start = n;
    end = n;
  }
  if (start < min || end > max || start > end) return null;
  const out: number[] = [];
  for (let n = start; n <= end; n += step) out.push(n);
  return out.length ? out : null;
}

function parseField(field: string, min: number, max: number, names: Record<string, number>): CronField | null {
  const any = field.trim() === "*";
  const values = new Set<number>();
  for (const token of field.split(",")) {
    const nums = expandToken(token, min, max, names);
    if (!nums) return null;
    for (const n of nums) values.add(n === 7 && max === 7 ? 0 : n);
  }
  if (max === 7) values.delete(7);
  return { values, any };
}

const MACROS: Record<string, string> = {
  "@hourly": "0 * * * *",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@weekly": "0 0 * * 0",
  "@monthly": "0 0 1 * *",
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
};

export function normalizeCron(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s+/g, " ").toLowerCase();
  const expr = MACROS[trimmed] ?? trimmed;
  const parts = expr.split(" ");
  if (parts.length !== 5) return null;
  for (let i = 0; i < 5; i++) {
    if (!parseField(parts[i], LIMITS[i].min, LIMITS[i].max, LIMITS[i].names)) return null;
  }
  return expr;
}

export function parseCron(raw: string): CronParts | null {
  const expr = normalizeCron(raw);
  if (!expr) return null;
  const parts = expr.split(" ");
  const parsed = LIMITS.map((lim, i) => parseField(parts[i], lim.min, lim.max, lim.names));
  if (parsed.some((p) => !p)) return null;
  return parsed as CronParts;
}

export function minutesToCron(minutes: number): string {
  const n = Math.round(minutes);
  if (n <= 1) return "* * * * *";
  if (n >= 60 && n % 60 === 0) {
    const hours = n / 60;
    return hours === 1 ? "0 * * * *" : `0 */${hours} * * *`;
  }
  return `*/${Math.min(59, Math.max(1, n))} * * * *`;
}

function kstClock(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    minute: Number(parts.minute),
    hour: Number(parts.hour),
    day: Number(parts.day),
    month: Number(parts.month),
    dow: WEEKDAY.indexOf(parts.weekday),
  };
}

function matches(date: Date, cron: CronParts): boolean {
  const c = kstClock(date);
  if (!cron[0].values.has(c.minute)) return false;
  if (!cron[1].values.has(c.hour)) return false;
  if (!cron[3].values.has(c.month)) return false;
  const dom = cron[2].values.has(c.day);
  const dow = cron[4].values.has(c.dow);
  if (cron[2].any || cron[4].any) return dom && dow;
  return dom || dow;
}

export function cronMatchesAt(expr: string, date = new Date()): boolean {
  const cron = parseCron(expr);
  return cron ? matches(date, cron) : false;
}

export function delayToNextCron(expr: string, now = new Date()): number | null {
  const cron = parseCron(expr);
  if (!cron) return null;
  const base = Math.floor(now.getTime() / 60_000) * 60_000;
  const limit = 366 * 24 * 60;
  for (let i = 1; i <= limit; i++) {
    const t = new Date(base + i * 60_000);
    if (matches(t, cron)) return t.getTime() - now.getTime();
  }
  return null;
}
