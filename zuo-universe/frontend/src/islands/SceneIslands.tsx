import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage } from '../three/Stage';
import { tierSettings } from '../lib/device';
import { useMotion } from '../lib/hooks';
import { str } from '../lib/data';
import type { IslandProps } from './context';
import { HeroScene } from '../scenes/HeroScene';
import { EnvScene } from '../scenes/EnvScene';
import { NexusScene } from '../scenes/NexusScene';
import { AgentsScene, CATEGORY_ORDER } from '../scenes/AgentsScene';
import { DistrictScene } from '../scenes/DistrictScene';
import { MerchScene } from '../scenes/MerchScene';
import { DevicesScene, type DeviceItem } from '../scenes/DevicesScene';
import type { Environment, Item } from '../lib/types';

function useLost(): [boolean, () => void] {
  const [lost, setLost] = useState(false);
  return [lost, () => setLost(true)];
}

export function HeroSceneIsland({ ctx }: IslandProps) {
  const motion = useMotion();
  const [lost, onLost] = useLost();
  const s = tierSettings(ctx.tier, ctx.data.experience.particles);
  if (lost) return null;
  return (
    <Stage tier={ctx.tier} camera={{ position: [0, 0.6, 11], fov: 40 }} onContextLost={onLost}>
      <HeroScene count={Math.round(s.particles * 0.6)} accent={ctx.data.experience.accent} detail={s.detail} motion={motion} />
    </Stage>
  );
}

export function EnvSceneIsland({ ctx, props }: IslandProps<{ env: string }>) {
  const motion = useMotion();
  const [lost, onLost] = useLost();
  if (lost) return null;
  return (
    <Stage tier={ctx.tier} camera={{ position: [0, 1, 10], fov: 42 }} onContextLost={onLost}>
      <EnvScene env={props.env} data={ctx.data} accent={ctx.data.experience.accent} detail={tierSettings(ctx.tier).detail} motion={motion} />
    </Stage>
  );
}

/** The Nexus: the 3D ring follows hover/focus on the accessible portal list. */
export function NexusIsland({ ctx }: IslandProps) {
  const motion = useMotion();
  const [lost, onLost] = useLost();
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const portals = useMemo(() => ctx.data.environments.filter((e) => e.portal), [ctx.data.environments]);
  useEffect(() => {
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.zuo-portal__link[data-portal]'));
    const on = (e: Event) => setFocusKey((e.currentTarget as HTMLElement).dataset.portal ?? null);
    const off = () => setFocusKey(null);
    links.forEach((l) => {
      l.addEventListener('focus', on);
      l.addEventListener('mouseenter', on);
      l.addEventListener('blur', off);
      l.addEventListener('mouseleave', off);
    });
    return () => links.forEach((l) => {
      l.removeEventListener('focus', on);
      l.removeEventListener('mouseenter', on);
      l.removeEventListener('blur', off);
      l.removeEventListener('mouseleave', off);
    });
  }, []);
  useEffect(() => {
    document.querySelectorAll('.zuo-portal__link').forEach((l) => l.classList.toggle('is-active', (l as HTMLElement).dataset.portal === focusKey));
  }, [focusKey]);
  if (lost) return null;
  const s = tierSettings(ctx.tier);
  const go = (env: Environment) => { window.location.href = env.url; };
  return (
    <>
      <Stage tier={ctx.tier} camera={{ position: [0, 2.6, 17], fov: 40 }} fog={[16, 46]} onContextLost={onLost} label="The Nexus: six portals arranged in a ring. Use the list of portals below to navigate.">
        <NexusScene portals={portals} accent={ctx.data.experience.accent} detail={s.detail} motion={motion} focusKey={focusKey} onSelect={go} />
      </Stage>
      <p className="zuo-scene-label" aria-hidden="true">Drag to turn · Tap a portal to enter</p>
    </>
  );
}

