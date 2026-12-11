import Link from "next/link";
import { ActionButton } from "@/components/pw/act";
import { SecretForm } from "@/components/pw/c-forms";
import { PageTitle, Panel, Tag, ago, type PwTone } from "@/components/pw/ui";
import { integrationStatuses } from "@/lib/pw/integrations";
import { currentStore } from "@/lib/pw/ops";
import { TOOL_REGISTRY } from "@/lib/pw/roster";
import type { IntegrationRecord } from "@/lib/pw/types";

export const dynamic = "force-dynamic";

const MODE: Record<string, { label: string; tone: PwTone }> = {
  official_api: { label: "Connected", tone: "emerald" },
  adapter: { label: "Adapter configured", tone: "cyan" },
  manual: { label: "Manual workflow", tone: "amber" },
  not_configured: { label: "Not configured", tone: "muted" },
};

export default async function IntegrationsPage() {
  const store = await currentStore();
  const records = await store.list<IntegrationRecord>("integrations");
  const list = integrationStatuses();
  return (
    <div className="space-y-4">
      <PageTitle kicker="Integrations" title="Connections & adapters" sub="Each integration states exactly how it works and what happens when it is absent. Nothing is reported as working unless it is configured and tested. Credentials are read server-side only and never returned to the browser." />
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((i) => {
          const rec = records.find((r) => r.id === i.id);
          return (
            <Panel key={i.id} title={i.name} action={<div className="flex gap-1.5"><Tag tone={MODE[i.mode].tone}>{MODE[i.mode].label}</Tag>{rec?.secretEnc && <Tag tone="violet">Encrypted secret stored</Tag>}</div>}>
              <div className="text-[12.5px]">
                <div className="text-pw-muted">{i.purpose}</div>
                <div className="mt-2"><span className="text-[11px] uppercase tracking-wider text-pw-muted">How it works</span><div>{i.limitation}</div></div>
                <div className="mt-2"><span className="text-[11px] uppercase tracking-wider text-pw-muted">Fallback</span><div>{i.fallback}</div></div>
                {i.envVars.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{i.envVars.map((v) => <code key={v} className="rounded bg-pw-panel2 px-1.5 py-0.5 text-[11px] text-pw-cyan">{v}</code>)}</div>}
                {i.testable && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <ActionButton action="test_integration" input={{ id: i.id }}>Test connection</ActionButton>
                    {rec?.lastTest && <span className={rec.lastTest.ok ? "text-pw-emerald" : "text-pw-red"}>{rec.lastTest.ok ? "✓" : "✗"} {rec.lastTest.detail} · {ago(rec.lastTest.at)}</span>}
                  </div>
                )}
              </div>
            </Panel>
          );
        })}
      </div>

      <Panel title="Store a credential (encrypted)">
        <p className="mb-2 text-[12px] text-pw-muted">Secrets are encrypted with AES-256-GCM using PW_ENCRYPTION_KEY and are write-only from this console. Environment variables (Vercel / Railway) remain the recommended source and take precedence. Never commit credentials.</p>
        <SecretForm integrations={["xai", "stripe", "higgsfield", "n8n", "upwork"]} />
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="MCP tool gateway">
          <p className="text-[12.5px] text-pw-muted">External tools are reached through MCP servers listed in <code className="text-pw-cyan">PW_MCP_SERVERS</code>. Each call is checked against the agent&apos;s approved tool registry and the operating-mode policy; external tools require approval unless an authorized scope permits automation. See <code className="text-pw-cyan">src/lib/pw/mcp.ts</code>.</p>
          <ul className="mt-2 space-y-1 text-[12px]">
            {Object.entries(TOOL_REGISTRY).map(([id, t]) => <li key={id} className="flex flex-wrap items-center gap-1.5"><code className="text-pw-violet-hi">{id}</code>{t.external && <Tag tone="amber">external</Tag>}<span className="text-pw-muted">{t.label}</span></li>)}
          </ul>
        </Panel>
        <Panel title="n8n workflows">
          <p className="text-[12.5px] text-pw-muted">Set <code className="text-pw-cyan">N8N_NOTIFY_WEBHOOK_URL</code> to receive live approval, payment, QA-failure, error and budget notifications in an n8n workflow (e.g. to email or Slack). The Automation Engineer agent exports n8n workflow JSON as client deliverables; it never runs workflows on client systems without a customer-deployment approval.</p>
        </Panel>
        <Panel title="Higgsfield creative">
          <p className="text-[12.5px] text-pw-muted">The Graphic Designer and Video Producer hold the <code className="text-pw-violet-hi">higgsfield.generate</code> tool. Paid generation is treated as a purchase: it requires approval and counts against the daily API cap. Until an endpoint is wired, creative agents deliver briefs and generation prompts for manual production.</p>
          <div className="mt-3 text-[12px]"><Link href="/feed" className="text-pw-cyan">Contract Atlas (federal procurement intelligence) →</Link></div>
        </Panel>
      </div>
    </div>
  );
}
