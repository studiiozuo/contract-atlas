import { useState } from 'react';
import type { Img } from '../lib/types';
import type { IslandProps } from './context';

interface Cmp { title: string; reference: Img | null; generated: Img | null; final: Img | null }

/** Before/after slider: reference or generated frame against the completed scene. */
export function Compare({ props }: IslandProps<{ items: Cmp[] }>) {
  const items = props.items ?? [];
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<'reference' | 'generated'>('reference');
  const [x, setX] = useState(50);
  const it = items[i];
  if (!it || !it.final) return null;
  const before = (mode === 'generated' && it.generated) || it.reference;
  if (!before) return null;
  return (
    <figure style={{ margin: 0 }}>
      <div className="zuo-cmp__tabs" role="toolbar" aria-label="Comparison">
        {items.length > 1 && items.map((m, k) => <button key={k} type="button" className="zuo-iconbtn" aria-pressed={k === i} onClick={() => setI(k)}>{m.title}</button>)}
        <button type="button" className="zuo-iconbtn" aria-pressed={mode === 'reference'} onClick={() => setMode('reference')}>Reference</button>
        {it.generated && <button type="button" className="zuo-iconbtn" aria-pressed={mode === 'generated'} onClick={() => setMode('generated')}>Generated frame</button>}
      </div>
      <div className="zuo-cmp" style={{ ['--x' as string]: `${x}%` }}>
        <img src={it.final.url} alt={it.final.alt || `${it.title} — completed scene`} />
        <img className="zuo-cmp__top" src={before.url} alt={before.alt || `${it.title} — ${mode}`} />
        <span className="zuo-cmp__handle" />
        <input type="range" min={0} max={100} value={x} onChange={(e) => setX(Number(e.target.value))} aria-label={`Reveal ${mode} versus completed scene`} />
      </div>
      <figcaption className="zuo-muted zuo-small">{it.title}: left — {mode === 'generated' ? 'generated frame' : 'reference'}, right — completed scene.</figcaption>
    </figure>
  );
}
