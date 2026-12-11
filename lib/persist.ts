import { readJsonFile } from "./json-file";
import { sql } from "./db";

type StateRow = {
  filters: unknown;
  saved_at: Date | string | null;
  mail_addresses: unknown;
  mail_saved_at: Date | string | null;
  seen_keys: unknown;
  last_batch_at: Date | string | null;
  last_batch_message: string | null;
};

let legacy: Promise<void> | null = null;

function asIso(value: Date | string | null | undefined): string {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString();
  return value;
}

export function importLegacyFiles(): Promise<void> {
  legacy ??= (async () => {
    const existing = await sql<{ id: number }>("select id from app_state where id = 1");
    if (existing.length) return;
    const settings = await readJsonFile<{ filters?: unknown; savedAt?: unknown }>("settings.json");
    const mail = await readJsonFile<{ addresses?: unknown; savedAt?: unknown }>("mail.json");
    const seen = await readJsonFile<{ keys?: unknown }>("seen.json");
    if (!settings && !mail && !seen) return;
    await sql(
      `insert into app_state (id, filters, saved_at, mail_addresses, mail_saved_at, seen_keys)
       values (1, $1::jsonb, $2, $3::jsonb, $4, $5::jsonb)
       on conflict (id) do nothing`,
      [
        JSON.stringify(settings?.filters ?? null),
        typeof settings?.savedAt === "string" ? settings.savedAt : null,
        JSON.stringify(mail?.addresses ?? []),
        typeof mail?.savedAt === "string" ? mail.savedAt : null,
        JSON.stringify(Array.isArray(seen?.keys) ? seen.keys : []),
      ],
    );
  })().catch((error: unknown) => {
    legacy = null;
    throw error;
  });
  return legacy;
}

export async function readState(): Promise<StateRow | null> {
  await importLegacyFiles();
  const rows = await sql<StateRow>(
    `select filters, saved_at, mail_addresses, mail_saved_at, seen_keys, last_batch_at, last_batch_message
     from app_state where id = 1`,
  );
  return rows[0] ?? null;
}

export async function writeFilters(filters: unknown, savedAt: string): Promise<void> {
  await importLegacyFiles();
  await sql(
    `insert into app_state (id, filters, saved_at)
     values (1, $1::jsonb, $2)
     on conflict (id) do update set filters = excluded.filters, saved_at = excluded.saved_at`,
    [JSON.stringify(filters), savedAt],
  );
}

export async function writeAddresses(addresses: string[], savedAt: string): Promise<void> {
  await importLegacyFiles();
  await sql(
    `insert into app_state (id, mail_addresses, mail_saved_at)
     values (1, $1::jsonb, $2)
     on conflict (id) do update set mail_addresses = excluded.mail_addresses, mail_saved_at = excluded.mail_saved_at`,
    [JSON.stringify(addresses), savedAt],
  );
}

export async function writeSeen(keys: string[]): Promise<void> {
  await importLegacyFiles();
  await sql(
    `insert into app_state (id, seen_keys)
     values (1, $1::jsonb)
     on conflict (id) do update set seen_keys = excluded.seen_keys`,
    [JSON.stringify(keys)],
  );
}

export async function claimBatchSlot(slot: number): Promise<boolean> {
  await importLegacyFiles();
  const rows = await sql<{ id: number }>(
    `update app_state
     set last_batch_slot = $1
     where id = 1 and last_batch_slot is distinct from $1
     returning id`,
    [slot],
  );
  return rows.length > 0;
}

export async function writeBatchResult(message: string): Promise<void> {
  await sql(
    `update app_state set last_batch_at = now(), last_batch_message = $1 where id = 1`,
    [message.slice(0, 300)],
  );
}

export function stateTime(value: Date | string | null | undefined): string {
  return asIso(value);
}
