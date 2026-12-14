import { beforeAll, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";
import { signAsset, signSession, verifyAssetSig, verifySession } from "@/lib/auth-core";
import { checkToken, issueToken, revokeToken } from "@/lib/tokens";

beforeAll(() => rmSync(".data-test", { recursive: true, force: true }));

describe("sessions", () => {
  it("round-trips and rejects tampering", async () => {
    const c = await signSession("u1", 60);
    expect(await verifySession(c)).toBe("u1");
    expect(await verifySession(c.replace(/.$/, (x) => (x === "a" ? "b" : "a")))).toBeNull();
    expect(await verifySession(await signSession("u1", -10))).toBeNull();
  });
});

describe("signed asset URLs", () => {
  it("verifies signature and expiry", async () => {
    const { exp, sig } = await signAsset("asset1", 600);
    expect(await verifyAssetSig("asset1", String(exp), sig)).toBe(true);
    expect(await verifyAssetSig("asset2", String(exp), sig)).toBe(false);
    expect(await verifyAssetSig("asset1", "1", sig)).toBe(false);
    expect(await verifyAssetSig("asset1", String(exp + 3600), sig)).toBe(false);
  });
});

describe("approval tokens", () => {
  it("stores only a hash, scopes to a design, and can be revoked", async () => {
    const { secret, token } = await issueToken({ scope: "design", designId: "d1", hours: 1, createdBy: "test" });
    expect(JSON.stringify(token)).not.toContain(secret.split(".")[1]);
    expect((await checkToken(secret, "d1")).ok).toBe(true);
    const wrong = await checkToken(secret, "d2");
    expect(wrong.ok).toBe(false);
    expect((await checkToken(secret.slice(0, -2) + "xx", "d1")).ok).toBe(false);
    await revokeToken(token.id);
    const r = await checkToken(secret, "d1");
    expect(r).toEqual({ ok: false, reason: "revoked" });
  });
  it("expires", async () => {
    const { secret } = await issueToken({ scope: "queue", hours: -1, createdBy: "test" });
    expect(await checkToken(secret)).toEqual({ ok: false, reason: "expired" });
  });
});
