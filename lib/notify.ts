import nodemailer from "nodemailer";
import { cronMatchesAt } from "./cron";
import { formatDt, formatWon, todayRange } from "./format";
import { readMail } from "./mail-store";
import { claimBatchSlot, readState, stateTime, writeBatchResult } from "./persist";
import { fetchNotices, filtersToQuery } from "./pps";
import { readSeenKeys, writeSeenKeys } from "./seen-store";
import { readSettings } from "./settings-store";
import type { BatchStatus, MailNotify, Notice, SmtpPreview } from "./types";

type AlarmGlobal = typeof globalThis & {
  __pbancBatchStarted?: boolean;
  __pbancBatchTimer?: ReturnType<typeof setInterval>;
  __pbancLastSlot?: number;
  __pbancLastRunAt?: string;
  __pbancLastRunMessage?: string;
  __pbancAlarmBusy?: boolean;
  __pbancMailUntil?: number;
};

const g = globalThis as AlarmGlobal;
const MAIL_LOCK_MS = 90_000;

type MailBody = {
  subject: string;
  text: string;
  html: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_FROM?.trim());
}

export function isMailConfigured(): boolean {
  return isResendConfigured() || isSmtpConfigured();
}

export function smtpPreview(): SmtpPreview {
  const host = process.env.SMTP_HOST?.trim() ?? "";
  const port = process.env.SMTP_PORT?.trim() || (host ? "587" : "");
  const user = process.env.SMTP_USER?.trim() ?? "";
  const from = process.env.SMTP_FROM?.trim() ?? "";
  const passSet = Boolean(process.env.SMTP_PASS?.trim());
  const resendSet = isResendConfigured();
  return {
    host,
    port,
    user,
    from,
    passSet,
    resendSet,
    via: resendSet ? "resend" : isSmtpConfigured() ? "smtp" : "none",
  };
}

function skip(message: string): MailNotify {
  return { sent: 0, ok: false, message };
}

function sanitizeSmtpError(err: unknown): string {
  const raw = err instanceof Error ? err.message : "메일 서버에 연결하지 못했습니다.";
  if (/535|BadCredentials|Username and Password not accepted|Invalid login/i.test(raw)) {
    return "Gmail이 계정 또는 비밀번호를 거절했습니다. 일반 비밀번호가 아니라 Google 앱 비밀번호(16자리, 공백 없이)를 SMTP_PASS에 넣으세요.";
  }
  return raw.replace(/\b[\w.+-]+@[\w.-]+\b/g, "[주소]").replace(/\s+/g, " ").trim().slice(0, 180);
}

function isConnError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  const code = err && typeof err === "object" && "code" in err ? String((err as { code?: unknown }).code) : "";
  return /ETIMEDOUT|ECONNREFUSED|ESOCKET|ECONNECTION|ENOTFOUND|EAI_AGAIN|Greeting never received|timeout/i.test(
    `${code} ${msg}`,
  );
}

function noticeBody(notices: Notice[]): MailBody {
  const lines = notices.slice(0, 30).map((item) => {
    const title = escapeHtml(item.bidNtceNm || "(제목 없음)");
    const url = item.bidNtceDtlUrl;
    const link = url ? `<a href="${escapeHtml(url)}">${title}</a>` : title;
    return `<li>${link}<br/>${escapeHtml(item.ntceInsttNm || "—")} · 마감 ${escapeHtml(formatDt(item.bidClseDt))} · ${escapeHtml(formatWon(item.presmptPrce))}</li>`;
  });
  return {
    subject: `[나라장터] 새 입찰공고 ${notices.length}건`,
    text: notices
      .slice(0, 30)
      .map(
        (item) =>
          `${item.bidNtceNm}\n${item.ntceInsttNm} · 마감 ${formatDt(item.bidClseDt)}\n${item.bidNtceDtlUrl}`,
      )
      .join("\n\n"),
    html: `<p>조건에 맞는 새 입찰공고 ${notices.length}건입니다.${notices.length > 30 ? " 이 메일에는 30건만 넣었습니다." : ""}</p><ul>${lines.join("")}</ul>`,
  };
}

