import { describe, expect, it } from 'vitest';
import { calculate, formatDuration, money } from './economics';

describe('production economics', () => {
  it('matches the founder-reported defaults', () => {
    const r = calculate({ duration: 90, hours: 1, cost: 100, revenue: 500, episodes: 12 });
    expect(r.runtimeSeconds).toBe(1080);
    expect(r.hours).toBe(12);
    expect(r.expenses).toBe(1200);
    expect(r.revenue).toBe(6000);
    expect(r.contribution).toBe(4800);
    expect(r.margin).toBeCloseTo(0.8);
  });
  it('handles zero revenue and bad input', () => {
    const r = calculate({ duration: NaN, hours: -1, cost: 50, revenue: 0, episodes: 0 });
    expect(r.margin).toBe(0);
    expect(r.contribution).toBe(-50);
    expect(r.runtimeSeconds).toBe(0);
  });
  it('formats', () => {
    expect(formatDuration(1080)).toBe('18:00');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(money(-1200)).toBe('−$1,200');
  });
});
