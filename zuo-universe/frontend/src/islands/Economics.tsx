import { useMemo, useState } from 'react';
import { calculate, formatDuration, money, type EconInputs } from '../lib/economics';
import type { IslandProps } from './context';

const FIELDS: { key: keyof EconInputs; label: string; unit: string; min: number; max: number; step: number }[] = [
  { key: 'duration', label: 'Episode duration', unit: 'seconds', min: 15, max: 1800, step: 5 },
  { key: 'hours', label: 'Production time per episode', unit: 'hours', min: 0, max: 40, step: 0.25 },
  { key: 'cost', label: 'Direct production cost per episode', unit: 'USD', min: 0, max: 5000, step: 10 },
  { key: 'revenue', label: 'Revenue per commissioned episode', unit: 'USD', min: 0, max: 20000, step: 50 },
  { key: 'episodes', label: 'Episodes per season', unit: 'episodes', min: 1, max: 52, step: 1 },
];

/** Live production economics calculator (sliders + exact inputs). */
export function Economics({ ctx, props }: IslandProps<{ defaults: EconInputs }>) {
  const defaults = props.defaults ?? ctx.data.economics.inputs;
  const [v, setV] = useState<EconInputs>(defaults);
  const r = useMemo(() => calculate(v), [v]);
  const set = (k: keyof EconInputs, raw: string) => {
    const n = Number(raw);
    setV((o) => ({ ...o, [k]: Number.isFinite(n) ? n : 0 }));
  };
  const out: [string, string][] = [
    ['Total runtime', formatDuration(r.runtimeSeconds)],
    ['Estimated production hours', `${r.hours.toFixed(1)} h`],
    ['Direct production expenses', money(r.expenses)],
    ['Potential revenue', money(r.revenue)],
    ['Contribution before founder labour & overhead', money(r.contribution)],
    ['Contribution margin', `${(r.margin * 100).toFixed(1)}%`],
  ];
  return (
    <div className="zuo-econ__grid">
      <fieldset className="zuo-econ__inputs">
        <legend className="zuo-kicker">Assumptions — edit any value</legend>
        {FIELDS.map((f) => (
          <div className="zuo-range" key={f.key}>
            <div className="zuo-range__row">
              <label htmlFor={`econ-${f.key}`} className="zuo-field__label">{f.label} <span className="zuo-muted">({f.unit})</span></label>
              <input id={`econ-${f.key}`} type="number" inputMode="decimal" min={0} step={f.step} value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} />
            </div>
            <input type="range" aria-label={`${f.label} slider`} min={f.min} max={Math.max(f.max, v[f.key])} step={f.step} value={v[f.key]} onChange={(e) => set(f.key, e.target.value)} />
          </div>
        ))}
        <button type="button" className="zuo-btn zuo-btn--ghost zuo-btn--small" onClick={() => setV(defaults)}>Reset to founder-reported figures</button>
      </fieldset>
      <dl className="zuo-econ__out" aria-live="polite">
        {out.map(([k, val]) => <div key={k}><dt>{k}</dt><dd>{val}</dd></div>)}
      </dl>
    </div>
  );
}
