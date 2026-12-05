import { requireAdminSession } from "../../../lib/admin-session";
import { AdminFrame } from "../admin-frame";
export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireAdminSession();
  return <AdminFrame session={session}>{children}</AdminFrame>;
}
