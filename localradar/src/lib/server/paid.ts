import "server-only";
import { PlacesError } from "../places/core";
import { cached, guard, record, remember, throttle } from "./usage";

/**
 * Wrap a billable Google call: duplicate-request cache → budget guard → throttle →
 * call → usage ledger. Rate-limit errors are surfaced to the client as 429 so agents can
 * show the "rate limited" state.
 */
export async function paid<T>(opts: { sku: string; key: string; approval?: string | null; userId?: string | null }, fn: () => Promise<T>): Promise<{ value: T; cached: boolean }> {
  const hit = cached<T>(opts.key);
  if (hit !== undefined) return { value: hit, cached: true };
  await guard(opts.sku, opts.approval);
  await throttle();
  try {
    const value = await fn();
    await record(opts.sku, true, opts.userId);
    remember(opts.key, value);
    return { value, cached: false };
  } catch (e) {
    // Failed calls are logged with zero estimated cost.
    if (!(e instanceof PlacesError && e.code === "not_configured")) await record(opts.sku, false, opts.userId);
    throw e;
  }
}
