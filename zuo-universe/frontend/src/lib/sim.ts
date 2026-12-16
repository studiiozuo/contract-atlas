import type { SimTask } from './types';

/**
 * Deterministic production-workflow simulator (sandbox, sample data only).
 * Tasks start when all dependencies are done and their agent is free. A QA gate
 * can reject once, sending its upstream task back for rework.
 */
export type TaskState = 'pending' | 'ready' | 'running' | 'done' | 'rework';

export interface SimSnapshot {
  minute: number;
  states: Record<string, TaskState>;
  remaining: Record<string, number>;
  cost: number;
  log: { minute: number; text: string }[];
  finished: boolean;
  busy: Record<string, string | null>;
}

export function createSim(tasks: SimTask[], opts: { injectQaIssue?: boolean } = {}) {
  const states: Record<string, TaskState> = {};
  const remaining: Record<string, number> = {};
  const busy: Record<string, string | null> = {};
  const rejected = new Set<string>();
  let minute = 0;
  let cost = 0;
  const log: SimSnapshot['log'] = [];
  tasks.forEach((t) => { states[t.id] = 'pending'; remaining[t.id] = t.minutes; busy[t.agent] = null; });
  const byId = new Map(tasks.map((t) => [t.id, t]));

  const depsDone = (t: SimTask) => t.depends.every((d) => states[d] === 'done');

  function schedule() {
    for (const t of tasks) {
      if ((states[t.id] === 'pending' || states[t.id] === 'rework') && depsDone(t)) states[t.id] = 'ready';
      if (states[t.id] === 'ready' && !busy[t.agent]) {
        states[t.id] = 'running';
        busy[t.agent] = t.id;
        log.push({ minute, text: `${t.agent} started “${t.label}”` });
      }
    }
  }

  function step(minutes = 1): SimSnapshot {
    for (let k = 0; k < minutes; k++) {
      schedule();
      minute += 1;
      for (const t of tasks) {
        if (states[t.id] !== 'running') continue;
        remaining[t.id] -= 1;
        cost += t.cost / Math.max(1, t.minutes);
        if (remaining[t.id] <= 0) {
          busy[t.agent] = null;
          if (t.qaGate && opts.injectQaIssue && !rejected.has(t.id)) {
            rejected.add(t.id);
            const upstream = byId.get(t.depends[t.depends.length - 1]);
            log.push({ minute, text: `QA gate “${t.label}” rejected: character drift detected → rework` });
            if (upstream) {
              states[upstream.id] = 'rework';
              remaining[upstream.id] = Math.ceil(upstream.minutes / 2);
            }
            states[t.id] = 'pending';
            remaining[t.id] = t.minutes;
          } else {
            states[t.id] = 'done';
            log.push({ minute, text: `${t.agent} finished “${t.label}”` });
          }
        }
      }
    }
    return snapshot();
  }

  function snapshot(): SimSnapshot {
    return { minute, states: { ...states }, remaining: { ...remaining }, cost, log: log.slice(-60), finished: tasks.every((t) => states[t.id] === 'done'), busy: { ...busy } };
  }

  return { step, snapshot };
}