/** Engineering lab: 3D agent network with filter and detail panel. */
export function AgentsIsland({ ctx }: IslandProps) {
  const motion = useMotion();
  const [lost, onLost] = useLost();
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const net = ctx.data.workflows?.network ?? { nodes: [], edges: [] };
  const agentsBySlug = useMemo(() => new Map(ctx.data.agents.map((a) => [a.slug, a])), [ctx.data.agents]);
  // Prefer the live WordPress record for each agent so admin edits flow through.
  const nodes = useMemo(() => net.nodes.map((n) => {
    const a = agentsBySlug.get(n.id);
    return a ? { ...n, label: a.title, category: str(a.category) || n.category, reality: str(a.reality) || n.reality } : n;
  }), [net.nodes, agentsBySlug]);
  const cats = CATEGORY_ORDER.filter((c) => nodes.some((n) => n.category === c && n.kind === 'agent'));
  const node = nodes.find((n) => n.id === selected);
  const agent = selected ? agentsBySlug.get(selected) : undefined;
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (selected) panelRef.current?.focus(); }, [selected]);
  if (lost || !nodes.length) return null;
  const labels: Record<string, string> = { orchestration: 'Orchestration', research: 'Research', creative: 'Creative', development: 'Development', marketing: 'Marketing', leadgen: 'Lead gen', qa: 'QA', analytics: 'Analytics', deployment: 'Deployment' };
  return (
    <>
      <Stage tier={ctx.tier} camera={{ position: [0, 6, 15], fov: 42 }} fog={[14, 40]} onContextLost={onLost} label="Agent network graph. The same agents are listed below.">
        <AgentsScene nodes={nodes} edges={net.edges} selected={selected} filter={filter} onSelect={setSelected} accent={ctx.data.experience.accent} motion={motion} detail={tierSettings(ctx.tier).detail} />
      </Stage>
      <div className="zuo-filter" role="toolbar" aria-label="Filter agents by category">
        <button type="button" aria-pressed={!filter} onClick={() => setFilter(null)}>All</button>
        {cats.map((c) => <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(filter === c ? null : c)}>{labels[c] ?? c}</button>)}
      </div>
      {node && (
        <div className="zuo-node-panel" ref={panelRef} tabIndex={-1} role="dialog" aria-label={node.label}>
          <button className="zuo-node-panel__close" type="button" aria-label="Close" onClick={() => setSelected(null)}>×</button>
          <p className="zuo-kicker">{node.kind === 'agent' ? labels[node.category ?? ''] ?? 'Agent' : node.kind === 'human' ? 'Human in the loop' : 'Connected service'}</p>
          <h3>{node.label}</h3>
          {agent ? (
            <>
              <span className={`zuo-badge zuo-badge--${str(agent.reality)}`}>{str(agent.reality_label)}</span>
              <dl className="zuo-dl">
                {[['System', agent.system], ['Purpose', agent.purpose], ['Inputs', agent.inputs], ['Outputs', agent.outputs], ['Integrations', agent.integrations]].filter(([, v]) => str(v)).map(([k, v]) => (
                  <div className="zuo-dl__row" key={str(k)}><dt>{str(k)}</dt><dd>{str(v)}</dd></div>
                ))}
              </dl>
              {agent.url && <p><a className="zuo-link" href={agent.url}>Agent page →</a></p>}
            </>
          ) : (
            <p className="zuo-muted">{node.kind === 'human' ? 'Every outbound action waits for founder approval.' : 'External service the agents integrate with. Credentials are never exposed.'}</p>
          )}
        </div>
      )}
    </>
  );
}

/** Venture District: buildings open a dossier. */
export function VenturesIsland({ ctx }: IslandProps) {
  const motion = useMotion();
  const [lost, onLost] = useLost();
  const [selected, setSelected] = useState<number | null>(null);
  const v = ctx.data.ventures.find((x) => x.id === selected);
  useEffect(() => {
    document.querySelectorAll('.zuo-dossier').forEach((d) => d.classList.toggle('is-active', !!v && d.id === `venture-${v.slug}`));
  }, [v]);
  if (lost || !ctx.data.ventures.length) return null;
  return (
    <>
      <Stage tier={ctx.tier} camera={{ position: [0, 9, 25], fov: 40 }} fog={[22, 55]} onContextLost={onLost} label="Venture District: one building per venture. Full details are listed below.">
        <DistrictScene ventures={ctx.data.ventures} selected={selected} onSelect={setSelected} accent={ctx.data.experience.accent} motion={motion} detail={tierSettings(ctx.tier).detail} />
      </Stage>
      {v && <VenturePanel v={v} onClose={() => setSelected(null)} />}
    </>
  );
}

