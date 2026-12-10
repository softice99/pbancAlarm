const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ADDR = 20;

export function parseMailAddresses(raw: unknown): string[] {
  const chunks = Array.isArray(raw) ? raw.map((v) => String(v)) : [String(raw ?? "")];
  const parts = chunks
    .join("\n")
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const uniq: string[] = [];
  for (const part of parts) {
    if (!EMAIL.test(part) || uniq.includes(part)) continue;
    uniq.push(part);
    if (uniq.length >= MAX_ADDR) break;
  }
  return uniq;
}
