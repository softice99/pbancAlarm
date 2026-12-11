import { readState, writeSeen } from "./persist";

export async function readSeenKeys(): Promise<Set<string>> {
  const row = await readState();
  const keys = Array.isArray(row?.seen_keys) ? row.seen_keys.filter((k) => typeof k === "string") : [];
  return new Set(keys);
}

export async function writeSeenKeys(keys: Set<string>): Promise<void> {
  const list = [...keys];
  const trimmed = list.length > 8000 ? list.slice(list.length - 8000) : list;
  await writeSeen(trimmed);
}
