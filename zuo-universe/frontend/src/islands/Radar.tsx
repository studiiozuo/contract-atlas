import 'd3-transition'; // side-effect: adds selection.transition()
import { useEffect, useMemo, useRef, useState } from 'react';
import { select, scaleLinear } from 'd3';
import { lineRadialClosed } from './radarMath';
import { num, str } from '../lib/data';
import { useMotion } from '../lib/hooks';
import type { IslandProps } from './context';

const GROUP_LABEL: Record<string, string> = { creative: 'Creative', technical: 'Technical', craft: 'Craft & production', business: 'Business' };

/**
 * Interactive radar chart (D3). Each axis links to its evidence; the table
 * below the chart is the accessible equivalent.
 */
export function Radar({ ctx }: IslandProps) {
  const skills = ctx.data.skills.filter((s) => s.score != null);
  const svg = useRef<SVGSVGElement>(null);
  const motion = useMotion();
  const [active, setActive] = useState<number | null>(null);
  const [group, setGroup] = useState<string | null>(null);
  const groups = useMemo(() => Array.from(new Set(skills.map((s) => str(s.group)))), [skills]);

  useEffect(() => {
    if (!svg.current || !skills.length) return;
    const W = 900;
    const H = 560;
    const R = 195;
    const n = skills.length;
    const r = scaleLinear().domain([0, 100]).range([0, R]);
    const root = select(svg.current);
    root.selectAll('*').remove();
    const g = root.append('g').attr('transform', `translate(${W / 2},${H / 2})`);
    [20, 40, 60, 80, 100].forEach((v) => {
      g.append('circle').attr('r', r(v)).attr('fill', 'none').attr('stroke', 'rgba(201,206,216,.14)');
      g.append('text').attr('x', 4).attr('y', -r(v) - 2).attr('fill', '#868c99').attr('font-size', 10).attr('font-family', 'JetBrains Mono').text(v);
    });
    const angle = (i: number) => (i / n) * Math.PI * 2 - Math.PI / 2;
    skills.forEach((s, i) => {
      const a = angle(i);
      const dim = group && str(s.group) !== group;
      g.append('line').attr('x2', Math.cos(a) * R).attr('y2', Math.sin(a) * R).attr('stroke', 'rgba(201,206,216,.12)');
      const lx = Math.cos(a) * (R + 22);
      const ly = Math.sin(a) * (R + 22);
      g.append('text')
        .attr('x', lx).attr('y', ly)
        .attr('text-anchor', Math.abs(Math.cos(a)) < 0.2 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end')
        .attr('dominant-baseline', 'middle')
        .attr('fill', dim ? '#4a505c' : active === i ? '#ffffff' : '#c3c8d2')
        .attr('font-size', 11.5).attr('font-family', 'Manrope').attr('font-weight', 600)
        .text(s.title);
    });
    const pts = skills.map((s, i) => [angle(i), r(num(s.score))] as [number, number]);
    const path = g.append('path')
      .attr('d', lineRadialClosed(pts.map(([a]) => [a, 0])))
      .attr('fill', 'rgba(61,139,255,.16)').attr('stroke', '#3d8bff').attr('stroke-width', 1.5);
    if (motion) path.transition().duration(1100).attr('d', lineRadialClosed(pts));
    else path.attr('d', lineRadialClosed(pts));
    skills.forEach((s, i) => {
      const [a, rr] = pts[i];
      const dim = group && str(s.group) !== group;
      const link = str(s.evidence_link);
      const anchor = g.append('a')
        .attr('href', link ? (link.startsWith('/') ? ctx.data.site.home.replace(/\/$/, '') + link : link) : '#capabilities')
        .attr('aria-label', `${s.title}: ${num(s.score)} out of 100 (provisional). View evidence.`)
        .on('mouseenter focus', () => setActive(i))
        .on('mouseleave blur', () => setActive(null));
      anchor.append('circle')
        .attr('cx', Math.cos(a) * rr).attr('cy', Math.sin(a) * rr)
        .attr('r', active === i ? 7 : 5)
        .attr('fill', dim ? '#2a2f3a' : '#eef1f6').attr('stroke', '#3d8bff').attr('stroke-width', 2);
    });
  }, [skills, active, group, motion, ctx.data.site.home]);

  if (!skills.length) return null;
  const s = active != null ? skills[active] : null;
  return (
    <div className="zuo-grid zuo-grid--2" style={{ alignItems: 'center' }}>
      <svg ref={svg} viewBox="0 0 900 560" role="group" aria-label="Capability radar chart (provisional scores). The same data is in the table below." />
      <div>
        <div className="zuo-cmp__tabs" role="toolbar" aria-label="Highlight a category">
          <button type="button" className="zuo-iconbtn" aria-pressed={!group} onClick={() => setGroup(null)}>All</button>
          {groups.map((gname) => <button key={gname} type="button" className="zuo-iconbtn" aria-pressed={group === gname} onClick={() => setGroup(group === gname ? null : gname)}>{GROUP_LABEL[gname] ?? gname}</button>)}
        </div>
        <div className="zuo-panel" aria-live="polite">
          {s ? (
            <>
              <p className="zuo-kicker">{GROUP_LABEL[str(s.group)] ?? ''} · {num(s.score)}/100 provisional</p>
              <h3>{s.title}</h3>
              <p>{str(s.evidence)}</p>
            </>
          ) : (
            <p className="zuo-muted">Hover or focus a point to see the evidence behind it. Select it to open that evidence.</p>
          )}
        </div>
      </div>
    </div>
  );
}
