const KST = "Asia/Seoul";

function kstParts(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: KST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(date).map((p) => [p.type, p.value]),
  );
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
  };
}

export function toApiStamp(date: Date): string {
  const p = kstParts(date);
  return `${p.year}${p.month}${p.day}${p.hour}${p.minute}`;
}

/** datetime-local 값 (KST 벽시계, 타임존 없음) */
export function toInputValue(date: Date): string {
  const p = kstParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** datetime-local → YYYYMMDDHHMM */
export function inputToApi(value: string): string {
  return value.replace(/[-:T]/g, "").slice(0, 12);
}

/** 한국시간 기준 오늘 0시 ~ 다음날 0시. */
export function todayRange(now = new Date()): { bgn: string; end: string } {
  const p = kstParts(now);
  const start = Date.parse(`${p.year}-${p.month}-${p.day}T00:00:00+09:00`);
  const next = kstParts(new Date(start + 24 * 60 * 60 * 1000));
  return {
    bgn: `${p.year}-${p.month}-${p.day}T00:00`,
    end: `${next.year}-${next.month}-${next.day}T00:00`,
  };
}

/** 한국시간 자정부터 분 단위 칸. 5분이면 17:05, 17:10에 맞춰 다음 칸까지 남은 ms. */
export function delayToNextSlot(pollMinutes: number, now = new Date()): number {
  const step = Math.max(1, Math.round(pollMinutes)) * 60_000;
  const p = kstParts(now);
  const startOfDay = Date.parse(`${p.year}-${p.month}-${p.day}T00:00:00+09:00`);
  if (!Number.isFinite(startOfDay)) return step;
  const rem = (now.getTime() - startOfDay) % step;
  return rem === 0 ? step : step - rem;
}

export function defaultRange(): { bgn: string; end: string } {
  return todayRange();
}

export function parseApiDt(value: string): number | null {
  const d = value.replace(/\D/g, "");
  if (d.length < 12) return null;
  const iso = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${d.slice(8, 10)}:${d.slice(10, 12)}:00+09:00`;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

export function rangeDays(bgn: string, end: string): number | null {
  const a = parseApiDt(inputToApi(bgn));
  const b = parseApiDt(inputToApi(end));
  if (a == null || b == null) return null;
  return (b - a) / (24 * 60 * 60 * 1000);
}

export function formatDt(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (d.length >= 12) {
    return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)} ${d.slice(8, 10)}:${d.slice(10, 12)}`;
  }
  if (d.length >= 8) {
    return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
  }
  const trimmed = raw.trim();
  return trimmed || "—";
}

export function formatWon(raw: string): string {
  const n = Number(String(raw).replace(/,/g, ""));
  if (!Number.isFinite(n) || n === 0) return raw?.trim() ? `${raw}원` : "—";
  return `${n.toLocaleString("ko-KR")}원`;
}

export function formatClock(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "—";
  const p = kstParts(new Date(ms));
  return `${p.hour}:${p.minute}`;
}

export function formatStamp(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "—";
  const p = kstParts(new Date(ms));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
}

export function isClosed(bidClseDt: string, now = Date.now()): boolean {
  const ms = parseApiDt(bidClseDt.replace(/\D/g, "").padEnd(12, "0"));
  if (ms == null) return false;
  return ms < now;
}
