import { parseMailAddresses } from "./mail";
import { readState, stateTime, writeAddresses } from "./persist";

export type StoredMail = {
  addresses: string[];
  savedAt: string;
};

export async function readMail(): Promise<StoredMail> {
  const row = await readState();
  if (!row) return { addresses: [], savedAt: "" };
  return {
    addresses: parseMailAddresses(row.mail_addresses),
    savedAt: stateTime(row.mail_saved_at),
  };
}

export async function writeMail(addresses: string[]): Promise<StoredMail> {
  const payload: StoredMail = {
    addresses: parseMailAddresses(addresses),
    savedAt: new Date().toISOString(),
  };
  await writeAddresses(payload.addresses, payload.savedAt);
  return payload;
}
