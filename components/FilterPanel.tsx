import { normalizeFilters } from "@/lib/filters";
import {
  BSNS_DIVS,
  REGION_OPTIONS,
  type BsnsDiv,
  type Filters,
} from "@/lib/types";

type Props = {
  filters: Filters;
  onChange: (update: (prev: Filters) => Filters) => void;
  onSubmit: () => void;
  onReset: () => void;
  onOpenSave: () => void;
  loading: boolean;
};

function fieldValue(id: string): string | null {
  const el = document.getElementById(id);
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) return el.value;
  return null;
}

function fieldChecked(id: string, fallback: boolean): boolean {
  const el = document.getElementById(id);
  return el instanceof HTMLInputElement ? el.checked : fallback;
}

/** 화면에 보이는 조회 조건을 읽습니다. 한글 입력 중에도 칸에 있는 값이 저장됩니다. */
export function readFiltersFromPanel(fallback: Filters): Filters {
  if (typeof document === "undefined") return fallback;
  const divs = BSNS_DIVS.map((d) => d.id).filter((id) => fieldChecked(`bsns-${id}`, false));
  return normalizeFilters({
    ...fallback,
    bsnsDivs: divs.length ? divs : fallback.bsnsDivs,
    bidNtceNm: fieldValue("bidNtceNm") ?? fallback.bidNtceNm,
    inqryDiv: fieldValue("inqryDiv") === "2" ? "2" : "1",
    bgn: fieldValue("bgn") || fallback.bgn,
    end: fieldValue("end") || fallback.end,
    ntceInsttNm: fieldValue("ntceInsttNm") ?? fallback.ntceInsttNm,
    dminsttNm: fieldValue("dminsttNm") ?? fallback.dminsttNm,
    presmptPrceBgn: fieldValue("presmptPrceBgn") ?? fallback.presmptPrceBgn,
    presmptPrceEnd: fieldValue("presmptPrceEnd") ?? fallback.presmptPrceEnd,
    indstrytyCd: fieldValue("indstrytyCd") ?? fallback.indstrytyCd,
    indstrytyNm: fieldValue("indstrytyNm") ?? fallback.indstrytyNm,
    prtcptLmtRgnCd: fieldValue("prtcptLmtRgnCd") ?? fallback.prtcptLmtRgnCd,
    bidMethdNm: fieldValue("bidMethdNm") ?? fallback.bidMethdNm,
    cntrctCnclsMthdNm: fieldValue("cntrctCnclsMthdNm") ?? fallback.cntrctCnclsMthdNm,
    bidClseExcpYn: fieldChecked("bidClseExcpYn", fallback.bidClseExcpYn),
    excludeCancel: fieldChecked("excludeCancel", fallback.excludeCancel),
  });
}

