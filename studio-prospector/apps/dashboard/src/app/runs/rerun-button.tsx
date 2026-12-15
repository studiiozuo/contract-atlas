"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { rerunAgentRun } from "@/app/actions";
import { Confirm } from "@/components/confirm";
import { Button } from "@/components/ui/button";

export function RerunButton({ id, agent, label = "Re-run" }: { id: string; agent: string; label?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pipeline = agent === "orchestrator" || agent === "scout";
  return (
    <Confirm
      title={pipeline ? "Re-run this pipeline?" : `Re-run the ${agent}?`}
      description={
        pipeline
          ? "Starts a new pipeline run with the same search. It costs Claude usage up to the cost cap."
          : `Resets this lead to before the ${agent} step and runs it again from there. Unsent drafts are replaced. It costs Claude usage.`
      }
      confirmLabel="Re-run"
      onConfirm={() =>
        start(async () => {
          const r = await rerunAgentRun(id);
          if (!r.ok) return void toast.error(r.error);
          toast.success(r.message);
          router.refresh();
        })
      }
      trigger={
        <Button size="sm" variant="outline" disabled={pending} className="bg-card">
          <RotateCcw aria-hidden /> {pending ? "Starting…" : label}
        </Button>
      }
    />
  );
}
