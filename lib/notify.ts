import nodemailer from "nodemailer";
import { delayToNextCron } from "./cron";
import { formatDt, formatWon, todayRange } from "./format";
import { readMail } from "./mail-store";
import { fetchNotices, filtersToQuery } from "./pps";
import { readSeenKeys, writeSeenKeys } from "./seen-store";
import { readSettings } from "./settings-store";
import type { MailNotify, Notice } from "./types";

type AlarmGlobal = typeof globalThis & {
  __pbancAlarmTimer?: ReturnType<typeof setTimeout>;
  __pbancAlarmBusy?: boolean;
  __pbancMailUntil?: number;
};

const g = globalThis as AlarmGlobal;
const MAIL_LOCK_MS = 90_000;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_FROM?.trim());
}

function skip(message: string): MailNotify {
  return { sent: 0, ok: false, message };
}

function sanitizeSmtpError(err: unknown): string {
  const raw = err instanceof Error ? err.message : "메일 서버에 연결하지 못했습니다.";
  return raw.replace(/\b[\w.+-]+@[\w.-]+\b/g, "[주소]").replace(/\s+/g, " ").trim().slice(0, 160);
}

async function sendMail(notices: Notice[], addresses: string[]) {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !from || !addresses.length) {
    throw new Error("SMTP 설정이 없습니다.");
  }

  const port = Number(process.env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: port === 587,
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });

  const lines = notices.slice(0, 30).map((item) => {
    const title = escapeHtml(item.bidNtceNm || "(제목 없음)");
    const url = item.bidNtceDtlUrl;
    const link = url ? `<a href="${escapeHtml(url)}">${title}</a>` : title;
    return `<li>${link}<br/>${escapeHtml(item.ntceInsttNm || "—")} · 마감 ${escapeHtml(formatDt(item.bidClseDt))} · ${escapeHtml(formatWon(item.presmptPrce))}</li>`;
  });

  await transport.sendMail({
    from,
    to: addresses,
    subject: `[나라장터] 새 입찰공고 ${notices.length}건`,
    text: notices
      .slice(0, 30)
      .map(
        (item) =>
          `${item.bidNtceNm}\n${item.ntceInsttNm} · 마감 ${formatDt(item.bidClseDt)}\n${item.bidNtceDtlUrl}`,
      )
      .join("\n\n"),
    html: `<p>조건에 맞는 새 입찰공고 ${notices.length}건입니다.${notices.length > 30 ? " 이 메일에는 30건만 넣었습니다." : ""}</p><ul>${lines.join("")}</ul>`,
  });
}

export async function notifyNewNotices(items: Notice[], sample: boolean): Promise<MailNotify> {
  if (sample) return skip("예시 공고는 메일을 보내지 않습니다.");
  if (!items.length) return skip("조건에 맞는 공고가 없어 메일을 보내지 않았습니다.");
  if (g.__pbancMailUntil && g.__pbancMailUntil > Date.now()) {
    return skip("이전 메일 발송이 아직 끝나지 않았습니다.");
  }

  g.__pbancMailUntil = Date.now() + MAIL_LOCK_MS;
  try {
    const mail = await readMail();
    if (!mail.addresses.length) {
      return skip("저장된 알림 메일 주소가 없습니다. 조건 저장에서 넣어 주세요.");
    }
    if (!isSmtpConfigured()) {
      return skip("서버에 SMTP가 없어 메일을 보내지 않았습니다.");
    }

    const seen = await readSeenKeys();
    const fresh = items.filter((item) => !seen.has(item.key));
    if (!fresh.length) {
      return skip("이미 알린 공고라 메일을 다시 보내지 않았습니다.");
    }

    try {
      await sendMail(fresh, mail.addresses);
    } catch (err) {
      return skip(`메일을 보내지 못했습니다. ${sanitizeSmtpError(err)}`);
    }
    for (const item of fresh) seen.add(item.key);
    await writeSeenKeys(seen);
    return { sent: fresh.length, ok: true, message: `새 공고 ${fresh.length}건을 메일로 보냈습니다.` };
  } finally {
    g.__pbancMailUntil = 0;
  }
}

export async function runSavedAlarm() {
  if (g.__pbancAlarmBusy) return;
  g.__pbancAlarmBusy = true;
  try {
    const saved = await readSettings();
    const mail = await readMail();
    if (!saved || !mail.addresses.length) return;
    if (!process.env.DATA_GO_KR_SERVICE_KEY?.trim()) return;
    const query = filtersToQuery({ ...saved.filters, ...todayRange() });
    if ("error" in query) return;
    const data = await fetchNotices(query);
    await notifyNewNotices(data.items, data.sample);
  } finally {
    g.__pbancAlarmBusy = false;
  }
}

export function scheduleAlarm() {
  void (async () => {
    const saved = await readSettings();
    const mail = await readMail();
    if (g.__pbancAlarmTimer) {
      clearTimeout(g.__pbancAlarmTimer);
      g.__pbancAlarmTimer = undefined;
    }
    if (!saved?.filters.autoPoll || !mail.addresses.length) return;
    const arm = () => {
      const next = delayToNextCron(saved.filters.pollCron);
      if (next == null) return;
      g.__pbancAlarmTimer = setTimeout(() => {
        void runSavedAlarm();
        arm();
      }, next);
    };
    arm();
  })();
}
