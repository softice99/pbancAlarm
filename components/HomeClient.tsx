"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FilterPanel } from "@/components/FilterPanel";
import { NoticeList } from "@/components/NoticeList";
import { SaveDialog } from "@/components/SaveDialog";
import { delayToNextCron } from "@/lib/cron";
import { defaultFilters, loadSeen, normalizeFilters, saveSeen } from "@/lib/filters";
import { formatStamp, rangeDays, todayRange } from "@/lib/format";
import { parseMailAddresses } from "@/lib/mail";
import { describeCron } from "@/lib/schedule";
import type { BatchStatus, Filters, NoticesResponse, SmtpPreview } from "@/lib/types";

type Props = {
  initialFilters?: Filters | null;
};

export function HomeClient({ initialFilters = null }: Props) {
  const [filters, setFilters] = useState<Filters>(() =>
    initialFilters ? { ...initialFilters, ...todayRange() } : defaultFilters(),
  );
  const [savedMails, setSavedMails] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<NoticesResponse | null>(null);
  const [error, setError] = useState("");
  const [newKeys, setNewKeys] = useState<Set<string>>(new Set());
  const [newCount, setNewCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [mailHint, setMailHint] = useState("");
  const [mailOk, setMailOk] = useState(false);
  const [batch, setBatch] = useState<BatchStatus | null>(null);
  const [gate, setGate] = useState("");
  const [queryPassword, setQueryPassword] = useState("");
  const primed = useRef(false);
  const seen = useRef<Set<string>>(new Set());
  const filtersRef = useRef(filters);
  const passwordRef = useRef("");

  const rememberPassword = useCallback((password: string) => {
    passwordRef.current = password;
    setQueryPassword(password);
  }, []);

  const applyUnlocked = useCallback((json: {
    filters?: Filters | null;
    mailAddresses?: string[];
    mailSaved?: boolean;
    smtpReady?: boolean;
    batch?: BatchStatus;
  }) => {
    const range = todayRange();
    if (json.batch) setBatch(json.batch);
    const mails = json.mailAddresses ?? [];
    if (mails.length) setSavedMails(mails);
    const saved = json.mailSaved ?? mails.length > 0;
    if (json.smtpReady === false) {
      setMailHint("서버에 SMTP가 없어 메일을 보내지 않습니다.");
      setMailOk(false);
    } else if (!saved) {
      setMailHint("알림 메일 주소가 저장되어 있지 않습니다. 조건 저장에서 넣어 주세요.");
      setMailOk(false);
    } else {
      setMailHint("알림 메일이 저장되어 있습니다. 주소는 조건 저장에서 비밀번호를 입력하면 볼 수 있습니다.");
      setMailOk(true);
    }
    if (json.filters) {
      const next = { ...normalizeFilters(json.filters), bgn: range.bgn, end: range.end };
      setFilters(next);
      filtersRef.current = next;
    }
  }, []);

  useEffect(() => {
    seen.current = loadSeen();
    setFilters((prev) => {
      const next = { ...prev, ...todayRange() };
      filtersRef.current = next;
      return next;
    });
    setHydrated(true);
  }, []);

  useEffect(() => {
    filtersRef.current = filters;
  }, [filters]);

  const runFetch = useCallback(async (next: Filters, rollToday: boolean, opts?: { notify?: boolean }) => {
    const used = rollToday ? { ...next, ...todayRange() } : next;
    if (rollToday) setFilters(used);
    const days = rangeDays(used.bgn, used.end);
    if (days == null) {
      setError("조회 기간을 확인하세요.");
      return;
    }
    if (days > 7) {
      setError("조회 기간은 최대 7일입니다.");
      return;
    }
    if (!used.bsnsDivs.length) {
      setError("업무구분을 하나 이상 고르세요.");
      return;
    }

    const params = new URLSearchParams();
    params.set("bsnsDivs", used.bsnsDivs.join(","));
    params.set("inqryDiv", used.inqryDiv);
    params.set("bgn", used.bgn);
    params.set("end", used.end);
    if (used.bidNtceNm) params.set("bidNtceNm", used.bidNtceNm);
    if (used.ntceInsttNm) params.set("ntceInsttNm", used.ntceInsttNm);
    if (used.dminsttNm) params.set("dminsttNm", used.dminsttNm);
    if (used.presmptPrceBgn) params.set("presmptPrceBgn", used.presmptPrceBgn);
    if (used.presmptPrceEnd) params.set("presmptPrceEnd", used.presmptPrceEnd);
    if (used.indstrytyCd) params.set("indstrytyCd", used.indstrytyCd);
    if (used.indstrytyNm) params.set("indstrytyNm", used.indstrytyNm);
    if (used.prtcptLmtRgnCd) params.set("prtcptLmtRgnCd", used.prtcptLmtRgnCd);
    params.set("bidClseExcpYn", used.bidClseExcpYn ? "Y" : "N");
    params.set("excludeCancel", used.excludeCancel ? "Y" : "N");
    if (used.bidMethdNm) params.set("bidMethdNm", used.bidMethdNm);
    if (used.cntrctCnclsMthdNm) params.set("cntrctCnclsMthdNm", used.cntrctCnclsMthdNm);
    if (opts?.notify === false) params.set("mail", "0");

    const password = passwordRef.current;
    if (!password) {
      setError("조회하려면 관리자 비밀번호를 입력하세요.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/notices?${params.toString()}`, {
        cache: "no-store",
        headers: { "x-pbanc-admin": password },
      });
      const json = (await res.json()) as NoticesResponse & { error?: string };
      if (res.status === 401 || res.status === 403) {
        passwordRef.current = "";
        setQueryPassword("");
        setError(json.error || "관리자 비밀번호가 올바르지 않습니다.");
        return;
      }
      if (!res.ok) {
        setError(json.error || "조회에 실패했습니다.");
        return;
      }
      if (opts?.notify !== false && json.mail?.message) {
        setMailHint(json.mail.message);
        setMailOk(Boolean(json.mail.ok));
      }
      const incoming = new Set<string>();
      if (primed.current) {
        for (const item of json.items) {
          if (!seen.current.has(item.key)) incoming.add(item.key);
        }
        setNewCount(incoming.size);
        setNewKeys(incoming);
      } else {
        primed.current = true;
        setNewCount(0);
        setNewKeys(new Set());
      }
      for (const item of json.items) seen.current.add(item.key);
      saveSeen(seen.current);
      setData(json);
    } catch {
      setError("서버에 연결하지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || !queryPassword) return;
    void runFetch(filtersRef.current, true);
  }, [hydrated, queryPassword, runFetch]);

  useEffect(() => {
    if (!hydrated || !queryPassword || !filters.autoPoll) return;
    let timeout = 0;
    const arm = () => {
      const wait = delayToNextCron(filtersRef.current.pollCron);
      if (wait == null) return;
      timeout = window.setTimeout(() => {
        void runFetch(filtersRef.current, true, { notify: false });
        arm();
      }, wait);
    };
    arm();
    return () => window.clearTimeout(timeout);
  }, [hydrated, queryPassword, filters.autoPoll, filters.pollCron, runFetch]);

  return (
    <main className="page">
      <header className="top">
        <div>
          <p className="kicker">조달청 나라장터</p>
          <h1>입찰공고 조회</h1>
          <p className="lede">저장한 조건으로 공고를 조회합니다. 웹 서버가 켜져 있는 동안 저장된 주기로 조회해 메일을 보냅니다.</p>
        </div>
        <p className="status">
          {loading ? (
            <strong>조회 중</strong>
          ) : data ? (
            <>
              마지막 조회 <strong>{formatStamp(data.fetchedAt)}</strong>
            </>
          ) : (
            "아직 조회 전"
          )}
          {hydrated ? ` · ${describeCron(filters.pollCron, filters.autoPoll)}` : null}
          {filters.autoPoll ? " · 서버 배치" : null}
        </p>
      </header>

      {queryPassword ? null : (
        <form
          className="gate"
          onSubmit={(event) => {
            event.preventDefault();
            if (!gate) {
              setError("조회하려면 관리자 비밀번호를 입력하세요.");
              return;
            }
            setError("");
            void (async () => {
              try {
                const res = await fetch("/api/settings", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ password: gate }),
                });
                const json = (await res.json()) as {
                  error?: string;
                  filters?: Filters | null;
                  mailAddresses?: string[];
                  mailSaved?: boolean;
                  smtpReady?: boolean;
                  batch?: BatchStatus;
                };
                if (!res.ok) {
                  setError(json.error || "관리자 비밀번호가 올바르지 않습니다.");
                  return;
                }
                applyUnlocked(json);
                rememberPassword(gate);
              } catch {
                setError("서버에 연결하지 못했습니다.");
              }
            })();
          }}
        >
          <p>공고 조회는 관리자 비밀번호가 있어야 합니다. 메일 주소도 조건 저장에서만 볼 수 있습니다.</p>
          <label htmlFor="query-password">관리자 비밀번호</label>
          <input
            id="query-password"
            type="password"
            autoComplete="current-password"
            value={gate}
            onChange={(event) => setGate(event.target.value)}
          />
          <button className="primary" type="submit">
            조회
          </button>
        </form>
      )}
      {error ? <p className="banner err">{error}</p> : null}
      {mailHint ? <p className={mailOk ? "banner new" : "banner sample"}>{mailHint}</p> : null}
      {batch?.lastAt ? (
        <p className="banner sample">
          마지막 서버 배치 {formatStamp(batch.lastAt)}
          {batch.message ? ` · ${batch.message}` : ""}
        </p>
      ) : null}
      {newCount > 0 ? <p className="banner new">새 공고 {newCount}건이 올라왔습니다.</p> : null}

      <div className="layout">
        <FilterPanel
          filters={filters}
          onChange={setFilters}
          onSubmit={() => void runFetch(filters, false)}
          onReset={() => {
            const next = defaultFilters();
            setFilters(next);
            void runFetch(next, false);
          }}
          onOpenSave={() => setSaveOpen(true)}
          loading={loading}
        />
        <NoticeList
          items={data?.items ?? []}
          newKeys={newKeys}
          loading={loading}
          sample={Boolean(data?.sample)}
          truncated={Boolean(data?.truncated)}
          totalCount={data?.totalCount ?? 0}
          errors={data?.errors ?? []}
          fetchedAt={data?.fetchedAt ?? null}
        />
      </div>
      <SaveDialog
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        saving={saving}
        savedFilters={filters}
        savedMail={savedMails}
        onTestMail={async (password, mailAddresses) => {
          try {
            const res = await fetch("/api/settings", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ password, testMail: true, mailAddresses }),
            });
            const json = (await res.json()) as { error?: string; ok?: boolean; message?: string };
            if (!res.ok) return { error: json.message || json.error || "시험 메일을 보내지 못했습니다.", ok: false, message: json.message || json.error };
            return { ok: true, message: json.message || "시험 메일을 보냈습니다." };
          } catch {
            return { error: "서버에 연결하지 못했습니다.", ok: false };
          }
        }}
        onUnlock={async (password) => {
          try {
            const res = await fetch("/api/settings", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ password }),
            });
            const json = (await res.json()) as {
              error?: string;
              mailAddresses?: string[];
              mailSaved?: boolean;
              smtpReady?: boolean;
              filters?: Filters | null;
              smtp?: SmtpPreview | null;
              batch?: BatchStatus;
            };
            if (!res.ok) return { error: json.error || "비밀번호가 올바르지 않습니다." };
            applyUnlocked(json);
            rememberPassword(password);
            return {
              mailAddresses: json.mailAddresses ?? [],
              filters: json.filters ? normalizeFilters(json.filters) : null,
              smtp: json.smtp ?? null,
            };
          } catch {
            return { error: "서버에 연결하지 못했습니다." };
          }
        }}
        onSave={async (password, mailAddresses, schedule) => {
          setSaving(true);
          const next = {
            ...filters,
            autoPoll: schedule.autoPoll,
            pollCron: schedule.pollCron,
          };
          try {
            const res = await fetch("/api/settings", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ password, filters: next, mailAddresses }),
            });
            const json = (await res.json()) as {
              error?: string;
              filters?: Filters;
              mailAddresses?: string[];
            };
            if (!res.ok) return { error: json.error || "저장에 실패했습니다." };
            rememberPassword(password);
            const storedMail = json.mailAddresses ?? parseMailAddresses(mailAddresses);
            setSavedMails(storedMail);
            if (storedMail.length) {
              setMailHint("알림 메일 주소를 저장했습니다. 서버가 켜져 있는 동안 저장된 주기로 메일을 보냅니다.");
              setMailOk(true);
            } else {
              setMailHint("알림 메일 주소가 저장되어 있지 않습니다. 조건 저장에서 넣어 주세요.");
              setMailOk(false);
            }
            if (json.filters) {
              const saved = normalizeFilters(json.filters);
              setFilters(saved);
              filtersRef.current = saved;
            } else {
              setFilters(next);
              filtersRef.current = next;
            }
            return {};
          } catch {
            return { error: "서버에 연결하지 못했습니다." };
          } finally {
            setSaving(false);
          }
        }}
      />
    </main>
  );
}
