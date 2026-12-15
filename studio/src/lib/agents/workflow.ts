// The daily autonomous workflow (brief §10). Each step is one queued agent task; the next step is
// enqueued when the previous one finishes. Targets come from Settings → daily targets.
export const WORKFLOW_STEPS: { agentId: string; task: string; label: string; input?: Record<string, unknown> }[] = [
  { agentId: "discovery", task: "discover", label: "1. Discover businesses (target from settings) and 2. remove duplicates", input: { useTargets: true } },
  { agentId: "website", task: "audit", label: "3. Analyze company websites" },
  { agentId: "social", task: "audit", label: "3b. Record social profiles" },
  { agentId: "funding", task: "research", label: "4a. Identify funding signals" },
  { agentId: "intent", task: "scan", label: "4b. Identify buying signals" },
  { agentId: "decision_makers", task: "research", label: "5. Research decision-makers" },
  { agentId: "scoring", task: "score_all", label: "6–7. Score and select top prospects" },
  { agentId: "creative", task: "generate", label: "8. Generate animation opportunities", input: { useTargets: true } },
  { agentId: "portfolio", task: "match", label: "9. Match portfolio projects" },
  { agentId: "proposal", task: "generate", label: "10. Generate proposals", input: { useTargets: true } },
  { agentId: "outreach", task: "draft", label: "11–12. Draft outreach → approval center", input: { useTargets: true } },
  { agentId: "crm", task: "maintain", label: "13. Update the CRM" },
  { agentId: "cio", task: "executive_report", label: "14. Executive performance report" },
];
