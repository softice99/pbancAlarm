import { fetchNotices, parseQuery } from "@/lib/pps";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = parseQuery(url.searchParams);
  if ("error" in parsed) {
    return Response.json({ error: parsed.error }, { status: 400 });
  }

  try {
    const data = await fetchNotices(parsed);
    return Response.json(data, {
      headers: { "cache-control": "private, no-store" },
    });
  } catch {
    return Response.json(
      { error: "공고를 가져오지 못했습니다." },
      { status: 502, headers: { "cache-control": "private, no-store" } },
    );
  }
}
