"use client";

import { useEffect, useRef, useState } from "react";
import { ScheduleFields } from "@/components/ScheduleFields";
import { cronToForm, defaultSchedule, formToCron, type ScheduleForm } from "@/lib/schedule";
import { BSNS_DIVS, REGION_OPTIONS, type Filters, type SmtpPreview } from "@/lib/types";

function conditionLines(filters: Filters): string[] {
  const divs = filters.bsnsDivs
    .map((id) => BSNS_DIVS.find((d) => d.id === id)?.label ?? id)
    .join(", ");
  const lines = [`업무구분 ${divs}`];
  if (filters.bidNtceNm) lines.push(`공고명 ${filters.bidNtceNm}`);
  lines.push(filters.inqryDiv === "2" ? "기간 기준 개찰일시" : "기간 기준 공고게시일시");
  if (filters.ntceInsttNm) lines.push(`공고기관 ${filters.ntceInsttNm}`);
  if (filters.dminsttNm) lines.push(`수요기관 ${filters.dminsttNm}`);
  if (filters.presmptPrceBgn || filters.presmptPrceEnd) {
    lines.push(`추정가격 ${filters.presmptPrceBgn || "0"}–${filters.presmptPrceEnd || ""}`);
  }
  if (filters.indstrytyCd || filters.indstrytyNm) {
    lines.push(`업종 ${[filters.indstrytyCd, filters.indstrytyNm].filter(Boolean).join(" ")}`);
  }
  const region = REGION_OPTIONS.find((r) => r.code === filters.prtcptLmtRgnCd)?.label;
  if (filters.prtcptLmtRgnCd && region) lines.push(`참가제한지역 ${region}`);
  if (filters.bidMethdNm) lines.push(`입찰방법 ${filters.bidMethdNm}`);
  if (filters.cntrctCnclsMthdNm) lines.push(`계약체결방법 ${filters.cntrctCnclsMthdNm}`);
  if (filters.bidClseExcpYn) lines.push("입찰마감 공고 제외");
  if (filters.excludeCancel) lines.push("취소 공고 제외");
  return lines;
}

type Step = "password" | "form";

type Props = {
  open: boolean;
  onClose: () => void;
  savedFilters?: Filters | null;
  savedMail?: string[];
  onUnlock: (password: string) => Promise<{
    error?: string;
    mailAddresses?: string[];
    filters?: Filters | null;
    smtp?: SmtpPreview | null;
  }>;
  onSave: (
    password: string,
    mailAddresses: string,
    schedule: { autoPoll: boolean; pollCron: string },
  ) => Promise<{ error?: string }>;
  onTestMail: (password: string, mailAddresses: string) => Promise<{ error?: string; ok?: boolean; message?: string }>;
  saving: boolean;
};

