// The public unsubscribe page. It can do exactly one thing: add an address to the suppression list.
// It shows no lead data and is separate from the dashboard, which must stay private.
import http from "node:http";
import type { PrismaClient } from "@sp/db";
import { applyUnsubscribe, verifyToken } from "./unsubscribe.js";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function mask(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 2)}${"•".repeat(Math.max(1, local.length - 2))}@${domain}`;
}

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;background:#f4f4f5;color:#18181b;margin:0;display:grid;place-items:center;min-height:100vh}
main{background:#fff;border:1px solid #e4e4e7;border-radius:10px;padding:2rem;max-width:26rem;margin:1rem}
h1{font-size:1.25rem;margin:0 0 .5rem}button{font:inherit;background:#18181b;color:#fff;border:0;border-radius:6px;padding:.6rem 1rem;cursor:pointer}
@media (prefers-color-scheme:dark){body{background:#0d0e0f;color:#ececee}main{background:#141517;border-color:#2a2c30}button{background:#ececee;color:#141517}}</style>
</head><body><main>${body}</main></body></html>`;
}

export function createUnsubscribeServer(prisma: PrismaClient, secret: string) {
  return http.createServer(async (req, res) => {
    const send = (status: number, html: string) => {
      res.writeHead(status, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
      });
      res.end(html);
    };
    try {
      const url = new URL(req.url ?? "/", "http://x");
      if (url.pathname === "/healthz") return void res.writeHead(200).end("ok");
      const m = /^\/u\/([^/]+)$/.exec(url.pathname);
      const id = m ? verifyToken(secret, decodeURIComponent(m[1]!)) : null;
      if (!id) return send(404, page("Link not found", "<h1>This link isn't valid</h1><p>Reply to the email with “unsubscribe” and we'll remove you.</p>"));

      const msg = await prisma.message.findUnique({ where: { id }, include: { contact: true } });
      const settings = await prisma.settings.findUnique({ where: { id: "default" }, select: { studioName: true } });
      const studio = esc(settings?.studioName ?? "us");
      const email = msg?.contact?.email?.toLowerCase();
      if (!email) {
        return send(200, page("Unsubscribe", `<h1>We no longer hold your details</h1><p>${studio} has deleted the record this link pointed to. To be sure you're never contacted, reply to the email with “unsubscribe”.</p>`));
      }

      if (req.method === "POST") {
        // Drain the body (one-click clients send "List-Unsubscribe=One-Click"); its content doesn't matter.
        for await (const _ of req) { /* discard */ }
        await applyUnsubscribe(prisma, email, "unsubscribe link");
        return send(200, page("Unsubscribed", `<h1>You're unsubscribed</h1><p>${esc(mask(email))} won't get any more emails from ${studio}.</p>`));
      }
      if (req.method !== "GET" && req.method !== "HEAD") return send(405, page("Not allowed", "<h1>Not allowed</h1>"));

      // GET only shows a button: link scanners that open URLs must not unsubscribe people by accident.
      const done = await prisma.suppression.findUnique({ where: { value: email } });
      if (done?.reason === "unsubscribe") {
        return send(200, page("Unsubscribed", `<h1>You're unsubscribed</h1><p>${esc(mask(email))} won't get any more emails from ${studio}.</p>`));
      }
      return send(200, page("Unsubscribe", `<h1>Unsubscribe?</h1><p>Stop all emails from ${studio} to ${esc(mask(email))}.</p>
<form method="post"><button type="submit">Unsubscribe</button></form>`));
    } catch (e) {
      console.error(e);
      send(500, page("Error", "<h1>Something went wrong</h1><p>Reply to the email with “unsubscribe” instead and we'll remove you.</p>"));
    }
  });
}
