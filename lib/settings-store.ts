import { createHash, timingSafeEqual } from "node:crypto";
import { normalizeFilters } from "./filters";
import { readState, stateTime, writeFilters } from "./persist";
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
  const row = await readState();
  if (!row?.filters || !row.saved_at) return null;
  return {
    filters: normalizeFilters(row.filters),
    savedAt: stateTime(row.saved_at),
  };
}

export async function writeSettings(filters: Filters): Promise<StoredSettings> {
  const payload: StoredSettings = {
    filters: normalizeFilters(filters),
    savedAt: new Date().toISOString(),
  };
  await writeFilters(payload.filters, payload.savedAt);
  return payload;
}
