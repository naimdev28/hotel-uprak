import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AdminRoomsView } from "@/components/AdminRoomsView";

export default async function AdminPage() {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    redirect("/login");
  }
  return <AdminRoomsView user={session} />;
}
