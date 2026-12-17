import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PetugasOperationsView } from "@/components/PetugasOperationsView";

export default async function PetugasPage() {
  const session = await getSession();
  if (!session || session.role !== "petugas") {
    redirect("/login");
  }
  return <PetugasOperationsView user={session} />;
}
