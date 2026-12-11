import { mailedSetCookie, readMailedCookie } from "@/lib/mailed-cookie";
import { notifyNewNotices, scheduleAlarm } from "@/lib/notify";
import { fetchNotices, parseQuery } from "@/lib/pps";
import { allowRequest } from "@/lib/rate-limit";
import { adminPasswordConfigured, verifyAdminPassword } from "@/lib/settings-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!allowRequest(request)) {
    return Response.json(
      { error: "요청이 너무 잦습니다. 잠시 후 다시 조회하세요." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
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

  const url = new URL(request.url);
  const parsed = parseQuery(url.searchParams);
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const data = await fetchNotices(parsed);
    scheduleAlarm();
    const skipMail = url.searchParams.get("mail") === "0";
    const mailed = readMailedCookie(request);
    const mail = skipMail
      ? { sent: 0, ok: true, message: "", mailedKeys: [...mailed] }
      : await notifyNewNotices(data.items, data.sample, { mailed });
    return Response.json(
      { ...data, mail: { sent: mail.sent, ok: mail.ok, message: mail.message } },
      {
        headers: {
          "cache-control": "private, no-store",
          "set-cookie": mailedSetCookie(mail.mailedKeys),
        },
      },
    );
  } catch {
    return Response.json(
      { error: "공고를 가져오지 못했습니다." },
      { status: 502, headers: { "cache-control": "private, no-store" } },
    );
  }
}
