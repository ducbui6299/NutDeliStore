import "server-only";
import type { PublicSettings } from "@nutdeli/contracts";
export async function getPublicSettings(): Promise<PublicSettings> {
  const response = await fetch(process.env.API_INTERNAL_URL + "/api/settings", {
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Settings unavailable");
  return response.json() as Promise<PublicSettings>;
}
