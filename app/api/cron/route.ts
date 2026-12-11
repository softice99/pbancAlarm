import { timingSafeEqual } from "node:crypto";
import { runScheduledBatch } from "@/lib/notify";
import { allowRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function cronAuthorized(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim() ?? "";
  const header = request.headers.get("authorization") ?? "";
  const presented = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  if (!expected || expected.length !== presented.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(presented));
}

export async function GET(request: Request) {
  if (!allowRequest(request, 8)) {
    return Response.json(
      { error: "요청이 너무 잦습니다." },
      { status: 429, headers: { "cache-control": "private, no-store" } },
    );
  }
  if (!process.env.CRON_SECRET?.trim()) {
    return Response.json(
      { error: "CRON_SECRET가 설정되어 있지 않습니다." },
      { status: 503, headers: { "cache-control": "private, no-store" } },
    );
  }
  if (!cronAuthorized(request)) {
    return Response.json(
      { error: "배치 호출 권한이 없습니다." },
      { status: 401, headers: { "cache-control": "private, no-store" } },
    );
  }
  const message = await runScheduledBatch();
  return Response.json({ ok: true, message }, { headers: { "cache-control": "private, no-store" } });
}
