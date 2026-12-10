import { readJsonFile, writeJsonFile } from "./json-file";

type StoredSeen = { keys: string[] };

export async function readSeenKeys(): Promise<Set<string>> {
  const data = await readJsonFile<StoredSeen>("seen.json");
  const keys = Array.isArray(data?.keys) ? data.keys.filter((k) => typeof k === "string") : [];
  return new Set(keys);
}

export async function writeSeenKeys(keys: Set<string>): Promise<void> {
  const list = [...keys];
  const trimmed = list.length > 8000 ? list.slice(list.length - 8000) : list;
  await writeJsonFile("seen.json", { keys: trimmed });
}
