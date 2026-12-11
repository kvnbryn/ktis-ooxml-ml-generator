import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AuthGate } from "@/components/AuthGate";

export default async function HomePage() {
  const user = await getSessionUser();
  if (user) {
    redirect("/studio");
  }
  return <AuthGate />;
}
