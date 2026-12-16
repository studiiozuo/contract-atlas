import { useEffect, useMemo, useRef, useState } from 'react';
import { createSim, type SimSnapshot } from '../lib/sim';
import { money } from '../lib/economics';
import { reducedMotion } from '../lib/prefs';
import type { IslandProps } from './context';

const COLORS: Record<string, string> = { pending: '#2a2f3a', ready: '#6b7180', running: '#3d8bff', done: '#64d2a6', rework: '#e7b35a' };
/** Text colours: every state label meets WCAG AA (≥ 4.5:1) on the panel background. */
const TEXT: Record<string, string> = { pending: '#868c99', ready: '#9aa1ae', running: '#5d9dff', done: '#64d2a6', rework: '#e7b35a' };

/**
 * Public sandbox: start a simulated 90-second episode production and watch it run.
 * Runs entirely in the browser on sample data — no network, no paid APIs.
 */
export function Command({ ctx }: IslandProps) {
  const sim = ctx.data.workflows?.simulation;
  const tasks = useMemo(() => sim?.tasks ?? [], [sim]);
  const stages = useMemo(() => sim?.stages ?? [], [sim]);
  const [qa, setQa] = useState(true);
  const engine = useRef(createSim(tasks, { injectQaIssue: qa }));
  const [snap, setSnap] = useState<SimSnapshot>(engine.current.snapshot());
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(2);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const s = engine.current.step(speed);
      setSnap(s);
      if (s.finished) setRunning(false);
    }, reducedMotion() ? 400 : 160);
    return () => window.clearInterval(id);
  }, [running, speed]);

  const reset = (inject = qa) => {
    engine.current = createSim(tasks, { injectQaIssue: inject });
    setSnap(engine.current.snapshot());
    setRunning(false);
  };

  if (!tasks.length) return null;

  // Layered DAG layout: one column per stage.
  const W = 1260;
  const colW = W / Math.max(1, stages.length);
  const pos = new Map<string, { x: number; y: number }>();
  stages.forEach((st, ci) => {
    const list = tasks.filter((t) => t.stage === st.id);
    list.forEach((t, ri) => pos.set(t.id, { x: colW * ci + colW / 2, y: 70 + ri * 74 }));
  });
  const H = Math.max(...Array.from(pos.values()).map((p) => p.y)) + 60;
  const done = tasks.filter((t) => snap.states[t.id] === 'done').length;
  const frames = 12;
  const genTasks = tasks.filter((t) => /generat|assembl|edit/i.test(t.label));
  const genDone = genTasks.filter((t) => snap.states[t.id] === 'done').length;
  const lit = Math.round((genDone / Math.max(1, genTasks.length)) * frames);
  const agents = Object.keys(snap.busy);

  return (
    <div className="zuo-cc">
      <div className="zuo-cc__panel">
        <div className="zuo-cc__head">
          <span className="zuo-cc__sandbox">Sandbox · sample data</span>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="zuo-btn zuo-btn--small" onClick={() => (snap.finished ? (reset(), setRunning(true)) : setRunning((r) => !r))}>
              {running ? 'Pause' : snap.finished ? 'Run again' : snap.minute ? 'Resume' : 'Start production'}
            </button>
            <button type="button" className="zuo-btn zuo-btn--ghost zuo-btn--small" onClick={() => reset()}>Reset</button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 8 }}>
          <label className="zuo-field--check" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={qa} onChange={(e) => { setQa(e.target.checked); reset(e.target.checked); }} /> <span className="zuo-small">Inject a QA issue (shows the rework loop)</span>
          </label>
          <label className="zuo-small" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            Speed <input type="range" min={1} max={6} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} aria-label="Simulation speed" />
          </label>
        </div>
        <div className="zuo-cc__bar" aria-hidden="true"><span style={{ width: `${(done / tasks.length) * 100}%` }} /></div>
        <div className="zuo-cc__graph">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Task dependency graph: ${done} of ${tasks.length} tasks complete`}>
            {stages.map((st, ci) => (
              <text key={st.id} x={colW * ci + colW / 2} y={26} textAnchor="middle" fill="#9aa1ae" fontSize={12} fontFamily="JetBrains Mono">{st.label.toUpperCase()}</text>
            ))}
            {tasks.flatMap((t) => t.depends.map((d) => {
              const a = pos.get(d);
              const b = pos.get(t.id);
              if (!a || !b) return null;
              const active = snap.states[t.id] === 'running';
              return <path key={`${d}-${t.id}`} d={`M${a.x + 64},${a.y} C${(a.x + b.x) / 2},${a.y} ${(a.x + b.x) / 2},${b.y} ${b.x - 64},${b.y}`} fill="none" stroke={active ? '#3d8bff' : 'rgba(201,206,216,.2)'} strokeWidth={active ? 2 : 1} />;
            }))}
            {tasks.map((t) => {
              const p = pos.get(t.id)!;
              const st = snap.states[t.id];
              return (
                <g key={t.id} transform={`translate(${p.x - 64},${p.y - 22})`}>
                  <rect width={128} height={44} rx={8} fill="rgba(10,12,17,.95)" stroke={COLORS[st]} strokeWidth={st === 'running' ? 2 : 1} />
                  <rect width={(1 - snap.remaining[t.id] / t.minutes) * 128} height={3} y={41} fill={COLORS[st]} />
                  <text x={64} y={19} textAnchor="middle" fill="#eef1f6" fontSize={11} fontFamily="Manrope" fontWeight={600}>{t.label.length > 20 ? `${t.label.slice(0, 19)}…` : t.label}</text>
                  <text x={64} y={33} textAnchor="middle" fill={TEXT[st]} fontSize={9} fontFamily="JetBrains Mono">{t.qaGate ? 'QA GATE · ' : ''}{st.toUpperCase()}</text>
                </g>
              );
            })}
          </svg>
        </div>
        <p className="zuo-kicker" style={{ marginTop: 14 }}>Sequence assembly</p>
        <div className="zuo-cc__frames" aria-label={`${lit} of ${frames} shots assembled`} role="img">
          {Array.from({ length: frames }, (_, k) => <span key={k} className={k < lit ? 'is-on' : ''} />)}
        </div>
      </div>
      <div className="zuo-cc__panel">
        <dl className="zuo-cc__stats">
          <div><dt>Simulated time</dt><dd>{Math.floor(snap.minute / 60)}h {snap.minute % 60}m</dd></div>
          <div><dt>Sample cost</dt><dd>{money(snap.cost)}</dd></div>
          <div><dt>Tasks</dt><dd>{done}/{tasks.length}</dd></div>
        </dl>
        <div className="zuo-cc__cols">
        <div>
        <p className="zuo-kicker">Agent orchestration</p>
        <ul className="zuo-cc__log" style={{ maxHeight: 'none', marginBottom: 16 }}>
          {agents.map((a) => {
            const t = tasks.find((x) => x.id === snap.busy[a]);
            return <li key={a}><strong style={{ color: t ? '#3d8bff' : '#9aa1ae' }}>{a}</strong> — {t ? t.label : 'idle'}</li>;
          })}
        </ul>
        </div>
        <div>
        <p className="zuo-kicker">Event log</p>
        <ol className="zuo-cc__log" aria-live="polite" aria-relevant="additions">
          {snap.log.slice().reverse().slice(0, 30).map((l, k) => <li key={`${l.minute}-${k}`}><time>T+{l.minute}m</time>{l.text}</li>)}
          {!snap.log.length && <li>Press “Start production” to begin the simulation.</li>}
        </ol>
        </div>
        </div>
      </div>
    </div>
  );
}
