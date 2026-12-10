import { parseMailAddresses } from "./mail";
import { readJsonFile, writeJsonFile } from "./json-file";

export type StoredMail = {
  addresses: string[];
  savedAt: string;
};

export async function readMail(): Promise<StoredMail> {
  const data = await readJsonFile<StoredMail>("mail.json");
  if (!data) return { addresses: [], savedAt: "" };
  return {
    addresses: parseMailAddresses(data.addresses),
    savedAt: typeof data.savedAt === "string" ? data.savedAt : "",
  };
}

export async function writeMail(addresses: string[]): Promise<StoredMail> {
  const payload: StoredMail = {
    addresses: parseMailAddresses(addresses),
    savedAt: new Date().toISOString(),
  };
  await writeJsonFile("mail.json", payload);
  return payload;
}
