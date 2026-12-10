import { useState } from "react";
import {
  BSNS_DIVS,
  POLL_MINUTES_MAX,
  POLL_MINUTES_MIN,
  REGION_OPTIONS,
  type BsnsDiv,
  type Filters,
} from "@/lib/types";

type Props = {
  filters: Filters;
  onChange: (next: Filters) => void;
  onSubmit: () => void;
  onReset: () => void;
  onSave: (password: string) => void;
  mailAddresses: string;
  onMailAddressesChange: (value: string) => void;
  loading: boolean;
  saving: boolean;
  saveMessage: string;
  saveOk: boolean;
};

export function FilterPanel({
  filters,
  onChange,
  onSubmit,
  onReset,
  onSave,
  mailAddresses,
  onMailAddressesChange,
  loading,
  saving,
  saveMessage,
  saveOk,
}: Props) {
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    onChange({ ...filters, [key]: value });
  };

  const toggleDiv = (id: BsnsDiv) => {
    const has = filters.bsnsDivs.includes(id);
    const bsnsDivs = has
      ? filters.bsnsDivs.filter((d) => d !== id)
      : [...filters.bsnsDivs, id];
    set("bsnsDivs", bsnsDivs.length ? bsnsDivs : [id]);
  };
  const [password, setPassword] = useState("");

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
              type="checkbox"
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
      <p className="hint">자동 조회마다 오늘 0시부터 23:59까지로 맞춥니다. 시각은 한국시간입니다.</p>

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
          type="checkbox"
          checked={filters.bidClseExcpYn}
          onChange={(e) => set("bidClseExcpYn", e.target.checked)}
        />
        입찰마감 공고 제외
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          checked={filters.excludeCancel}
          onChange={(e) => set("excludeCancel", e.target.checked)}
        />
        취소 공고 제외
      </label>
      <label className="toggle">
        <input
          type="checkbox"
          checked={filters.autoPoll}
          onChange={(e) => set("autoPoll", e.target.checked)}
        />
        자동 조회
      </label>
      <div className="field">
        <label htmlFor="pollMinutes">자동 조회 간격(분)</label>
        <input
          id="pollMinutes"
          type="number"
          min={POLL_MINUTES_MIN}
          max={POLL_MINUTES_MAX}
          value={filters.pollMinutes}
          onChange={(e) => {
            const n = Number(e.target.value);
            if (!Number.isFinite(n)) return;
            set("pollMinutes", Math.min(POLL_MINUTES_MAX, Math.max(POLL_MINUTES_MIN, Math.round(n))));
          }}
        />
      </div>
      <p className="hint">
        {POLL_MINUTES_MIN}~{POLL_MINUTES_MAX}분. 저장하면 서버 파일에 남고, 이 주기마다 오늘 0시~23:59로 다시 조회합니다.
      </p>

      <div className="actions">
        <button className="primary" type="submit" disabled={loading}>
          {loading ? "조회 중…" : "조회"}
        </button>
        <button className="ghost" type="button" onClick={onReset}>
          초기화
        </button>
      </div>

      <div className="save-box">
        <div className="field">
          <label htmlFor="mailAddresses">알림 메일 주소</label>
          <textarea
            id="mailAddresses"
            rows={3}
            value={mailAddresses}
            onChange={(e) => onMailAddressesChange(e.target.value)}
            placeholder="one@example.com"
          />
        </div>
        <p className="hint">줄 또는 쉼표로 구분해 최대 20개. 조건과 함께 파일로 저장됩니다. SMTP가 서버에 있어야 메일이 나갑니다.</p>
        <div className="field">
          <label htmlFor="adminPassword">관리자 비밀번호</label>
          <input
            id="adminPassword"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <button
          className="primary"
          type="button"
          disabled={saving || !password}
          onClick={() => onSave(password)}
        >
          {saving ? "저장 중…" : "조건 저장"}
        </button>
        {saveMessage ? <p className={saveOk ? "hint ok" : "hint err"}>{saveMessage}</p> : null}
      </div>
    </form>
  );
}
