// Mail settings from .env. @sp/db loads the workspace .env when it is imported.
import "@sp/db";

export type Env = Record<string, string | undefined>;

const v = (env: Env, k: string) => env[k]?.trim() || undefined;
const bool = (s: string | undefined, d: boolean) => (s === undefined ? d : /^(1|true|yes)$/i.test(s));

export type TransportConfig =
  | { kind: "smtp"; host: string; port: number; secure: boolean; user: string; pass: string }
  | { kind: "gmail"; user: string; clientId: string; clientSecret: string; refreshToken: string };

export type InboxConfig =
  | { kind: "password"; host: string; port: number; secure: boolean; user: string; pass: string }
  | { kind: "gmail"; user: string; clientId: string; clientSecret: string; refreshToken: string };

export type MailConfig = {
  transport: TransportConfig | null;
  inbox: InboxConfig | null;
  /** Base URL of the unsubscribe server; null means unsubscribe links are mailto: links. */
  publicBaseUrl: string | null;
  unsubscribeSecret: string | null;
  problems: string[];
};

export function readMailConfig(env: Env = process.env): MailConfig {
  const problems: string[] = [];
  const kind = (v(env, "MAIL_TRANSPORT") ?? "smtp").toLowerCase();
  let transport: TransportConfig | null = null;
  let inbox: InboxConfig | null = null;

  if (kind === "gmail") {
    const g = {
      user: v(env, "GMAIL_USER"), clientId: v(env, "GMAIL_CLIENT_ID"),
      clientSecret: v(env, "GMAIL_CLIENT_SECRET"), refreshToken: v(env, "GMAIL_REFRESH_TOKEN"),
    };
    if (g.user && g.clientId && g.clientSecret && g.refreshToken) {
      const full = { kind: "gmail" as const, user: g.user, clientId: g.clientId, clientSecret: g.clientSecret, refreshToken: g.refreshToken };
      transport = full;
      inbox = full;
    } else problems.push("Gmail needs GMAIL_USER, GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN");
  } else if (kind === "smtp") {
    const host = v(env, "SMTP_HOST"), user = v(env, "SMTP_USER"), pass = v(env, "SMTP_PASS");
    const port = Number(v(env, "SMTP_PORT") ?? 587);
    if (host && user && pass) transport = { kind: "smtp", host, port, secure: bool(v(env, "SMTP_SECURE"), port === 465), user, pass };
    else problems.push("SMTP needs SMTP_HOST, SMTP_USER and SMTP_PASS");

    // The inbox where replies, bounces and unsubscribe emails arrive. Defaults to the SMTP login.
    const ih = v(env, "IMAP_HOST"), iu = v(env, "IMAP_USER") ?? user, ip = v(env, "IMAP_PASS") ?? pass;
    const iport = Number(v(env, "IMAP_PORT") ?? 993);
    if (ih && iu && ip) inbox = { kind: "password", host: ih, port: iport, secure: bool(v(env, "IMAP_SECURE"), iport === 993), user: iu, pass: ip };
    else problems.push("Reading replies needs IMAP_HOST (and IMAP_USER / IMAP_PASS if they differ from SMTP)");
  } else {
    problems.push(`MAIL_TRANSPORT must be smtp or gmail, not "${kind}"`);
  }

  let publicBaseUrl: string | null = null;
  const base = v(env, "PUBLIC_BASE_URL");
  const unsubscribeSecret = v(env, "UNSUBSCRIBE_SECRET") ?? null;
  if (base) {
    try {
      const u = new URL(base);
      if (!/^https?:$/.test(u.protocol)) throw new Error();
      if (/^(localhost|127\.|10\.|192\.168\.|0\.0\.0\.0|\[::1\])/.test(u.hostname)) {
        problems.push(`PUBLIC_BASE_URL (${base}) isn't reachable by recipients. Use a public URL for the unsubscribe server, or leave it empty to use reply-to-unsubscribe links`);
      }
      publicBaseUrl = u.toString().replace(/\/$/, "");
    } catch {
      problems.push("PUBLIC_BASE_URL is not a valid http(s) URL");
    }
    if (!unsubscribeSecret || unsubscribeSecret.length < 16) problems.push("Set UNSUBSCRIBE_SECRET (16+ random characters) to sign unsubscribe links");
  }

  return { transport, inbox, publicBaseUrl, unsubscribeSecret, problems };
}
