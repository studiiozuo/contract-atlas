import "server-only";
// Server-side credential vault. Values entered on the Integrations page are encrypted with AES-256-GCM
// (key derived from SECRETS_KEY or AUTH_SECRET) before they are stored. Environment variables always win.
// Values are never returned to the browser — only a masked hint.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { db, now } from "./db";

interface SecretDoc { id: string; iv: string; tag: string; data: string; hint: string; updatedAt: string }
const key = () => createHash("sha256").update(process.env.SECRETS_KEY ?? process.env.AUTH_SECRET ?? "dev-only-secret-change-me").digest();

export async function setSecret(name: string, value: string) {
  if (!value) return db.remove("secrets", name);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(value, "utf8"), c.final()]);
  const doc: SecretDoc = { id: name, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64"), hint: value.length > 8 ? `••••${value.slice(-4)}` : "••••", updatedAt: now() };
  await db.upsert("secrets", doc);
}
export async function getSecret(name: string): Promise<string | undefined> {
  const env = process.env[name];
  if (env) return env;
  const doc = await db.get<SecretDoc>("secrets", name);
  if (!doc) return undefined;
  try {
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(doc.iv, "base64"));
    d.setAuthTag(Buffer.from(doc.tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(doc.data, "base64")), d.final()]).toString("utf8");
  } catch {
    return undefined; // key rotated — treat as unset
  }
}
export async function secretState(name: string): Promise<{ set: boolean; source: "env" | "vault" | null; hint?: string }> {
  if (process.env[name]) return { set: true, source: "env", hint: "set in environment" };
  const doc = await db.get<SecretDoc>("secrets", name);
  return doc ? { set: true, source: "vault", hint: doc.hint } : { set: false, source: null };
}
