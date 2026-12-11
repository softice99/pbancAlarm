const COOKIE = "pbanc_mailed";

export function readMailedCookie(request: Request): Set<string> {
  const header = request.headers.get("cookie") ?? "";
  const match = header.match(/(?:^|;\s*)pbanc_mailed=([^;]*)/);
  if (!match?.[1]) return new Set();
  try {
    return new Set(
      decodeURIComponent(match[1])
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    );
  } catch {
    return new Set();
  }
}

function cookieSuffix(): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Lax${secure}`;
}

export function mailedSetCookie(keys: Iterable<string>): string {
  const list = [...new Set(keys)].slice(-80);
  return `${COOKIE}=${encodeURIComponent(list.join(","))}; ${cookieSuffix()}; Max-Age=2592000`;
}

export function mailedClearCookie(): string {
  return `${COOKIE}=; ${cookieSuffix()}; Max-Age=0`;
}
