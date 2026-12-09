import "server-only";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/** True when `ant auth login` (Anthropic SDK credential profile) is set up on this machine. */
function hasAnthropicProfile(): boolean {
  if (process.env.VERCEL) return false; // serverless: use ANTHROPIC_API_KEY
  if (process.env.ANTHROPIC_PROFILE) return true;
  const dir = process.env.ANTHROPIC_CONFIG_DIR || (process.env.XDG_CONFIG_HOME ? path.join(process.env.XDG_CONFIG_HOME, "anthropic") : process.platform === "win32" ? path.join(process.env.APPDATA ?? "", "Anthropic") : path.join(homedir(), ".config", "anthropic"));
  try {
    return existsSync(path.join(dir, "configs"));
  } catch {
    return false;
  }
}

export const env = {
  placesKey: process.env.GOOGLE_PLACES_API_KEY ?? "",
  anthropicKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  supabaseService: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  mapsBrowserKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "",
  approvalSecret: process.env.APPROVAL_SECRET ?? "",
  /** Overrides for the server budget defaults. */
  monthlyBudget: Number(process.env.BUDGET_MONTHLY_USD ?? "") || undefined,
  dailyBudget: Number(process.env.BUDGET_DAILY_USD ?? "") || undefined,
};

export const hasPlaces = () => !!env.placesKey;
export const anthropicProfile = hasAnthropicProfile();
export const hasAnthropic = () => !!env.anthropicKey || anthropicProfile;
export const hasSupabase = () => !!(env.supabaseUrl && env.supabaseAnon);
export const hasSupabaseAdmin = () => !!(env.supabaseUrl && env.supabaseService);
