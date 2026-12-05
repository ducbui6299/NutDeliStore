import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { AdminSession } from "@nutdeli/contracts";

/** The API remains authoritative; no admin records or secrets enter the web app. */
export async function requireAdminSession(): Promise<AdminSession> {
  const cookieStore = await cookies();
  const hasSessionCookie = cookieStore
    .getAll()
    .some(({ name }) => name.startsWith("nutdeli_admin_"));
  const response = await fetch(
    process.env.API_INTERNAL_URL + "/api/admin/session",
    {
      headers: { Cookie: cookieStore.toString() },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (response.status === 401)
    redirect(hasSessionCookie ? "/admin/login?expired=1" : "/admin/login");
  if (!response.ok) throw new Error("Admin session unavailable");
  return response.json() as Promise<AdminSession>;
}
