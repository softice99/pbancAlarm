"use client";

import { useEffect, useRef, useState } from "react";
import { ScheduleFields } from "@/components/ScheduleFields";
import { cronToForm, defaultSchedule, formToCron, type ScheduleForm } from "@/lib/schedule";
import type { Filters, SmtpPreview } from "@/lib/types";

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
      setMessage("조건, 조회 주기, 메일 주소를 파일에 저장했습니다.");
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
            <h2 id="save-dialog-title">조건 저장</h2>
            <p className="hint">관리자 비밀번호를 입력해야 저장 화면을 열 수 있습니다.</p>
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
            <h2 id="save-dialog-title">조건 저장</h2>
            <p className="hint">파일에 저장된 조회 주기와 알림 메일을 확인하고 고칠 수 있습니다. 저장하면 조회 조건과 함께 남습니다.</p>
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
