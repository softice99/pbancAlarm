import { mailedSetCookie, readMailedCookie } from "@/lib/mailed-cookie";
import { parseMailAddresses } from "@/lib/mail";
import { notifyNewNotices, scheduleAlarm } from "@/lib/notify";
import { fetchNotices, parseQuery } from "@/lib/pps";
import { allowRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!allowRequest(request)) {
    return Response.json(
      { error: "요청이 너무 잦습니다. 잠시 후 다시 조회하세요." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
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
    const extraAddresses = parseMailAddresses(request.headers.get("x-pbanc-mail") ?? "");
    const mailed = readMailedCookie(request);
    const mail = await notifyNewNotices(data.items, data.sample, {
      addresses: extraAddresses,
      mailed,
    });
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
