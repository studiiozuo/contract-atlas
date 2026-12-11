import { HqClient, type HqAgent } from "@/components/pw/b-hq";
import { PageTitle } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { HQ_LEVELS, levelInfo } from "@/lib/pw/progression";
import { agentCards, hqStatus, loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

export default async function HqPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const cards = agentCards(w);
  const st = hqStatus(w);
  const agents: HqAgent[] = cards.map((c) => ({
    id: c.agent.id,
    name: c.agent.name,
    title: c.agent.title,
    dept: c.dept.id,
    deptName: c.dept.name,
    color: c.dept.color,
    seed: c.agent.avatarSeed,
    enabled: c.agent.enabled,
    paused: c.agent.paused,
    level: c.agent.level,
    rank: c.rank,
    workstation: c.workstation,
    xp: c.xp,
    approved: c.approved,
    nextLevelTasks: c.nextLevelTasks,
    prevLevelTasks: levelInfo(c.agent.level).approvedTasks,
    todayApproved: c.todayApproved,
    revenue: c.revenue,
    quality: c.quality,
    badges: c.badges,
    state: c.state,
    simulated: c.stateSimulated,
    task: c.currentTask?.title ?? null,
    project: c.currentProject?.title ?? null,
    upgrades: [
      ...w.promotions.filter((p) => p.agentId === c.agent.id).map((p) => ({ at: p.at, text: `Promoted to ${p.rank} (L${p.fromLevel}→L${p.toLevel}) · ${levelInfo(p.toLevel).workstation}` })),
      ...w.workstations.filter((x) => x.agentId === c.agent.id).map((x) => ({ at: x.upgradedAt, text: `Workstation: ${x.tier}` })),
    ].sort((a, b) => b.at.localeCompare(a.at)),
    lastCollab: (() => {
      const e = w.events.filter((e) => e.agentId === c.agent.id && e.type === "collaborating").sort((a, b) => b.at.localeCompare(a.at))[0];
      return e ? /GROK-\d{3}/.exec(e.message)?.[0] ?? null : null;
    })(),
  }));
  return (
    <div className="space-y-4">
      <PageTitle
        kicker="Virtual Headquarters"
        title={`Level ${st.hq.level} · ${st.hq.name}`}
        sub="Every agent occupies a real workstation. Animations follow live backend execution events — idle agents sit, working agents work, nothing is staged. Headquarters upgrades are virtual achievements unlocked by verified net collected revenue, not expenditures."
      />
      <HqClient
        env={w.env}
        agents={agents}
        hq={{ level: st.hq.level, name: st.hq.name, features: [...st.hq.features], progress: st.hq.progress, net: st.netCollected, next: st.hq.next ? { name: st.hq.next.name, milestoneUsd: st.hq.next.milestoneUsd } : null }}
        levels={HQ_LEVELS.map((l) => ({ level: l.level, name: l.name, milestoneUsd: l.milestoneUsd }))}
      />
    </div>
  );
}
