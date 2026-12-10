import { BSNS_DIVS, POLL_MINUTES_MAX, POLL_MINUTES_MIN, type BsnsDiv, type Filters } from "./types";
import { defaultRange } from "./format";

const SEEN_KEY = "pbancAlarm.seen.v1";

const VALID_DIV = new Set<BsnsDiv>(BSNS_DIVS.map((d) => d.id));

export function defaultFilters(): Filters {
  const range = defaultRange();
  return {
    bsnsDivs: ["servc"],
    bidNtceNm: "",
    inqryDiv: "1",
    bgn: range.bgn,
    end: range.end,
    ntceInsttNm: "",
    dminsttNm: "",
    presmptPrceBgn: "",
    presmptPrceEnd: "",
    indstrytyCd: "",
    indstrytyNm: "",
    prtcptLmtRgnCd: "",
    bidClseExcpYn: true,
    excludeCancel: true,
    bidMethdNm: "",
    cntrctCnclsMthdNm: "",
    autoPoll: true,
    pollMinutes: 5,
  };
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function normalizeFilters(raw: unknown): Filters {
  const base = defaultFilters();
  if (!raw || typeof raw !== "object") return base;
  const parsed = raw as Partial<Filters>;
  const bsnsDivs = Array.isArray(parsed.bsnsDivs)
    ? parsed.bsnsDivs.filter((id): id is BsnsDiv => VALID_DIV.has(id as BsnsDiv))
    : base.bsnsDivs;
  const poll = Number(parsed.pollMinutes);
  return {
    ...base,
    bsnsDivs: bsnsDivs.length ? bsnsDivs : base.bsnsDivs,
    inqryDiv: parsed.inqryDiv === "2" ? "2" : "1",
    bidNtceNm: asString(parsed.bidNtceNm),
    bgn: asString(parsed.bgn, base.bgn),
    end: asString(parsed.end, base.end),
    ntceInsttNm: asString(parsed.ntceInsttNm),
    dminsttNm: asString(parsed.dminsttNm),
    presmptPrceBgn: asString(parsed.presmptPrceBgn).replace(/[^\d]/g, ""),
    presmptPrceEnd: asString(parsed.presmptPrceEnd).replace(/[^\d]/g, ""),
    indstrytyCd: asString(parsed.indstrytyCd).replace(/[^\d]/g, "").slice(0, 4),
    indstrytyNm: asString(parsed.indstrytyNm),
    prtcptLmtRgnCd: asString(parsed.prtcptLmtRgnCd),
    bidMethdNm: asString(parsed.bidMethdNm),
    cntrctCnclsMthdNm: asString(parsed.cntrctCnclsMthdNm),
    autoPoll: parsed.autoPoll !== false,
    pollMinutes: Number.isFinite(poll)
      ? Math.min(POLL_MINUTES_MAX, Math.max(POLL_MINUTES_MIN, Math.round(poll)))
      : 5,
    bidClseExcpYn: parsed.bidClseExcpYn !== false,
    excludeCancel: parsed.excludeCancel !== false,
  };
}

export function loadSeen(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return new Set();
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return new Set();
    return new Set(list.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

export function saveSeen(seen: Set<string>) {
  const list = [...seen];
  const trimmed = list.length > 4000 ? list.slice(list.length - 4000) : list;
  localStorage.setItem(SEEN_KEY, JSON.stringify(trimmed));
}
