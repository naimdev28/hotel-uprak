import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AdminPaymentsView } from "@/components/AdminPaymentsView";

export default async function AdminPaymentsPage() {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    redirect("/login");
  }
  return <AdminPaymentsView user={session} />;
}
