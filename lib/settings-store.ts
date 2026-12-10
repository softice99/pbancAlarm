import { createHash, timingSafeEqual } from "node:crypto";
import { normalizeFilters } from "./filters";
import { readJsonFile, writeJsonFile } from "./json-file";
import type { Filters } from "./types";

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

export async function readSettings(): Promise<StoredSettings | null> {
  const data = await readJsonFile<{ filters?: unknown; savedAt?: unknown }>("settings.json");
  if (!data) return null;
  return {
    filters: normalizeFilters(data.filters),
    savedAt: typeof data.savedAt === "string" ? data.savedAt : new Date().toISOString(),
  };
}

export async function writeSettings(filters: Filters): Promise<StoredSettings> {
  const payload: StoredSettings = {
    filters: normalizeFilters(filters),
    savedAt: new Date().toISOString(),
  };
  await writeJsonFile("settings.json", payload);
  return payload;
}
