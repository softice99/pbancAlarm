"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FilterPanel, readFiltersFromPanel } from "@/components/FilterPanel";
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
  const [hydrated, setHydrated] = useState(() => Boolean(initialFilters));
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
  const primed = useRef(false);
  const seen = useRef<Set<string>>(new Set());
  const filtersRef = useRef(filters);
  const dirty = useRef(false);
  const hadInitial = useRef(Boolean(initialFilters));
  const saveOpenRef = useRef(false);

  const commitFilters = useCallback((next: Filters) => {
    if (saveOpenRef.current) return;
    filtersRef.current = next;
    setFilters(next);
  }, []);

  const updateFilters = useCallback((update: (prev: Filters) => Filters) => {
    dirty.current = true;
    setFilters((prev) => {
      const next = update(prev);
      filtersRef.current = next;
      return next;
    });
  }, []);

  const applyStatus = useCallback((json: {
    filters?: Filters | null;
    mailAddresses?: string[];
    mailSaved?: boolean;
    smtpReady?: boolean;
    batch?: BatchStatus;
  }, opts?: { replaceFilters?: boolean }) => {
    if (json.batch) setBatch(json.batch);
    const mails = json.mailAddresses ?? [];
    if (mails.length) setSavedMails(mails);
    const saved = json.mailSaved ?? mails.length > 0;
    if (json.smtpReady === false) {
      setMailHint("서버에 SMTP가 없어 메일을 보내지 않습니다.");
      setMailOk(false);
    } else if (!saved) {
      setMailHint("알림 메일 주소가 저장되어 있지 않습니다. 환경설정에서 넣어 주세요.");
      setMailOk(false);
    } else {
      setMailHint("알림 메일이 저장되어 있습니다. 주소는 환경설정에서 비밀번호를 입력하면 볼 수 있습니다.");
      setMailOk(true);
    }
    if (opts?.replaceFilters && json.filters && !dirty.current && !saveOpenRef.current) {
      const range = todayRange();
      commitFilters({ ...normalizeFilters(json.filters), bgn: range.bgn, end: range.end });
    }
  }, [commitFilters]);

  useEffect(() => {
    seen.current = loadSeen();
    let cancel = false;
    void (async () => {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        const json = (await res.json()) as {
          filters?: Filters | null;
          mailSaved?: boolean;
          smtpReady?: boolean;
          batch?: BatchStatus;
        };
        if (!cancel && res.ok) applyStatus(json, { replaceFilters: !hadInitial.current });
      } catch {
        /* 저장이 없으면 화면에 있는 조건 그대로 조회합니다. */
      } finally {
        if (!cancel) setHydrated(true);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [applyStatus]);

  useEffect(() => {
    if (!hydrated) return;
    let cancel = false;
    const pull = async () => {
      if (cancel || document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (!res.ok || cancel) return;
        const json = (await res.json()) as { batch?: BatchStatus };
        if (json.batch) setBatch(json.batch);
      } catch {
        /* 다음 주기에 다시 읽습니다. */
      }
    };
    const timer = window.setInterval(() => void pull(), 10_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void pull();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancel = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [hydrated]);

  const runFetch = useCallback(async (_next: Filters, rollToday: boolean, opts?: { notify?: boolean }) => {
    const base = filtersRef.current;
    const used = rollToday ? { ...base, ...todayRange() } : base;
    if (rollToday && !saveOpenRef.current && (used.bgn !== base.bgn || used.end !== base.end)) {
      commitFilters(used);
    }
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

    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/notices?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as NoticesResponse & { error?: string };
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
  }, [commitFilters]);

  useEffect(() => {
    if (!hydrated) return;
    void runFetch(filtersRef.current, true);
  }, [hydrated, runFetch]);

  useEffect(() => {
    if (!hydrated || !filters.autoPoll) return;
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
  }, [hydrated, filters.autoPoll, filters.pollCron, runFetch]);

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
          onChange={updateFilters}
          onSubmit={() => void runFetch(filtersRef.current, false)}
          onReset={() => {
            dirty.current = true;
            const next = defaultFilters();
            commitFilters(next);
            void runFetch(next, false);
          }}
          onOpenSave={() => {
            const snap = readFiltersFromPanel(filtersRef.current);
            dirty.current = true;
            filtersRef.current = snap;
            setFilters(snap);
            saveOpenRef.current = true;
            setSaveOpen(true);
          }}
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
        onClose={() => {
          saveOpenRef.current = false;
          setSaveOpen(false);
        }}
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
            applyStatus(json);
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
          const panel = readFiltersFromPanel(filtersRef.current);
          const next = {
            ...panel,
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
            const storedMail = json.mailAddresses ?? parseMailAddresses(mailAddresses);
            setSavedMails(storedMail);
            if (storedMail.length) {
              setMailHint("알림 메일 주소를 저장했습니다. 서버가 켜져 있는 동안 저장된 주기로 메일을 보냅니다.");
              setMailOk(true);
            } else {
              setMailHint("알림 메일 주소가 저장되어 있지 않습니다. 환경설정에서 넣어 주세요.");
              setMailOk(false);
            }
            dirty.current = true;
            const saved = json.filters ? normalizeFilters(json.filters) : next;
            filtersRef.current = saved;
            setFilters(saved);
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
