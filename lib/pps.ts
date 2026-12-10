import { sampleNotices } from "./sample";
import type { BsnsDiv, FetchError, Filters, Notice, NoticesResponse } from "./types";
import { BSNS_DIVS } from "./types";
import { inputToApi, isClosed, parseApiDt, toInputValue } from "./format";

const BASE = "https://apis.data.go.kr/1230000/ad/BidPublicInfoService02";

const OPERATIONS: Record<BsnsDiv, string> = {
  servc: "getBidPblancListInfoServcPPSSrch02",
  cnstwk: "getBidPblancListInfoCnstwkPPSSrch02",
  thng: "getBidPblancListInfoThngPPSSrch02",
  frgcpt: "getBidPblancListInfoFrgcptPPSSrch02",
  etc: "getBidPblancListInfoEtcPPSSrch02",
};

const AUTH_MSG: Record<string, string> = {
  "00": "정상",
  "03": "데이터 없음",
  "06": "날짜 형식이 올바르지 않습니다.",
  "07": "조회 기간은 7일을 넘길 수 없습니다.",
  "10": "요청 값이 올바르지 않습니다.",
  "20": "인증키가 없거나 이 서비스 활용이 승인되지 않았습니다.",
  "22": "일일 호출 한도를 넘었습니다.",
  "23": "초당 호출 한도를 넘었습니다. 잠시 후 다시 조회하세요.",
  "30": "등록되지 않은 인증키입니다. Decoding 원본 키인지 확인하세요.",
  "31": "인증키가 만료되었습니다.",
};

const VALID_DIV = new Set<string>(Object.keys(OPERATIONS));
const MAX_ROWS = 100;
const FETCH_MS = 20_000;

export type QueryInput = {
  bsnsDivs: BsnsDiv[];
  bidNtceNm: string;
  inqryDiv: "1" | "2";
  bgn: string;
  end: string;
  ntceInsttNm: string;
  dminsttNm: string;
  presmptPrceBgn: string;
  presmptPrceEnd: string;
  indstrytyCd: string;
  indstrytyNm: string;
  prtcptLmtRgnCd: string;
  bidClseExcpYn: boolean;
  excludeCancel: boolean;
  bidMethdNm: string;
  cntrctCnclsMthdNm: string;
};

function pick(item: Record<string, unknown>, ...keys: string[]): string {
  const lower = new Map(Object.keys(item).map((k) => [k.toLowerCase(), k]));
  for (const key of keys) {
    const actual = item[key] !== undefined ? key : lower.get(key.toLowerCase());
    if (!actual) continue;
    const value = item[actual];
    if (value == null) continue;
    const text = String(value).trim();
    if (text) return text;
  }
  return "";
}

function asItems(body: unknown): Record<string, unknown>[] {
  if (!body || typeof body !== "object") return [];
  const items = (body as { items?: unknown }).items;
  if (!items) return [];
  if (Array.isArray(items)) {
    return items.filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
  }
  if (typeof items === "object") {
    const inner = (items as { item?: unknown }).item;
    if (Array.isArray(inner)) {
      return inner.filter((x): x is Record<string, unknown> => !!x && typeof x === "object");
    }
    if (inner && typeof inner === "object") return [inner as Record<string, unknown>];
    return [items as Record<string, unknown>];
  }
  return [];
}

function g2bUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    const host = url.hostname.toLowerCase();
    if (host !== "www.g2b.go.kr" && host !== "g2b.go.kr") return "";
    url.protocol = "https:";
    return url.toString();
  } catch {
    return "";
  }
}

function toNotice(item: Record<string, unknown>, bsnsDiv: BsnsDiv): Notice {
  const bidNtceNo = pick(item, "bidNtceNo");
  const bidNtceOrd = pick(item, "bidNtceOrd") || "000";
  const label = BSNS_DIVS.find((d) => d.id === bsnsDiv)?.label ?? bsnsDiv;
  return {
    key: `${bidNtceNo}-${bidNtceOrd}`,
    bsnsDiv,
    bsnsDivNm: label,
    bidNtceNo,
    bidNtceOrd,
    bidNtceNm: pick(item, "bidNtceNm"),
    ntceKindNm: pick(item, "ntceKindNm"),
    reNtceYn: pick(item, "reNtceYn"),
    bidNtceDt: pick(item, "bidNtceDt"),
    bidBeginDt: pick(item, "bidBeginDt"),
    bidClseDt: pick(item, "bidClseDt"),
    opengDt: pick(item, "opengDt"),
    ntceInsttNm: pick(item, "ntceInsttNm"),
    dminsttNm: pick(item, "dminsttNm"),
    presmptPrce: pick(item, "presmptPrce"),
    bdgtAmt: pick(item, "bdgtAmt"),
    bidMethdNm: pick(item, "bidMethdNm"),
    cntrctCnclsMthdNm: pick(item, "cntrctCnclsMthdNm"),
    prtcptLmtRgnNm: pick(item, "prtcptLmtRgnNm"),
    bidNtceDtlUrl: g2bUrl(pick(item, "bidNtceDtlUrl")),
  };
}

