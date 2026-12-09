import { env, hasAnthropic, hasPlaces, hasSupabase, hasSupabaseAdmin } from "@/lib/server/env";
import { json } from "@/lib/server/http";
import { snapshot } from "@/lib/server/usage";

export const dynamic = "force-dynamic";

export async function GET() {
  return json({
    places: hasPlaces(),
    mapsBrowserKey: !!env.mapsBrowserKey,
    mapId: !!process.env.NEXT_PUBLIC_GOOGLE_MAP_ID,
    anthropic: hasAnthropic(),
    anthropicModel: hasAnthropic() ? env.anthropicModel : null,
    supabase: hasSupabase(),
    supabaseAdmin: hasSupabaseAdmin(),
    usage: await snapshot(),
  });
}
