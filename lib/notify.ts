import nodemailer from "nodemailer";
import { delayToNextCron } from "./cron";
import { formatDt, formatWon, todayRange } from "./format";
import { readMail } from "./mail-store";
import { fetchNotices, filtersToQuery } from "./pps";
import { readSeenKeys, writeSeenKeys } from "./seen-store";
import { readSettings } from "./settings-store";
import type { Notice } from "./types";

type AlarmGlobal = typeof globalThis & {
  __pbancAlarmTimer?: ReturnType<typeof setTimeout>;
  __pbancAlarmBusy?: boolean;
  __pbancMailBusy?: boolean;
};

const g = globalThis as AlarmGlobal;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function smtpReady(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_FROM?.trim());
}

async function sendMail(notices: Notice[], addresses: string[]) {
  const host = process.env.SMTP_HOST?.trim();
  const from = process.env.SMTP_FROM?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!host || !from || !addresses.length) return;

  const port = Number(process.env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
  });

  const lines = notices.slice(0, 30).map((item) => {
    const title = escapeHtml(item.bidNtceNm || "(제목 없음)");
    const url = item.bidNtceDtlUrl;
    const link = url
      ? `<a href="${escapeHtml(url)}">${title}</a>`
      : title;
    return `<li>${link}<br/>${escapeHtml(item.ntceInsttNm || "—")} · 마감 ${escapeHtml(formatDt(item.bidClseDt))} · ${escapeHtml(formatWon(item.presmptPrce))}</li>`;
  });

  await transport.sendMail({
    from,
    to: addresses.join(", "),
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

export async function notifyNewNotices(items: Notice[], sample: boolean) {
  if (sample || !items.length || g.__pbancMailBusy) return;
  g.__pbancMailBusy = true;
  try {
    const mail = await readMail();
    if (!mail.addresses.length || !smtpReady()) return;

    const seen = await readSeenKeys();
    const fresh = items.filter((item) => !seen.has(item.key));
    if (!fresh.length) return;

    try {
      await sendMail(fresh, mail.addresses);
    } catch {
      return;
    }
    for (const item of fresh) seen.add(item.key);
    await writeSeenKeys(seen);
  } finally {
    g.__pbancMailBusy = false;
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
