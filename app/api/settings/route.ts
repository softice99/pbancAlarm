import { timingSafeEqual } from "node:crypto";
import { normalizeFilters } from "@/lib/filters";
import { parseMailAddresses } from "@/lib/mail";
import { readMail, writeMail } from "@/lib/mail-store";
import { mailedClearCookie } from "@/lib/mailed-cookie";
import { batchStatus, isMailConfigured, scheduleAlarm, sendTestMail, smtpPreview } from "@/lib/notify";
import { writeSeenKeys } from "@/lib/seen-store";
import { allowRequest } from "@/lib/rate-limit";
import {
  adminPasswordConfigured,
  readSettings,
  verifyAdminPassword,
  writeSettings,
} from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function bootAuthorized(request: Request): boolean {
  const expected = process.env.PBANC_BOOT ?? "";
  const presented = request.headers.get("x-pbanc-boot") ?? "";
  if (!expected || expected.length !== presented.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(presented));
}

export async function GET(request: Request) {
  if (bootAuthorized(request)) {
    scheduleAlarm();
    return Response.json({ ok: true }, { headers: { "cache-control": "private, no-store" } });
  }

  if (!adminPasswordConfigured()) {
    return Response.json(
      { error: "관리자 비밀번호가 서버에 설정되어 있지 않습니다." },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
  const password = request.headers.get("x-pbanc-admin") ?? "";
  if (!verifyAdminPassword(password)) {
    return Response.json(
      { error: "관리자 비밀번호가 올바르지 않습니다." },
      { status: 401, headers: { "cache-control": "private, no-store" } },
    );
  }

  const saved = await readSettings();
  const mail = await readMail();
  scheduleAlarm();
  return Response.json(
    {
      filters: saved?.filters ?? null,
      savedAt: saved?.savedAt ?? null,
      mailSaved: mail.addresses.length > 0,
      smtpReady: isMailConfigured(),
      batch: await batchStatus(Boolean(saved?.filters.autoPoll)),
    },
    { headers: { "cache-control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  if (!allowRequest(request, 8)) {
    return Response.json(
      { error: "요청이 너무 잦습니다. 잠시 후 다시 저장하세요." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
  }

  if (!adminPasswordConfigured()) {
    return Response.json(
      { error: "관리자 비밀번호가 서버에 설정되어 있지 않습니다." },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "요청 본문이 올바르지 않습니다." }, { status: 400 });
  }

  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const password = typeof record.password === "string" ? record.password : "";
  if (!verifyAdminPassword(password)) {
    return Response.json(
      { error: "비밀번호가 올바르지 않습니다." },
      { status: 403, headers: { "cache-control": "private, no-store" } },
    );
  }

  if (record.testMail === true) {
    const testRaw =
      typeof record.mailAddresses === "string"
        ? record.mailAddresses
        : Array.isArray(record.mailAddresses)
          ? record.mailAddresses.join("\n")
          : "";
    const testAddresses = parseMailAddresses(testRaw);
    const result = await sendTestMail(testAddresses);
    return Response.json(result, {
      status: result.ok ? 200 : 400,
      headers: { "cache-control": "private, no-store" },
    });
  }

  if (!("filters" in record) && !("mailAddresses" in record)) {
    const saved = await readSettings();
    const mail = await readMail();
    return Response.json(
      {
        filters: saved?.filters ?? null,
        savedAt: saved?.savedAt ?? null,
        mailAddresses: mail.addresses,
        mailSaved: mail.addresses.length > 0,
        smtpReady: isMailConfigured(),
        smtp: smtpPreview(),
        batch: await batchStatus(Boolean(saved?.filters.autoPoll)),
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  }

  const mailRaw =
    typeof record.mailAddresses === "string"
      ? record.mailAddresses
      : Array.isArray(record.mailAddresses)
        ? record.mailAddresses.join("\n")
        : "";
  const mailAddresses = parseMailAddresses(mailRaw);
  if (mailRaw.trim() && !mailAddresses.length) {
    return Response.json(
      { error: "올바른 메일 주소를 입력하세요." },
      { status: 400, headers: { "cache-control": "private, no-store" } },
    );
  }

  const filters = normalizeFilters(record.filters);
  try {
    const saved = await writeSettings(filters);
    const mail = await writeMail(mailAddresses);
    await writeSeenKeys(new Set());
    scheduleAlarm();
    return Response.json(
      {
        filters: saved.filters,
        savedAt: saved.savedAt,
        mailAddresses: mail.addresses,
        smtp: smtpPreview(),
      },
      {
        headers: {
          "cache-control": "private, no-store",
          "set-cookie": mailedClearCookie(),
        },
      },
    );
  } catch {
    return Response.json(
      { error: "조건 파일을 저장하지 못했습니다." },
      { status: 500, headers: { "cache-control": "private, no-store" } },
    );
  }
}