function headerCode(data: unknown): { code: string; msg: string } | null {
  if (!data || typeof data !== "object") return null;
  const root = data as Record<string, unknown>;
  const gw = root.OpenAPI_ServiceResponse as
    | { cmmMsgHeader?: { returnReasonCode?: string; returnAuthMsg?: string; errMsg?: string } }
    | undefined;
  if (gw?.cmmMsgHeader) {
    const code = String(gw.cmmMsgHeader.returnReasonCode ?? "");
    const msg =
      AUTH_MSG[code] ||
      gw.cmmMsgHeader.returnAuthMsg ||
      gw.cmmMsgHeader.errMsg ||
      "인증에 실패했습니다.";
    return { code, msg };
  }
  const header = (root.response as { header?: { resultCode?: string; resultMsg?: string } } | undefined)
    ?.header;
  if (header?.resultCode != null) {
    const code = String(header.resultCode).padStart(2, "0");
    return { code, msg: AUTH_MSG[code] || header.resultMsg || "조회에 실패했습니다." };
  }
  return null;
}

async function fetchOp(
  op: string,
  params: URLSearchParams,
  key: string,
): Promise<{ items: Record<string, unknown>[]; totalCount: number }> {
  const q = new URLSearchParams(params);
  q.set("serviceKey", key);
  q.set("type", "json");
  q.set("pageNo", "1");
  q.set("numOfRows", String(MAX_ROWS));
  const url = `${BASE}/${op}?${q.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("나라장터 응답이 지연되어 중단했습니다.");
    }
    throw new Error("나라장터에 연결하지 못했습니다.");
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  if (!text.trim()) {
    throw new Error(`빈 응답 (${res.status})`);
  }
  if (text.trimStart().startsWith("<")) {
    throw new Error("JSON이 아닌 응답을 받았습니다.");
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("응답을 해석하지 못했습니다.");
  }

  const meta = headerCode(data);
  if (meta && meta.code !== "00" && meta.code !== "03") {
    throw new Error(meta.msg);
  }
  if (meta?.code === "03") {
    return { items: [], totalCount: 0 };
  }

  const body = (data as { response?: { body?: unknown } })?.response?.body as
    | { totalCount?: number | string }
    | undefined;
  const items = asItems(body);
  const totalCount = Number(body?.totalCount ?? items.length) || items.length;
  return { items, totalCount };
}

function includes(hay: string, needle: string) {
  return !needle || hay.includes(needle);
}

function applyClientFilters(items: Notice[], query: QueryInput): Notice[] {
  return items.filter((item) => {
    if (query.bidClseExcpYn && isClosed(item.bidClseDt)) return false;
    if (query.excludeCancel && item.ntceKindNm.includes("취소")) return false;
    if (!includes(item.bidMethdNm, query.bidMethdNm)) return false;
    if (!includes(item.cntrctCnclsMthdNm, query.cntrctCnclsMthdNm)) return false;
    return true;
  });
}

/** 인증키가 없을 때 예시 목록에도 같은 조건이 먹히게 한다. */
function applyPreviewFilters(items: Notice[], query: QueryInput): Notice[] {
  const bgn = parseApiDt(query.bgn);
  const end = parseApiDt(query.end);
  const minPrice = query.presmptPrceBgn ? Number(query.presmptPrceBgn) : null;
  const maxPrice = query.presmptPrceEnd ? Number(query.presmptPrceEnd) : null;
  return applyClientFilters(items, query).filter((item) => {
    if (!includes(item.bidNtceNm, query.bidNtceNm)) return false;
    if (!includes(item.ntceInsttNm, query.ntceInsttNm)) return false;
    if (!includes(item.dminsttNm, query.dminsttNm)) return false;
    const stamp = parseApiDt(
      (query.inqryDiv === "2" ? item.opengDt : item.bidNtceDt).replace(/\D/g, ""),
    );
    if (bgn != null && end != null && stamp != null && (stamp < bgn || stamp > end)) return false;
    const price = Number(item.presmptPrce);
    if (minPrice != null && Number.isFinite(price) && price < minPrice) return false;
    if (maxPrice != null && Number.isFinite(price) && price > maxPrice) return false;
    return true;
  });
}

export function parseQuery(search: URLSearchParams): QueryInput | { error: string } {
  const rawDivs = (search.get("bsnsDivs") ?? "servc")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const bsnsDivs = [...new Set(rawDivs)].filter((id): id is BsnsDiv => VALID_DIV.has(id));
  if (!bsnsDivs.length) return { error: "업무구분을 하나 이상 고르세요." };

  const bgn = inputToApi(search.get("bgn") ?? "");
  const end = inputToApi(search.get("end") ?? "");
  if (!/^\d{12}$/.test(bgn) || !/^\d{12}$/.test(end)) {
    return { error: "조회 기간을 YYYYMMDDHHMM 형식으로 보내 주세요." };
  }
  const startMs = parseApiDt(bgn);
  const endMs = parseApiDt(end);
  if (startMs == null || endMs == null) return { error: "조회 기간이 올바르지 않습니다." };
  if (endMs < startMs) return { error: "종료 시각이 시작보다 앞설 수 없습니다." };
  const days = (endMs - startMs) / (24 * 60 * 60 * 1000);
  if (days > 7.0001) return { error: "조회 기간은 최대 7일입니다." };

  const inqryDiv = search.get("inqryDiv") === "2" ? "2" : "1";
  const indstrytyCd = (search.get("indstrytyCd") ?? "").trim();
  if (indstrytyCd && !/^\d{4}$/.test(indstrytyCd)) {
    return { error: "업종코드는 나라장터 4자리입니다." };
  }

  const money = (name: string) => {
    const v = (search.get(name) ?? "").replace(/,/g, "").trim();
    if (!v) return "";
    if (!/^\d+$/.test(v)) return null;
    return v;
  };
  const presmptPrceBgn = money("presmptPrceBgn");
  const presmptPrceEnd = money("presmptPrceEnd");
  if (presmptPrceBgn === null || presmptPrceEnd === null) {
    return { error: "추정가격은 숫자만 입력하세요." };
  }

  return {
    bsnsDivs,
    bidNtceNm: (search.get("bidNtceNm") ?? "").trim().slice(0, 100),
    inqryDiv,
    bgn,
    end,
    ntceInsttNm: (search.get("ntceInsttNm") ?? "").trim().slice(0, 80),
    dminsttNm: (search.get("dminsttNm") ?? "").trim().slice(0, 80),
    presmptPrceBgn,
    presmptPrceEnd,
    indstrytyCd,
    indstrytyNm: (search.get("indstrytyNm") ?? "").trim().slice(0, 80),
    prtcptLmtRgnCd: (search.get("prtcptLmtRgnCd") ?? "").trim().slice(0, 8),
    bidClseExcpYn: search.get("bidClseExcpYn") !== "N",
    excludeCancel: search.get("excludeCancel") !== "N",
    bidMethdNm: (search.get("bidMethdNm") ?? "").trim().slice(0, 40),
    cntrctCnclsMthdNm: (search.get("cntrctCnclsMthdNm") ?? "").trim().slice(0, 40),
  };
}

export function filtersToQuery(filters: Filters): QueryInput | { error: string } {
  let { bgn, end } = filters;
  const startMs = parseApiDt(inputToApi(bgn));
  const endMs = parseApiDt(inputToApi(end));
  if (startMs != null && endMs != null && endMs - startMs > 7 * 24 * 60 * 60 * 1000 + 100) {
    bgn = toInputValue(new Date(endMs - 7 * 24 * 60 * 60 * 1000));
  }
  const params = new URLSearchParams();
  params.set("bsnsDivs", filters.bsnsDivs.join(","));
  params.set("inqryDiv", filters.inqryDiv);
  params.set("bgn", bgn);
  params.set("end", end);
  if (filters.bidNtceNm) params.set("bidNtceNm", filters.bidNtceNm);
  if (filters.ntceInsttNm) params.set("ntceInsttNm", filters.ntceInsttNm);
  if (filters.dminsttNm) params.set("dminsttNm", filters.dminsttNm);
  if (filters.presmptPrceBgn) params.set("presmptPrceBgn", filters.presmptPrceBgn);
  if (filters.presmptPrceEnd) params.set("presmptPrceEnd", filters.presmptPrceEnd);
  if (filters.indstrytyCd) params.set("indstrytyCd", filters.indstrytyCd);
  if (filters.indstrytyNm) params.set("indstrytyNm", filters.indstrytyNm);
  if (filters.prtcptLmtRgnCd) params.set("prtcptLmtRgnCd", filters.prtcptLmtRgnCd);
  params.set("bidClseExcpYn", filters.bidClseExcpYn ? "Y" : "N");
  params.set("excludeCancel", filters.excludeCancel ? "Y" : "N");
  if (filters.bidMethdNm) params.set("bidMethdNm", filters.bidMethdNm);
  if (filters.cntrctCnclsMthdNm) params.set("cntrctCnclsMthdNm", filters.cntrctCnclsMthdNm);
  return parseQuery(params);
}

function buildParams(query: QueryInput, bsnsDiv: BsnsDiv): URLSearchParams {
  const p = new URLSearchParams();
  p.set("inqryDiv", query.inqryDiv);
  p.set("inqryBgnDt", query.bgn);
  p.set("inqryEndDt", query.end);
  if (query.bidNtceNm) p.set("bidNtceNm", query.bidNtceNm);
  if (query.ntceInsttNm) p.set("ntceInsttNm", query.ntceInsttNm);
  if (query.dminsttNm) p.set("dminsttNm", query.dminsttNm);
  if (query.bidClseExcpYn) p.set("bidClseExcpYn", "Y");

  const supportsExtra = bsnsDiv !== "etc";
  if (supportsExtra) {
    if (query.presmptPrceBgn) p.set("presmptPrceBgn", query.presmptPrceBgn);
    if (query.presmptPrceEnd) p.set("presmptPrceEnd", query.presmptPrceEnd);
    if (query.indstrytyCd) p.set("indstrytyCd", query.indstrytyCd);
    if (query.indstrytyNm) p.set("indstrytyNm", query.indstrytyNm);
    if (query.prtcptLmtRgnCd) p.set("prtcptLmtRgnCd", query.prtcptLmtRgnCd);
  }
  return p;
}

export async function fetchNotices(query: QueryInput): Promise<NoticesResponse> {
  const key = process.env.DATA_GO_KR_SERVICE_KEY?.trim();
  if (!key) {
    const items = applyPreviewFilters(
      sampleNotices().filter((n) => query.bsnsDivs.includes(n.bsnsDiv)),
      query,
    );
    return {
      sample: true,
      fetchedAt: new Date().toISOString(),
      items,
      totalCount: items.length,
      truncated: false,
      errors: [],
    };
  }

  const errors: FetchError[] = [];
  const collected: Notice[] = [];
  let totalCount = 0;
  let truncated = false;

  const results = await Promise.allSettled(
    query.bsnsDivs.map(async (div) => {
      const { items, totalCount: count } = await fetchOp(
        OPERATIONS[div],
        buildParams(query, div),
        key,
      );
      return { div, items, count };
    }),
  );

  for (const result of results) {
    if (result.status === "rejected") {
      continue;
    }
    const { div, items, count } = result.value;
    totalCount += count;
    if (count > items.length) truncated = true;
    for (const item of items) {
      const notice = toNotice(item, div);
      if (notice.bidNtceNo) collected.push(notice);
    }
  }

  query.bsnsDivs.forEach((div, i) => {
    const result = results[i];
    if (result.status === "rejected") {
      const message = result.reason instanceof Error ? result.reason.message : "조회에 실패했습니다.";
      errors.push({ bsnsDiv: div, message });
    }
  });

  const deduped = new Map<string, Notice>();
  for (const item of collected) {
    if (!deduped.has(item.key)) deduped.set(item.key, item);
  }
  const items = applyClientFilters([...deduped.values()], query).sort((a, b) =>
    b.bidNtceDt.localeCompare(a.bidNtceDt),
  );

  return {
    sample: false,
    fetchedAt: new Date().toISOString(),
    items,
    totalCount,
    truncated,
    errors,
  };
}
