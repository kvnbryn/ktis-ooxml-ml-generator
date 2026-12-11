import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { TopBar } from "@/components/TopBar";
import { StudioWorkbench } from "@/components/StudioWorkbench";

export default async function StudioPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-paper">
      <TopBar user={user} />
      <StudioWorkbench />
    </div>
  );
}