async function sendResend(from: string, addresses: string[], body: MailBody) {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) throw new Error("RESEND_API_KEY가 없습니다.");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: addresses,
      subject: body.subject,
      text: body.text,
      html: body.html,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    let detail = text.slice(0, 160);
    try {
      const json = JSON.parse(text) as { message?: string };
      if (json.message) detail = json.message;
    } catch {
      /* keep text */
    }
    throw new Error(detail);
  }
}

async function sendSmtp(from: string, addresses: string[], body: MailBody) {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, "").trim();
  if (!host) throw new Error("SMTP 설정이 없습니다.");
  const port = Number(process.env.SMTP_PORT) || 587;
  const auth = user && pass ? { user, pass } : undefined;
  const timeouts = {
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 15_000,
  } as const;
  const transport = nodemailer.createTransport(
    /gmail\.com$/i.test(host)
      ? { service: "gmail", auth, ...timeouts }
      : {
          host,
          port,
          secure: port === 465,
          auth,
          tls: { minVersion: "TLSv1.2" },
          ...timeouts,
        },
  );
  await transport.sendMail({
    from,
    to: addresses,
    subject: body.subject,
    text: body.text,
    html: body.html,
  });
}

async function deliver(addresses: string[], body: MailBody) {
  const from = process.env.SMTP_FROM?.trim();
  if (!from) throw new Error("보내는 주소(SMTP_FROM)가 없습니다.");
  if (isResendConfigured()) {
    await sendResend(from, addresses, body);
    return;
  }
  try {
    await sendSmtp(from, addresses, body);
  } catch (err) {
    if (isConnError(err)) {
      throw new Error(
        `${sanitizeSmtpError(err)} 이 호스트는 SMTP(587/465)가 막혀 있을 수 있습니다. HTTPS 메일 키(Resend)를 앱 시크릿에 넣으면 보낼 수 있습니다.`,
      );
    }
    throw err;
  }
}

export async function sendTestMail(addresses: string[]): Promise<MailNotify> {
  if (!addresses.length) return skip("시험 메일을 받을 주소를 입력하세요.");
  if (!isMailConfigured()) return skip("서버에 메일 설정이 없습니다. SMTP 또는 Resend 키를 넣어 주세요.");
  try {
    await deliver(addresses, {
      subject: "[나라장터] 알림 메일 시험",
      text: "알림 메일이 이 주소로 도착하는지 확인하는 시험 메일입니다. 이 메일이 보이면 설정이 된 것입니다.",
      html: "<p>알림 메일이 이 주소로 도착하는지 확인하는 시험 메일입니다. 이 메일이 보이면 설정이 된 것입니다.</p>",
    });
    return { sent: 1, ok: true, message: "시험 메일을 보냈습니다. 받은편지함과 스팸함을 확인하세요." };
  } catch (err) {
    return skip(`시험 메일을 보내지 못했습니다. ${sanitizeSmtpError(err)}`);
  }
}

