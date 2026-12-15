/**
 * Shared spend cap for one pipeline run. Agents reserve a slice before starting
 * (their SDK maxBudgetUsd), then settle what they actually spent, so concurrent
 * agents can never be granted more than the run has left.
 */
export class Budget {
  private spent = 0;
  private reserved = 0;
  constructor(readonly capUsd: number) {}

  get spentUsd() { return this.spent; }
  get remainingUsd() { return Math.max(0, this.capUsd - this.spent - this.reserved); }

  /** Reserve up to `wanted` dollars. Returns null when less than `min` is left. */
  reserve(wanted: number, min = 0.05): { amount: number; settle: (actual: number) => void } | null {
    const amount = Math.min(wanted, this.remainingUsd);
    if (amount < min) return null;
    this.reserved += amount;
    let settled = false;
    return {
      amount,
      settle: (actual: number) => {
        if (settled) return;
        settled = true;
        this.reserved -= amount;
        this.spent += Math.max(0, actual);
      },
    };
  }
}
