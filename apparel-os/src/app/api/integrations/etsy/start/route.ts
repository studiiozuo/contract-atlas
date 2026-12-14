import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { requireRole, requestOrigin } from "@/lib/auth";
import { getSecret, setSecret } from "@/lib/secrets";

/** Etsy OAuth 2.0 authorization-code flow with PKCE. Verifier/state are stored server-side (encrypted). */
export async function GET() {
  try {
    await requireRole("owner");
  } catch {
    return NextResponse.json({ error: "Owner sign-in required" }, { status: 401 });
  }
  const key = await getSecret("ETSY_API_KEY");
  if (!key) return NextResponse.redirect(new URL("/integrations?etsy=missing_key", await requestOrigin()));
  const verifier = randomBytes(48).toString("base64url");
  const state = randomBytes(16).toString("hex");
  await setSecret("ETSY_OAUTH_PKCE", `${state}.${verifier}.${Date.now()}`);
  const origin = await requestOrigin();
  const u = new URL("https://www.etsy.com/oauth/connect");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("redirect_uri", `${origin}/api/integrations/etsy/callback`);
  u.searchParams.set("scope", "listings_r listings_w shops_r transactions_r");
  u.searchParams.set("client_id", key.split(":")[0]);
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
  u.searchParams.set("code_challenge_method", "S256");
  return NextResponse.redirect(u);
}