export async function notifyNewNotices(
  items: Notice[],
  sample: boolean,
  extra?: { mailed?: Set<string> },
): Promise<MailNotify & { mailedKeys: string[] }> {
  const empty = (message: string): MailNotify & { mailedKeys: string[] } => ({
    ...skip(message),
    mailedKeys: [...(extra?.mailed ?? [])],
  });

  if (sample) return empty("예시 공고는 메일을 보내지 않습니다. 공공데이터포털 키가 있는 실제 조회에서만 메일이 갑니다.");
  if (!items.length) return empty("조건에 맞는 공고가 없어 메일을 보내지 않았습니다.");
  if (g.__pbancMailUntil && g.__pbancMailUntil > Date.now()) {
    return empty("이전 메일 발송이 아직 끝나지 않았습니다.");
  }

  g.__pbancMailUntil = Date.now() + MAIL_LOCK_MS;
  try {
    const stored = await readMail();
    const addresses = stored.addresses;
    if (!addresses.length) {
      return empty("저장된 알림 메일 주소가 없습니다. 조건 저장에서 넣어 주세요.");
    }
    if (!isMailConfigured()) {
      return empty("서버에 메일 설정이 없어 메일을 보내지 않았습니다.");
    }

    const seen = await readSeenKeys();
    for (const key of extra?.mailed ?? []) seen.add(key);
    const fresh = items.filter((item) => !seen.has(item.key));
    if (!fresh.length) {
      return empty("이미 알린 공고라 메일을 다시 보내지 않았습니다. 조건 저장에서 시험 메일로 수신을 확인할 수 있습니다.");
    }

    try {
      await deliver(addresses, noticeBody(fresh));
    } catch (err) {
      return empty(`메일을 보내지 못했습니다. ${sanitizeSmtpError(err)}`);
    }
    for (const item of fresh) seen.add(item.key);
    await writeSeenKeys(seen);
    return {
      sent: fresh.length,
      ok: true,
      message: `새 공고 ${fresh.length}건을 메일로 보냈습니다.`,
      mailedKeys: [...seen],
    };
  } finally {
    g.__pbancMailUntil = 0;
  }
}

export async function runSavedAlarm(): Promise<string> {
  if (g.__pbancAlarmBusy) return "이전 배치가 아직 실행 중입니다.";
  g.__pbancAlarmBusy = true;
  try {
    const saved = await readSettings();
    if (!saved) return "저장된 조회 조건이 없습니다.";
    if (!saved.filters.autoPoll) return "자동 조회가 꺼져 있습니다.";
    if (!process.env.DATA_GO_KR_SERVICE_KEY?.trim()) {
      return "공공데이터포털 키가 없어 배치를 건너뜁니다.";
    }
    const query = filtersToQuery({ ...saved.filters, ...todayRange() });
    if ("error" in query) return query.error;
    const data = await fetchNotices(query);
    const mail = await readMail();
    if (!mail.addresses.length) {
      return "조회는 했지만 저장된 알림 메일이 없어 보내지 않았습니다.";
    }
    const result = await notifyNewNotices(data.items, data.sample);
    return result.message;
  } catch {
    return "배치 조회에 실패했습니다.";
  } finally {
    g.__pbancAlarmBusy = false;
  }
}

export async function runScheduledBatch(): Promise<string> {
  const saved = await readSettings();
  if (!saved?.filters.autoPoll) return "자동 조회가 꺼져 있습니다.";
  if (!cronMatchesAt(saved.filters.pollCron)) return "이번 분은 저장된 주기가 아닙니다.";
  const slot = Math.floor(Date.now() / 60_000);
  if (g.__pbancLastSlot === slot) return "이 분은 이미 실행했습니다.";
  if (!(await claimBatchSlot(slot))) {
    g.__pbancLastSlot = slot;
    return "이 분은 이미 실행했습니다.";
  }
  g.__pbancLastSlot = slot;
  const message = await runSavedAlarm();
  g.__pbancLastRunAt = new Date().toISOString();
  g.__pbancLastRunMessage = message;
  await writeBatchResult(message);
  return message;
}

async function tickSavedAlarm() {
  await runScheduledBatch();
}

export function startBatchLoop() {
  if (g.__pbancBatchStarted) return;
  g.__pbancBatchStarted = true;
  const pulse = () => {
    void tickSavedAlarm().catch(() => {
      /* 다음 주기에 다시 시도 */
    });
  };
  g.__pbancBatchTimer = setInterval(pulse, 15_000);
  pulse();
}

export function scheduleAlarm() {
  startBatchLoop();
}

export async function batchStatus(enabled: boolean): Promise<BatchStatus> {
  const row = await readState();
  const storedAt = stateTime(row?.last_batch_at);
  return {
    enabled,
    lastAt: storedAt || g.__pbancLastRunAt || null,
    message: row?.last_batch_message || g.__pbancLastRunMessage || "",
  };
}
