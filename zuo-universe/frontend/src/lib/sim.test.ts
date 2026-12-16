import { describe, expect, it } from 'vitest';
import { createSim } from './sim';
import type { SimTask } from './types';

const tasks: SimTask[] = [
  { id: 'a', stage: 's1', label: 'Script', minutes: 3, cost: 1, depends: [], agent: 'Writer' },
  { id: 'b', stage: 's2', label: 'Frames', minutes: 4, cost: 8, depends: ['a'], agent: 'Generator' },
  { id: 'c', stage: 's2', label: 'Music', minutes: 2, cost: 2, depends: ['a'], agent: 'Composer' },
  { id: 'q', stage: 's3', label: 'QA', minutes: 1, cost: 0, depends: ['c', 'b'], agent: 'QA', qaGate: true },
];

describe('workflow simulator', () => {
  it('respects dependencies and finishes', () => {
    const sim = createSim(tasks);
    let s = sim.step(1);
    expect(s.states.a).toBe('running');
    expect(s.states.b).toBe('pending');
    for (let i = 0; i < 20 && !s.finished; i++) s = sim.step(1);
    expect(s.finished).toBe(true);
    expect(s.cost).toBeCloseTo(11, 5);
  });
  it('runs independent tasks in parallel', () => {
    const sim = createSim(tasks);
    const s = sim.step(4);
    expect(s.states.b).toBe('running');
    expect(['running', 'done']).toContain(s.states.c);
  });
  it('QA rejection sends work back once', () => {
    const sim = createSim(tasks, { injectQaIssue: true });
    let s = sim.step(1);
    for (let i = 0; i < 40 && !s.finished; i++) s = sim.step(1);
    expect(s.finished).toBe(true);
    expect(s.log.some((l) => l.text.includes('rejected'))).toBe(true);
  });
});