export function SaveDialog({
  open,
  onClose,
  onUnlock,
  onSave,
  onTestMail,
  saving,
  savedFilters = null,
  savedMail = [],
}: Props) {
  const [step, setStep] = useState<Step>("password");
  const [password, setPassword] = useState("");
  const [mailAddresses, setMailAddresses] = useState("");
  const [schedule, setSchedule] = useState<ScheduleForm>(defaultSchedule);
  const [message, setMessage] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [smtp, setSmtp] = useState<SmtpPreview | null>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep("password");
    setPassword("");
    setMailAddresses("");
    setSchedule(defaultSchedule());
    setSmtp(null);
    setMessage("");
    setOk(false);
    const t = window.setTimeout(() => passwordRef.current?.focus(), 50);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const unlock = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await onUnlock(password);
      if (result.error) {
        setOk(false);
        setMessage(result.error);
        return;
      }
      const mails = result.mailAddresses?.length ? result.mailAddresses : savedMail;
      setMailAddresses(mails.join("\n"));
      setSmtp(result.smtp ?? null);
      const loaded = result.filters ?? savedFilters;
      if (loaded) {
        setSchedule(cronToForm(loaded.pollCron, loaded.autoPoll));
      }
      setStep("form");
      setMessage("");
    } finally {
      setBusy(false);
    }
  };

  const testMail = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await onTestMail(password, mailAddresses);
      setOk(Boolean(result.ok));
      setMessage(result.message || result.error || "");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await onSave(password, mailAddresses, {
        autoPoll: schedule.autoPoll,
        pollCron: formToCron(schedule),
      });
      if (result.error) {
        setOk(false);
        setMessage(result.error);
        return;
      }
      setOk(true);
      setMessage("조회 조건, 조회 주기, 메일 주소를 저장했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        {step === "password" ? (
          <>
            <h2 id="save-dialog-title">환경설정</h2>
            <p className="hint">관리자 비밀번호를 입력해야 환경설정을 열 수 있습니다. 저장하면 메인 화면의 조회 조건도 함께 남습니다.</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void unlock();
              }}
            >
              <div className="field">
                <label htmlFor="unlockPassword">관리자 비밀번호</label>
                <input
                  ref={passwordRef}
                  id="unlockPassword"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              {message ? <p className="hint err">{message}</p> : null}
              <div className="actions">
                <button className="primary" type="submit" disabled={busy || !password}>
                  {busy ? "확인 중…" : "확인"}
                </button>
                <button className="ghost" type="button" onClick={onClose}>
                  닫기
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h2 id="save-dialog-title">환경설정</h2>
            <p className="hint">아래 조회 조건과 조회 주기, 알림 메일을 함께 저장합니다. 새로고침하거나 나중에 다시 열어도 이 조건이 남습니다.</p>
            {savedFilters ? (
              <ul className="condition-summary">
                {conditionLines(savedFilters).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
            <section className="smtp-preview">
              <h3>서버 메일 시크릿</h3>
              <p className="hint">앱에 연결된 값입니다. 비밀번호는 표시하지 않습니다. 바꾸려면 앱 시크릿에서 수정하세요.</p>
              <dl>
                <dt>SMTP_HOST</dt>
                <dd>{smtp?.host || "없음"}</dd>
                <dt>SMTP_PORT</dt>
                <dd>{smtp?.port || "없음"}</dd>
                <dt>SMTP_USER</dt>
                <dd>{smtp?.user || "없음"}</dd>
                <dt>SMTP_FROM</dt>
                <dd>{smtp?.from || "없음"}</dd>
                <dt>SMTP_PASS</dt>
                <dd>{smtp?.passSet ? "설정됨" : "없음"}</dd>
                <dt>RESEND_API_KEY</dt>
                <dd>{smtp?.resendSet ? "설정됨" : "없음"}</dd>
                <dt>실제 발송</dt>
                <dd>
                  {smtp?.via === "resend"
                    ? "Resend (HTTPS)"
                    : smtp?.via === "smtp"
                      ? "SMTP"
                      : "없음"}
                </dd>
              </dl>
            </section>
            <ScheduleFields value={schedule} onChange={setSchedule} />
            <div className="field">
              <label htmlFor="mailAddresses">알림 메일 주소</label>
              <textarea
                id="mailAddresses"
                rows={3}
                value={mailAddresses}
                onChange={(e) => setMailAddresses(e.target.value)}
                placeholder="one@example.com"
              />
            </div>
            <p className="hint">줄 또는 쉼표로 구분해 최대 20개. 시험 메일로 수신을 확인한 뒤 저장하세요. 실제 나라장터 조회에서 새로 나온 공고만 알림이 갑니다.</p>
            {message ? <p className={ok ? "hint ok" : "hint err"}>{message}</p> : null}
            <div className="actions">
              <button className="primary" type="button" disabled={busy || saving} onClick={() => void save()}>
                {busy || saving ? "저장 중…" : "저장"}
              </button>
              <button className="ghost" type="button" disabled={busy || !mailAddresses.trim()} onClick={() => void testMail()}>
                시험 메일
              </button>
              <button className="ghost" type="button" onClick={onClose}>
                닫기
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
