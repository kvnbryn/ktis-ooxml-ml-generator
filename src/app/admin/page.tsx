import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { TopBar } from "@/components/TopBar";
import { AdminConsole } from "@/components/AdminConsole";

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");
  if (user.role !== "ADMIN") redirect("/studio");

  return (
    <div className="min-h-screen bg-paper">
      <TopBar user={user} />
      <AdminConsole />
    </div>
  );
}
