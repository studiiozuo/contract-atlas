import { listScored } from "@/lib/services";
import { toRow } from "@/lib/rows";
import { Kanban, type KanbanCard } from "@/components/kanban";
import { Card, PageHeader, SampleBanner } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Pipeline() {
  const scored = await listScored((o) => !!o.pipelineStage);
  const cards: KanbanCard[] = scored.map((s) => ({
    ...toRow(s),
    assignedAgent: s.opp.assignedAgent,
    openTasks: s.opp.tasks.filter((t) => !t.done).length,
    risk: s.score.gates.some((g) => g.severity === "block") ? "block" : s.score.gates.length || s.score.financial.flags.length ? "warn" : "ok",
  }));
  const lost = scored.filter((s) => s.opp.pipelineStage === "Lost");
  const reasons = new Map<string, number>();
  for (const l of lost) reasons.set(l.opp.lossReason ?? "unspecified", (reasons.get(l.opp.lossReason ?? "unspecified") ?? 0) + 1);
  const won = scored.filter((s) => ["Awarded", "Fulfillment", "Invoiced", "Payment received", "Completed"].includes(s.opp.pipelineStage!)).length;
  return (
    <div>
      <PageHeader title="Acquisition Pipeline" sub="Drag cards between stages. Every move is written to the opportunity's audit history. Discovered items from scouts land in the first column." />
      <SampleBanner show={cards.some((c) => c.isSample)} />
      <Kanban cards={cards} />
      <Card title="Win / loss record" className="mt-3">
        <div className="text-xs">
          Won {won} · Lost {lost.length}
          {won + lost.length > 0 && ` · observed win rate ${Math.round((won / (won + lost.length)) * 100)}% (n=${won + lost.length}; too small to calibrate probabilities until ~20 outcomes)`}
        </div>
        {lost.length > 0 && (
          <ul className="mt-1 text-xs text-muted">
            {[...reasons].map(([r, n]) => <li key={r}>{r}: {n}</li>)}
          </ul>
        )}
      </Card>
    </div>
  );
}