function VenturePanel({ v, onClose }: { v: Item; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), [v]);
  const rows: [string, unknown][] = [['Problem addressed', v.problem], ['Target customers', v.customers], ['Product or service', v.product], ['Development status', v.dev_status], ['Revenue model', v.revenue_model], ['Technology', v.infrastructure]];
  return (
    <div className="zuo-node-panel" ref={ref} tabIndex={-1} role="dialog" aria-label={v.title}>
      <button className="zuo-node-panel__close" type="button" aria-label="Close" onClick={onClose}>×</button>
      <p className="zuo-kicker">{str(v.tagline)}</p>
      <h3>{v.title}</h3>
      <dl className="zuo-dl">{rows.filter(([, x]) => str(x)).map(([k, x]) => <div className="zuo-dl__row" key={k}><dt>{k}</dt><dd>{str(x)}</dd></div>)}</dl>
      {v.needs_material ? <p className="zuo-pending">Some details are awaiting founder confirmation.</p> : null}
      <p><a className="zuo-link" href={v.url}>Full venture page →</a></p>
    </div>
  );
}

/** IP Gallery: rotate merchandise models. */
export function MerchIsland({ ctx }: IslandProps) {
  const motion = useMotion();
  const [lost, onLost] = useLost();
  const items = ctx.data.merch.filter((m) => str(m.model_src));
  const [i, setI] = useState(0);
  const keyRotate = useRef(0);
  if (lost || !items.length) return null;
  const item = items[Math.min(i, items.length - 1)];
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      keyRotate.current = e.key === 'ArrowLeft' ? -2.5 : 2.5;
    }
  };
  return (
    <div style={{ position: 'absolute', inset: 0 }} tabIndex={0} onKeyDown={onKey} onKeyUp={() => { keyRotate.current = 0; }} aria-label={`3D viewer: ${item.title}. Use left and right arrow keys to rotate.`} role="group" aria-roledescription="3D viewer">
      <Stage tier={ctx.tier} camera={{ position: [0, 2.4, 6.5], fov: 40 }} fog={[10, 30]} always={false} onContextLost={onLost}>
        <MerchScene key={str(item.model_src)} src={str(item.model_src)} color={str(item.model_color)} accent={ctx.data.experience.accent} motion={motion} keyRotate={keyRotate} />
      </Stage>
      <div className="zuo-filter" role="toolbar" aria-label="Choose an item">
        {items.map((m, k) => <button key={m.id} type="button" aria-pressed={k === i} onClick={() => setI(k)}>{m.title}</button>)}
      </div>
      <p className="zuo-scene-label">{item.title} · {str(item.status_label)} · drag to rotate</p>
    </div>
  );
}

/** PixelSpun: floating devices. */
export function DevicesIsland({ ctx, props }: IslandProps<{ items: DeviceItem[] }>) {
  const motion = useMotion();
  const [lost, onLost] = useLost();
  const [i, setI] = useState(0);
  const items = props.items ?? [];
  if (lost || !items.length) return null;
  const item = items[i];
  return (
    <>
      <Stage tier={ctx.tier} camera={{ position: [0, 2.2, 11], fov: 40 }} onContextLost={onLost} label={`Desktop and mobile preview of ${item.title}`}>
        <DevicesScene item={item} accent={ctx.data.experience.accent} motion={motion} detail={tierSettings(ctx.tier).detail} />
      </Stage>
      <div className="zuo-filter" role="toolbar" aria-label="Choose a project">
        {items.map((m, k) => <button key={k} type="button" aria-pressed={k === i} onClick={() => setI(k)}>{m.title}</button>)}
      </div>
      {item.url && <p className="zuo-scene-label"><a className="zuo-link" href={item.url} rel="noopener">Visit {item.url.replace(/^https?:\/\//, '').replace(/\/$/, '')} ↗</a></p>}
    </>
  );
}