export function FilterPanel({
  filters,
  onChange,
  onSubmit,
  onReset,
  onOpenSave,
  loading,
}: Props) {
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    onChange((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDiv = (id: BsnsDiv) => {
    onChange((prev) => {
      const has = prev.bsnsDivs.includes(id);
      const bsnsDivs = has ? prev.bsnsDivs.filter((d) => d !== id) : [...prev.bsnsDivs, id];
      return { ...prev, bsnsDivs: bsnsDivs.length ? bsnsDivs : [id] };
    });
  };
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h2>조회 조건</h2>
      <fieldset className="checks">
        <legend>업무구분</legend>
        {BSNS_DIVS.map((d) => (
          <label key={d.id}>
            <input
              id={`bsns-${d.id}`}
              type="checkbox"
              value={d.id}
              checked={filters.bsnsDivs.includes(d.id)}
              onChange={() => toggleDiv(d.id)}
            />
            {d.label}
          </label>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="bidNtceNm">공고명 키워드</label>
        <input
          id="bidNtceNm"
          value={filters.bidNtceNm}
          onChange={(e) => set("bidNtceNm", e.target.value)}
          placeholder="공고명 일부"
        />
      </div>

      <div className="field">
        <label htmlFor="inqryDiv">기간 기준</label>
        <select
          id="inqryDiv"
          value={filters.inqryDiv}
          onChange={(e) => set("inqryDiv", e.target.value === "2" ? "2" : "1")}
        >
          <option value="1">공고게시일시</option>
          <option value="2">개찰일시</option>
        </select>
      </div>

      <div className="row2 dates">
        <div className="field">
          <label htmlFor="bgn">시작</label>
          <input
            id="bgn"
            type="datetime-local"
            lang="ko"
            value={filters.bgn}
            onChange={(e) => set("bgn", e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="end">종료</label>
          <input
            id="end"
            type="datetime-local"
            lang="ko"
            value={filters.end}
            onChange={(e) => set("end", e.target.value)}
          />
        </div>
      </div>
      <p className="hint">자동 조회마다 오늘 0시부터 다음날 0시까지로 맞춥니다. 시각은 한국시간입니다.</p>

      <div className="field">
        <label htmlFor="ntceInsttNm">공고기관</label>
        <input
          id="ntceInsttNm"
          value={filters.ntceInsttNm}
          onChange={(e) => set("ntceInsttNm", e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="dminsttNm">수요기관</label>
        <input
          id="dminsttNm"
          value={filters.dminsttNm}
          onChange={(e) => set("dminsttNm", e.target.value)}
        />
      </div>

      <div className="row2">
        <div className="field">
          <label htmlFor="presmptPrceBgn">추정가격 최소(원)</label>
          <input
            id="presmptPrceBgn"
            inputMode="numeric"
            value={filters.presmptPrceBgn}
            onChange={(e) => set("presmptPrceBgn", e.target.value.replace(/[^\d]/g, ""))}
          />
        </div>
        <div className="field">
          <label htmlFor="presmptPrceEnd">추정가격 최대(원)</label>
          <input
            id="presmptPrceEnd"
            inputMode="numeric"
            value={filters.presmptPrceEnd}
            onChange={(e) => set("presmptPrceEnd", e.target.value.replace(/[^\d]/g, ""))}
          />
        </div>
      </div>

      <div className="row2">
        <div className="field">
          <label htmlFor="indstrytyCd">업종코드</label>
          <input
            id="indstrytyCd"
            value={filters.indstrytyCd}
            onChange={(e) => set("indstrytyCd", e.target.value.replace(/[^\d]/g, "").slice(0, 4))}
            placeholder="1468"
            maxLength={4}
          />
        </div>
        <div className="field">
          <label htmlFor="indstrytyNm">업종명</label>
          <input
            id="indstrytyNm"
            value={filters.indstrytyNm}
            onChange={(e) => set("indstrytyNm", e.target.value)}
            placeholder="컴퓨터관련서비스"
          />
        </div>
      </div>
      <p className="hint">나라장터 4자리 업종코드입니다. 예: 전기 0037, SW 1468. 기타 구분은 금액·업종·지역을 쓰지 않습니다.</p>

      <div className="field">
        <label htmlFor="prtcptLmtRgnCd">참가제한지역</label>
        <select
          id="prtcptLmtRgnCd"
          value={filters.prtcptLmtRgnCd}
          onChange={(e) => set("prtcptLmtRgnCd", e.target.value)}
        >
          {REGION_OPTIONS.map((r) => (
            <option key={r.code || "all"} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor="bidMethdNm">입찰방법 (받은 뒤 걸러짐)</label>
        <input
          id="bidMethdNm"
          value={filters.bidMethdNm}
          onChange={(e) => set("bidMethdNm", e.target.value)}
          placeholder="전자입찰"
        />
      </div>
      <div className="field">
        <label htmlFor="cntrctCnclsMthdNm">계약체결방법 (받은 뒤 걸러짐)</label>
        <input
          id="cntrctCnclsMthdNm"
          value={filters.cntrctCnclsMthdNm}
          onChange={(e) => set("cntrctCnclsMthdNm", e.target.value)}
          placeholder="제한경쟁"
        />
      </div>

      <label className="toggle">
        <input
          id="bidClseExcpYn"
          type="checkbox"
          checked={filters.bidClseExcpYn}
          onChange={(e) => set("bidClseExcpYn", e.target.checked)}
        />
        입찰마감 공고 제외
      </label>
      <label className="toggle">
        <input
          id="excludeCancel"
          type="checkbox"
          checked={filters.excludeCancel}
          onChange={(e) => set("excludeCancel", e.target.checked)}
        />
        취소 공고 제외
      </label>

      <div className="actions">
        <button className="primary" type="submit" disabled={loading}>
          {loading ? "조회 중…" : "조회"}
        </button>
        <button className="ghost" type="button" onClick={onReset}>
          초기화
        </button>
        <button className="ghost" type="button" onClick={onOpenSave}>
          환경설정
        </button>
      </div>
    </form>
  );
}
