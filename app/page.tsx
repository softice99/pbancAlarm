import { HomeClient } from "@/components/HomeClient";
import { todayRange } from "@/lib/format";
import { normalizeFilters } from "@/lib/filters";
import { readMail } from "@/lib/mail-store";
import { readSettings } from "@/lib/settings-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function Page() {
  const saved = await readSettings();
  const mail = await readMail();
  const range = todayRange();
  const initialFilters = saved
    ? { ...normalizeFilters(saved.filters), bgn: range.bgn, end: range.end }
    : null;
  return <HomeClient initialFilters={initialFilters} initialMail={mail.addresses} />;
}
