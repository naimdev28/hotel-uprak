import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AdminUsersView } from "@/components/AdminUsersView";

export default async function AdminUsersPage() {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    redirect("/login");
  }
  return <AdminUsersView user={session} />;
}
