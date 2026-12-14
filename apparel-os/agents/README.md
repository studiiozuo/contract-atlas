# Agent workforce

Generated from `src/lib/agents/registry.ts` by `scripts/gen-agent-docs.ts`. All agents run server-side through one persistent task queue (`agent_tasks`) driven by the scheduler (`/api/cron/tick`, `npm run worker`) and by events; none depends on a Claude Code session.

| # | Agent | Shift | Schedule (UTC) | Daily AI budget | Uses AI |
|---|---|---|---|---|---|
| 01 | [Chief Operating Officer](./01-coo.md) | Morning operations | `15 13 * * *` | $1 | optional |
| 02 | [Trend Radar](./02-trend-radar.md) | Morning operations | `0 13 * * *` | $1 | optional |
| 03 | [Collection Strategist](./03-collection-strategist.md) | Morning operations | `events / on demand` | $0.5 | optional |
| 04 | [AI Graphic Design Studio](./04-design-studio.md) | Morning operations | `events / on demand` | $4 | optional |
| 05 | [Quality Control](./05-quality-control.md) | Morning operations | `events / on demand` | $1 | optional |
| 06 | [Product Mockup Studio](./06-mockup-studio.md) | Morning operations | `events / on demand` | $0 | none |
| 07 | [Product Merchandising](./07-merchandising.md) | Afternoon operations | `events / on demand` | $1 | optional |
| 08 | [Multichannel Publishing](./08-publishing.md) | Afternoon operations | `events / on demand` | $0 | none |
| 09 | [Tapstitch Fulfillment](./09-fulfillment.md) | All-day operations | `0 * * * *` | $0 | none |
| 10 | [Organic Marketing](./10-marketing.md) | Afternoon operations | `0 16 * * *` | $2 | optional |
| 11 | [Sales Intelligence](./11-sales-intel.md) | Evening operations | `30 2 * * *` | $1 | optional |
| 12 | [Customer Experience](./12-customer-experience.md) | All-day operations | `0 */3 * * *` | $1 | optional |
