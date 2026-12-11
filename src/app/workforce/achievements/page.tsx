import Link from "next/link";
import { AgentAvatar } from "@/components/pw/avatar";
import { PromoReplayButton } from "@/components/pw/b-promo-replay";
import { HBars } from "@/components/pw/charts";
import { Bar, Empty, Kpi, PageTitle, Panel, Tag, ago, cx, usd } from "@/components/pw/ui";
import { currentStore } from "@/lib/pw/ops";
import { BADGES, HQ_LEVELS } from "@/lib/pw/progression";
import { hqStatus, loadWorkspace } from "@/lib/pw/views";

export const dynamic = "force-dynamic";

export default async function AchievementsPage() {
  const store = await currentStore();
  const w = await loadWorkspace(store);
  const st = hqStatus(w);
  const agent = new Map(w.agents.map((a) => [a.id, a]));
  const color = (id: string) => w.departments.find((d) => d.id === agent.get(id)?.department)?.color ?? "#8b5cf6";
  const badgeKeys = Object.keys(BADGES);
  const company = badgeKeys.filter((k) => BADGES[k].scope === "company");
  const agentBadges = badgeKeys.filter((k) => BADGES[k].scope === "agent");
  const earned = (k: string) => w.achievements.filter((a) => a.badge === k).sort((x, y) => x.at.localeCompare(y.at));
  const promos = [...w.promotions].sort((x, y) => y.at.localeCompare(x.at));
  const xpBoard = w.agents.filter((a) => a.enabled || a.xp > 0).map((a) => ({ label: `${a.name} ${a.id.slice(-3)}`, value: a.xp })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 10);
  const stations = w.workstations.filter((s) => s.tier !== "Basic workstation").sort((x, y) => y.upgradedAt.localeCompare(x.upgradedAt));
  const upgrades = [...w.upgrades].sort((x, y) => y.at.localeCompare(x.at));

  return (
    <div className="space-y-5">
      <PageTitle
        kicker="Achievements"
        title="Milestones, badges & promotions"
        sub="Badges and promotions are awarded only from verified events — approved tasks, passed QA and reconciled payments — and each award is recorded once. Environment upgrades are virtual achievements, not expenditures."
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Headquarters" value={`L${st.hq.level}`} sub={st.hq.name} tone="violet" />
        <Kpi label="Badges earned" value={w.achievements.length} sub={`${new Set(w.achievements.map((a) => a.badge)).size} of ${badgeKeys.length} kinds`} tone="emerald" />
        <Kpi label="Promotions" value={w.promotions.length} sub={promos[0] ? `latest ${ago(promos[0].at)}` : "none yet"} tone="cyan" />
        <Kpi label="Total XP" value={w.agents.reduce((a, x) => a + x.xp, 0).toLocaleString()} sub="across all agents" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Company badges">
          <ul className="grid gap-2 sm:grid-cols-2">
            {company.map((k) => {
              const e = earned(k)[0];
              return (
                <li key={k} className={cx("rounded-xl border p-3", e ? "border-pw-emerald/40 bg-pw-emerald/5" : "border-dashed border-pw-line opacity-70")}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{e ? "🏆" : "🔒"} {BADGES[k].label}</span>
                    {e ? <Tag tone="emerald">Earned</Tag> : <Tag>Locked</Tag>}
                  </div>
                  <div className="mt-1 text-[11.5px] text-pw-muted">{BADGES[k].description}</div>
                  {e && <div className="mt-1 text-[11px] text-pw-emerald">{new Date(e.at).toLocaleDateString()} · {ago(e.at)}</div>}
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Agent badges">
          <ul className="space-y-2">
            {agentBadges.map((k) => {
              const holders = earned(k);
              return (
                <li key={k} className={cx("rounded-xl border p-3", holders.length ? "border-pw-violet/40 bg-pw-violet/5" : "border-dashed border-pw-line opacity-70")}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{holders.length ? "🎖️" : "🔒"} {BADGES[k].label}</span>
                    <span className="text-[11.5px] text-pw-muted">{BADGES[k].description}</span>
                  </div>
                  {holders.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {holders.map((h) => (
                        <Link key={h.id} href={`/workforce/agents/${h.agentId}`} className="flex items-center gap-1.5 rounded-full border border-pw-line bg-pw-panel2 py-0.5 pl-0.5 pr-2.5 text-[11.5px] hover:border-pw-violet">
                          <AgentAvatar seed={agent.get(h.agentId!)?.avatarSeed ?? 0} color={color(h.agentId!)} size={22} />
                          {agent.get(h.agentId!)?.name ?? h.agentId} <span className="text-pw-muted">· {ago(h.at)}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Promotion history">
          {promos.length === 0 ? (
            <Empty title="No promotions yet">Agents are promoted after enough approved tasks at the required quality.</Empty>
          ) : (
            <ul className="space-y-2">
              {promos.map((p) => {
                const a = agent.get(p.agentId);
                return (
                  <li key={p.id} className="flex items-center gap-3 rounded-lg border border-pw-line bg-pw-panel2/50 px-3 py-2">
                    <AgentAvatar seed={a?.avatarSeed ?? 0} color={color(p.agentId)} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px]"><Link href={`/workforce/agents/${p.agentId}`} className="hover:text-pw-violet-hi">{a?.name ?? p.agentId}</Link> <span className="text-pw-muted">→</span> <span className="text-pw-violet-hi">L{p.toLevel} {p.rank}</span></div>
                      <div className="text-[11px] text-pw-muted">from L{p.fromLevel} · {ago(p.at)}</div>
                    </div>
                    <PromoReplayButton p={{ id: p.id, name: a?.name ?? p.agentId, agentId: p.agentId, seed: a?.avatarSeed ?? 0, color: color(p.agentId), fromLevel: p.fromLevel, toLevel: p.toLevel, rank: p.rank, at: p.at }} />
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title="XP leaderboard">
          {xpBoard.length ? <HBars data={xpBoard} format="num" color="#8b5cf6" /> : <Empty title="No XP awarded yet" />}
          <p className="mt-2 text-[11px] text-pw-muted">XP comes from approved tasks, QA passes, client acceptance and profitable projects; failures and violations deduct XP.</p>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Panel title="Headquarters milestones" action={<Link href="/workforce/hq" className="text-[12px] text-pw-violet-hi hover:underline">Visit HQ →</Link>}>
          <p className="mb-3 text-[12px] text-pw-muted">Unlocked by verified cumulative net collected revenue: <span className="text-pw-emerald">{usd(st.netCollected)}</span>{st.hq.next && <> · next: {st.hq.next.name} at {usd(st.hq.next.milestoneUsd)}</>}</p>
          {st.hq.next && <div className="mb-3"><Bar value={st.hq.progress} tone="emerald" /></div>}
          <ol className="space-y-1.5">
            {HQ_LEVELS.map((l) => {
              const reached = st.hq.level >= l.level;
              const rec = upgrades.find((u) => u.level === l.level);
              return (
                <li key={l.level} className={cx("rounded-lg border px-3 py-2", reached ? "border-pw-emerald/40 bg-pw-emerald/5" : "border-pw-line", st.hq.level === l.level && "ring-1 ring-pw-emerald/50")}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                    <span className="font-medium">L{l.level} · {l.name}</span>
                    <span className="tabular-nums text-pw-muted">{usd(l.milestoneUsd, true)}{rec && <> · unlocked {ago(rec.at)}</>}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-pw-muted">{l.features.join(" · ")}</div>
                </li>
              );
            })}
          </ol>
        </Panel>
        <div className="space-y-4">
          <Panel title="Upgrade history">
            {upgrades.length === 0 ? <p className="text-[12px] text-pw-muted">No HQ upgrades recorded yet.</p> : (
              <ul className="space-y-1.5 text-[12.5px]">
                {upgrades.map((u) => <li key={u.id} className="flex justify-between gap-2"><span>L{u.level} {u.name}</span><span className="text-pw-muted">at {usd(u.verifiedRevenueUsd)} · {ago(u.at)}</span></li>)}
              </ul>
            )}
          </Panel>
          <Panel title="Workstation upgrades">
            {stations.length === 0 ? <p className="text-[12px] text-pw-muted">No workstation upgrades yet — they follow promotions.</p> : (
              <ul className="space-y-1.5 text-[12.5px]">
                {stations.map((s) => <li key={s.id} className="flex justify-between gap-2"><span>{agent.get(s.agentId)?.name ?? s.agentId} · {s.tier}</span><span className="text-pw-muted">{ago(s.upgradedAt)}</span></li>)}
              </ul>
            )}
            <p className="mt-2 text-[11px] text-pw-muted">Virtual only — no money is spent on HQ or workstation upgrades.</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
