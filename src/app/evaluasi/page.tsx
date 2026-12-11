import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { TopBar } from "@/components/TopBar";
import { MlEvaluationView } from "@/components/MlEvaluationView";

export default async function EvaluasiPage() {
  const user = await getSessionUser();
  if (!user) redirect("/");

  return (
    <div className="min-h-screen bg-paper">
      <TopBar user={user} />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <MlEvaluationView />
      </div>
    </div>
  );
}
