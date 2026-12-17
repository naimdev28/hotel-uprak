import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ManajerReportsView } from "@/components/ManajerReportsView";

export default async function ManajerPage() {
  const session = await getSession();
  if (!session || session.role !== "manajer") {
    redirect("/login");
  }
  return <ManajerReportsView user={session} />;
}
