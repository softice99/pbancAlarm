import { formatDt, formatWon } from "@/lib/format";
import type { FetchError, Notice } from "@/lib/types";

type Props = {
  items: Notice[];
  newKeys: Set<string>;
  loading: boolean;
  sample: boolean;
  truncated: boolean;
  totalCount: number;
  errors: FetchError[];
  fetchedAt: string | null;
};

export function NoticeList({
  items,
  newKeys,
  loading,
  sample,
  truncated,
  totalCount,
  errors,
  fetchedAt,
}: Props) {
  return (
    <section className="list-wrap">
      <div className="list-head">
        <h2>공고 목록</h2>
        <p className="count">
          {items.length}건
          {truncated ? ` · 서버 ${totalCount}건 중 일부` : ""}
        </p>
      </div>

      {sample ? (
        <p className="banner sample">
          공공데이터포털 인증키가 없어 예시 공고를 보여 줍니다. 실제 나라장터 자료가 아닙니다.
        </p>
      ) : null}

      {errors.map((err) => (
        <p key={err.bsnsDiv} className="banner err">
          {labelOf(err.bsnsDiv)}: {err.message}
        </p>
      ))}

      {loading && !items.length ? <p className="loading">공고를 불러오는 중입니다.</p> : null}
      {!loading && !items.length ? (
        <p className="nope">조건에 맞는 공고가 없습니다.{fetchedAt ? " 조건을 바꿔 다시 조회해 보세요." : ""}</p>
      ) : null}

      <div className="cards">
        {items.map((item) => {
          const isNew = newKeys.has(item.key);
          return (
            <article key={item.key} className={isNew ? "card new" : "card"}>
              <div className="card-top">
                <div className="badges">
                  <span className="badge">{item.bsnsDivNm}</span>
                  {item.ntceKindNm ? <span className="badge muted">{item.ntceKindNm}</span> : null}
                  {item.reNtceYn === "Y" ? <span className="badge muted">재공고</span> : null}
                  {isNew ? <span className="badge warn">새 공고</span> : null}
                </div>
                <span className="count">
                  {item.bidNtceNo} / {item.bidNtceOrd}
                </span>
              </div>
              <h3>{item.bidNtceNm || "(제목 없음)"}</h3>
              <dl className="meta">
                <dt>공고기관</dt>
                <dd>{item.ntceInsttNm || "—"}</dd>
                <dt>수요기관</dt>
                <dd>{item.dminsttNm || "—"}</dd>
                <dt>추정가격</dt>
                <dd>{formatWon(item.presmptPrce)}</dd>
                <dt>입찰마감</dt>
                <dd>{formatDt(item.bidClseDt)}</dd>
                <dt>게시</dt>
                <dd>{formatDt(item.bidNtceDt)}</dd>
                {item.bidMethdNm ? (
                  <>
                    <dt>입찰방법</dt>
                    <dd>{item.bidMethdNm}</dd>
                  </>
                ) : null}
                {item.prtcptLmtRgnNm ? (
                  <>
                    <dt>지역</dt>
                    <dd>{item.prtcptLmtRgnNm}</dd>
                  </>
                ) : null}
              </dl>
              <div className="card-foot">
                {item.bidNtceDtlUrl ? (
                  <a href={item.bidNtceDtlUrl} target="_blank" rel="noopener noreferrer">
                    나라장터에서 보기
                  </a>
                ) : (
                  <span className="count">상세 링크 없음</span>
                )}
                {item.cntrctCnclsMthdNm ? <span className="count">{item.cntrctCnclsMthdNm}</span> : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function labelOf(id: string) {
  if (id === "servc") return "용역";
  if (id === "cnstwk") return "공사";
  if (id === "thng") return "물품";
  if (id === "frgcpt") return "외자";
  if (id === "etc") return "기타";
  return id;
}
