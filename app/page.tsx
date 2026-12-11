import { HomeClient } from "@/components/HomeClient";
import { readSettings } from "@/lib/settings-store";
import type { Filters } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function Page() {
  let initialFilters: Filters | null = null;
  try {
    initialFilters = (await readSettings())?.filters ?? null;
  } catch {
    initialFilters = null;
  }
  return <HomeClient initialFilters={initialFilters} />;
}
