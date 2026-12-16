import { parseArgs } from "node:util";
import { prisma } from "@sp/db";
import { readMailConfig } from "./config.js";
import { checkInbox, imapSource } from "./inbox.js";
import { planQueue, sentToday } from "./queue.js";
import { describeWindow, inWindow, nextOpening, parseWindow } from "./window.js";
import { createMailer, identityFor } from "./send.js";
import { createUnsubscribeServer } from "./server.js";
import { previewMessages } from "./approval.js";
import { readiness, runWorker, workerStatus } from "./worker.js";

const HELP = `Usage:
  pnpm sender status              readiness, worker state, today's count and the queue
  pnpm sender preview             show the next emails exactly as they'd be sent (sends nothing)
  pnpm sender run [--once]        start the send worker (or do one pass and exit)
  pnpm sender check-inbox         read new replies, bounces and unsubscribes once
  pnpm sender test-email [--to <addr>]   send one test email (default: to your sender address)
  pnpm sender serve [--port 3001] run the public unsubscribe page

Only emails you approved in the dashboard are ever sent.`;

const ts = () => new Date().toLocaleTimeString();
const log = (s: string) => console.log(`[${ts()}] ${s}`);

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { once: { type: "boolean" }, to: { type: "string" }, port: { type: "string" }, help: { type: "boolean", short: "h" } },
  });
  const cmd = positionals[0];
  if (!cmd || values.help) return void console.log(HELP);
  const mail = readMailConfig();

  if (cmd === "status") {
    const problems = await readiness(prisma, mail);
    const { running, state } = await workerStatus(prisma);
    const settings = await prisma.settings.findUnique({ where: { id: "default" } });
    console.log(problems.length ? `Not ready to send:\n- ${problems.join("\n- ")}` : "Ready to send.");
    console.log(`Worker: ${running ? `running (pid ${state?.pid})` : "stopped"}${state?.lastError ? ` · last error: ${state.lastError}` : ""}`);
    console.log(`Sent today: ${await sentToday(prisma)} of ${settings?.dailySendCap ?? "?"}`);
    const win = parseWindow(settings?.sendWindow);
    console.log(`Send hours: ${describeWindow(win)}${inWindow(win, new Date()) ? " · open now" : ` · closed, opens ${nextOpening(win, new Date()).toLocaleString()}`}`);
    console.log(`Unsubscribe links: ${mail.publicBaseUrl ? `${mail.publicBaseUrl}/u/...` : "mailto: (reply to unsubscribe)"}`);
    const q = await planQueue(prisma);
    for (const i of q) console.log(`  ${i.state.padEnd(8)} ${i.companyName} · ${i.type}${i.reason ? ` · ${i.reason}` : ""}${i.dueAt && i.state === "waiting" ? ` · ${i.dueAt.toLocaleString()}` : ""}`);
    if (!q.length) console.log("  Queue is empty. Approve drafts in the dashboard.");
    return;
  }

  if (cmd === "preview") {
    const ready = (await planQueue(prisma)).filter((i) => i.state === "ready");
    if (!ready.length) return void console.log("Nothing is ready to send.");
    const previews = await previewMessages(prisma, mail, ready.map((r) => r.id));
    const identity = await identityFor(prisma);
    for (const r of ready) {
      const p = previews.get(r.id)!;
      console.log(`\n──────── ${r.companyName} · ${r.type}`);
      console.log(`From: ${identity?.senderName} <${identity?.senderEmail}>\nTo: ${r.to}\nSubject: ${p.subject}\n\n${p.text}`);
      if (p.problems.length) console.log(`!! Would not send: ${p.problems.join("; ")}`);
    }
    return;
  }

  if (cmd === "check-inbox") {
    if (!mail.inbox) throw new Error(mail.problems.join("\n") || "No inbox configured");
    const results = await checkInbox(prisma, imapSource(mail.inbox), log);
    const counts = results.reduce<Record<string, number>>((a, r) => ({ ...a, [r.kind]: (a[r.kind] ?? 0) + 1 }), {});
    console.log(`Checked ${results.length} new message(s):`, counts);
    return;
  }

  if (cmd === "test-email") {
    if (!mail.transport) throw new Error(mail.problems.join("\n") || "No mail transport configured");
    const identity = await identityFor(prisma);
    if (!identity) throw new Error("Settings are missing");
    const to = values.to ?? identity.senderEmail;
    await createMailer(mail.transport).sendMail({
      from: { name: identity.senderName, address: identity.senderEmail },
      to,
      subject: "Studio Prospector test email",
      text: `This is a test from Studio Prospector. If you can read it, sending works.\n\n${identity.senderName}, ${identity.studioName}\n${identity.postalAddress}\n`,
      messageId: `<sp-test.${Date.now()}@${identity.senderEmail.split("@")[1]}>`,
      headers: {},
    });
    console.log(`Sent a test email to ${to}.`);
    return;
  }

  if (cmd === "serve") {
    if (!mail.unsubscribeSecret || mail.unsubscribeSecret.length < 16) throw new Error("Set UNSUBSCRIBE_SECRET (16+ random characters) in .env first");
    const port = Number(values.port ?? process.env.UNSUBSCRIBE_PORT ?? 3001);
    const server = createUnsubscribeServer(prisma, mail.unsubscribeSecret);
    server.listen(port, () => log(`Unsubscribe page on http://localhost:${port}/u/<token>. Expose it at PUBLIC_BASE_URL.`));
    const stop = () => server.close();
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    await new Promise((r) => server.on("close", r));
    return;
  }

  if (cmd === "run") {
    if (!mail.transport) throw new Error(`Not ready to send:\n- ${(await readiness(prisma, mail)).join("\n- ")}`);
    const controller = new AbortController();
    const stop = () => { log("Stopping…"); controller.abort(); };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    log(values.once ? "Sender: one pass" : "Sender started. Ctrl-C to stop.");
    const r = await runWorker({
      prisma, mail, mailer: createMailer(mail.transport),
      inbox: mail.inbox ? imapSource(mail.inbox) : null,
      log, signal: controller.signal, once: values.once,
    });
    log(`Sender stopped (${r.stoppedBecause}); sent ${r.sent}.`);
    if (r.stoppedBecause.startsWith("Mail login failed")) process.exitCode = 1;
    return;
  }

  console.log(HELP);
  process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
