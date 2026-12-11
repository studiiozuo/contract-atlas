import "server-only";
// AES-256-GCM encryption for integration credentials stored in the database.
// Key: PW_ENCRYPTION_KEY (32 bytes, hex or base64). Secrets are decrypted only server-side and never returned to the browser.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key(): Buffer {
  const raw = process.env.PW_ENCRYPTION_KEY;
  if (!raw) throw new Error("PW_ENCRYPTION_KEY is not configured — cannot store credentials");
  const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  return buf.length === 32 ? buf : createHash("sha256").update(raw).digest();
}
export const encryptionConfigured = () => !!process.env.PW_ENCRYPTION_KEY;

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1:${iv.toString("base64")}:${c.getAuthTag().toString("base64")}:${enc.toString("base64")}`;
}
export function decryptSecret(blob: string): string {
  const [v, iv, tag, data] = blob.split(":");
  if (v !== "v1") throw new Error("Unknown secret format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}
/** Safe-to-display hint, e.g. "••••3f9a". */
export const maskSecret = (s?: string) => (s ? `••••${s.slice(-4)}` : "");
