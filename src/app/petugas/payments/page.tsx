import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PetugasPaymentsView } from "@/components/PetugasPaymentsView";

export default async function PetugasPaymentsPage() {
  const session = await getSession();
  if (!session || session.role !== "petugas") {
    redirect("/login");
  }
  return <PetugasPaymentsView user={session} />;
}
