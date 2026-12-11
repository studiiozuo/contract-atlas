import { plain, requireSession } from "@/lib/page";
import { studioBoard } from "@/lib/views/studio";
import { PageHeader } from "@/components/ui";
import { Board } from "@/components/studio/board";
import { ImportSource } from "@/components/studio/import-source";
import { RunCycle } from "@/components/studio/run-cycle";

export const metadata = { title: "Production Studio" };

export default async function Page() {
  const s = await requireSession();
  const { cards, active } = await studioBoard(s.orgId);
  return (
    <div>
      <PageHeader n="03" title="Production Studio" sub="Source → transcript → viral moments → edit → render → quality → human approval → publish → rewards. Every card is real pipeline state." action={<RunCycle />} />
      <ImportSource campaigns={active} />
      <Board cards={plain(cards)} />
    </div>
  );
}
