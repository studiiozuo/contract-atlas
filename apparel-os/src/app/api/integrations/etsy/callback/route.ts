import { NextResponse, type NextRequest } from "next/server";
import { requireRole, requestOrigin } from "@/lib/auth";
import { getSecret, setSecret } from "@/lib/secrets";
import { audit } from "@/lib/services/events";

export async function GET(req: NextRequest) {
  const origin = await requestOrigin();
  const back = (q: string) => NextResponse.redirect(new URL(`/integrations?etsy=${q}`, origin));
  try {
    await requireRole("owner");
  } catch {
    return back("signin");
  }
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const stored = (await getSecret("ETSY_OAUTH_PKCE")) ?? "";
  const [s, verifier, ts] = stored.split(".");
  await setSecret("ETSY_OAUTH_PKCE", "");
  if (!code || !state || state !== s || Date.now() - Number(ts) > 15 * 60_000) return back("state_mismatch");
  const key = (await getSecret("ETSY_API_KEY"))!;
  const r = await fetch("https://api.etsy.com/v3/public/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", client_id: key.split(":")[0], redirect_uri: `${origin}/api/integrations/etsy/callback`, code, code_verifier: verifier }),
  });
  if (!r.ok) return back(`token_error_${r.status}`);
  const t = (await r.json()) as { access_token: string; refresh_token: string; expires_in: number };
  await setSecret("ETSY_ACCESS_TOKEN", t.access_token);
  await setSecret("ETSY_REFRESH_TOKEN", t.refresh_token);
  await setSecret("ETSY_ACCESS_TOKEN_EXPIRES", String(Date.now() + t.expires_in * 1000));
  await audit("Owner", "integration.etsy_oauth_connected");
  return back("connected");
}
