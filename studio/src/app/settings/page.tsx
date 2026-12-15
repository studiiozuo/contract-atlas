import { getIndustries, getSettings } from "@/lib/services";
import { integrationStatus } from "@/lib/status";
import { hasDemo } from "@/lib/demo";
import { Badge, Card, Ext, fmtTime, Notice, PageHeader, Table, td } from "@/components/ui";
import { ActionButton } from "@/components/client";
import { SettingsForm } from "@/components/settings-form";

export default async function SettingsPage() {
  const [settings, industries, status, demo] = await Promise.all([getSettings(), getIndustries(), integrationStatus(), hasDemo()]);
  const missing = status.rows.filter((r) => !r.configured);
  return (
    <>
      <PageHeader title="Settings" sub="Studio identity, budgets, packages, workflow targets and integrations. API keys are read from environment variables on the server and are never shown or stored in the database." />

      <Card title="Integrations & required credentials" className="mb-4" dense>
        <div id="integrations" />
        {missing.length > 0 && <div className="p-4 pb-0"><Notice tone="amber">{missing.length} integration(s) not configured. Add the listed environment variables in your host (e.g. Vercel → Project → Settings → Environment Variables) and redeploy. Everything else keeps working; dependent agents show “Offline”.</Notice></div>}
        <Table head={["Integration", "Status", "Priority", "Environment variables", "Enables", "Docs"]}>
          {status.rows.map((r) => (
            <tr key={r.key}>
              <td className={`${td} font-medium`}>{r.name}</td>
              <td className={td}><Badge tone={r.configured ? "green" : r.required === "required" ? "red" : "amber"}>{r.configured ? "Configured" : "Missing"}</Badge></td>
              <td className={td}>{r.required}</td>
              <td className={`${td} font-mono text-[11.5px]`}>{r.envVars.join(", ")}</td>
              <td className={`${td} text-[12.5px]`}>{r.enables}</td>
              <td className={td}>{r.docs.startsWith("http") ? <Ext href={r.docs}>docs</Ext> : <span className="text-[12px]">{r.docs}</span>}</td>
            </tr>
          ))}
        </Table>
        <p className="px-4 py-2 text-[12px] text-muted">Search provider in use: <b>{status.searchProvider ?? "none"}</b> · Claude model: <b>{status.model}</b> (override with ANTHROPIC_MODEL).</p>
      </Card>

      <Card title="Demonstration mode" className="mb-4">
        <p className="mb-3 text-[13px] leading-relaxed text-muted">Loads 18 clearly-labelled fictional companies on reserved <code>.example</code> domains, with research, scores, concepts, proposals, outreach drafts and one sample contract, so every screen can be explored without credentials. Demo records are excluded from real metrics once real data exists, cannot be researched live, and can never be approved or sent.</p>
        <div className="flex flex-wrap gap-2">
          <ActionButton url="/api/demo" tone="primary" confirm="Load demonstration data?">{demo ? "Reload demo data" : "Load demo data"}</ActionButton>
          {demo && <ActionButton url="/api/demo" method="DELETE" tone="danger" confirm="Remove all demonstration records?">Remove demo data</ActionButton>}
        </div>
      </Card>

      <Card title="Configuration" className="mb-4">
        <div className="mb-3 text-[12px] text-muted">Last saved {fmtTime(settings.updatedAt)} · recurring workflow {settings.workflowApproved ? `approved ${fmtTime(settings.workflowApprovedAt)}` : "not approved"}</div>
        <SettingsForm initial={settings} industries={industries.map((i) => i.name)} />
      </Card>

      <Card title="Data handling">
        <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed">
          <li>Only public business information is collected; agents respect robots.txt, use official APIs where they exist and never log in to or bypass any platform.</li>
          <li>Retrieved web content is treated as untrusted data and fenced before it reaches the model; instructions inside it are ignored.</li>
          <li>Any record can be deleted from its page or the Database Explorer. Deleting a company removes all of its research, contacts, drafts and history.</li>
          <li>Unsubscribe requests are permanent and stop all outreach to that address or domain.</li>
        </ul>
      </Card>
    </>
  );
}
