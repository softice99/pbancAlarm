import { createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { normalizeFilters } from "./filters";
import type { Filters } from "./types";

const FILE_NAME = "settings.json";
const CANDIDATES = [
  join(process.cwd(), "data", FILE_NAME),
  join("/tmp", "pbanc-alarm-settings.json"),
];

export type StoredSettings = {
  filters: Filters;
  savedAt: string;
};

function passwordOk(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD?.trim() ?? "";
  if (!expected || !input) return false;
  const a = createHash("sha256").update(input, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

export function adminPasswordConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD?.trim());
}

export function verifyAdminPassword(input: string): boolean {
  return passwordOk(input);
}

async function readAt(path: string): Promise<StoredSettings | null> {
  try {
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw) as { filters?: unknown; savedAt?: unknown };
    return {
      filters: normalizeFilters(parsed.filters),
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function readSettings(): Promise<StoredSettings | null> {
  for (const path of CANDIDATES) {
    const data = await readAt(path);
    if (data) return data;
  }
  return null;
}

export async function writeSettings(filters: Filters): Promise<StoredSettings> {
  const payload: StoredSettings = {
    filters: normalizeFilters(filters),
    savedAt: new Date().toISOString(),
  };
  const body = `${JSON.stringify(payload, null, 2)}\n`;
  let lastError: unknown;
  for (const path of CANDIDATES) {
    try {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, body, { encoding: "utf8", mode: 0o600 });
      return payload;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("조건 파일을 저장하지 못했습니다.");
}
