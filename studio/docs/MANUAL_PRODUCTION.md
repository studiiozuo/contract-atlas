# Manual production runbook (Higgsfield / OpenArt)

Generation runs in the vendor's own app, or from the founder's Claude Code with the Higgsfield MCP server (see `mcp/`). The Command Center plans, budgets and records the work. It does not press "generate" itself.

**Before starting**

- Payment is verified, the production budget is approved, and the storyboard is approved (plus client approval on Premium).
- Production rates are set in **Settings → Production rates**, using your own plan's prices. Without them the studio refuses to estimate.
- The vendor account has enough credits. Buying credits is a spend request (**Settings**), which needs your approval.

**Steps**

1. **Project → Renders → Estimate & request render approval.** This creates one job per scene with prompt, duration, aspect ratio and estimate, and raises a *Paid generation* approval.
2. Approve it in **Approvals**.
3. For each job, copy the prompt and character references into Higgsfield or OpenArt and generate. Use only customer-provided or licensed assets.
4. Back in the dashboard, open the job and **Register result**: success or failure, the **actual credits/USD spent** (failed attempts too), and the https download URL of the clip. The cost goes into the ledger against the project.
5. **Retry** a failed scene if needed. The retry is checked against the remaining budget; if it doesn't fit, request a budget overrun.
6. When every scene succeeded, run **Assemble**, then **QA**, then **Deliver**.

**Demo concept art** (before a sale) follows the same steps from the prospect's demo. Results are watermarked automatically and charged to the operating budget.
