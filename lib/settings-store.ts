import { scryptSync, timingSafeEqual } from "node:crypto";
import { normalizeFilters } from "./filters";
import { readState, stateTime, writeFilters } from "./persist";
import type { Filters } from "./types";

export type StoredSettings = {
  filters: Filters;
  savedAt: string;
};

const PASSWORD_SALT = "pbanc-alarm.admin.v1";

function passwordOk(input: string): boolean {
  const expected = process.env.ADMIN_PASSWORD?.trim() ?? "";
  if (!expected || !input) return false;
  const opts = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
  const a = scryptSync(input, PASSWORD_SALT, 32, opts);
  const b = scryptSync(expected, PASSWORD_SALT, 32, opts);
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
