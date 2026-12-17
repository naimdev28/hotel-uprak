import { redirect } from "next/navigation";
import { getDefaultRouteForRole, getSession } from "@/lib/auth";

export default async function HomePage() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  redirect(getDefaultRouteForRole(session.role));
}
