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

export function mailedSetCookie(keys: Iterable<string>): string {
  const list = [...new Set(keys)].slice(-80);
  return `${COOKIE}=${encodeURIComponent(list.join(","))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`;
}

export function mailedClearCookie(): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
