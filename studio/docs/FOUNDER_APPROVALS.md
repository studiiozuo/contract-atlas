# Founder approvals

Every action below waits in **Approvals** until the founder approves or rejects it. Assistants can request approvals but cannot decide them. Every decision is written to the audit log with who decided and when. Editing an outreach draft cancels its earlier approval and queues a new one.

| Kind | Raised by | What approval does | What rejection does |
|---|---|---|---|
| External outreach | Outreach drafts | Marks the email sendable. Sending is a separate click (Gmail or copy/paste), with compliance re-checked at that moment. | Draft stays unsent |
| Paid generation | Demo jobs; project render batches | Jobs become runnable in the manual workflow; project moves to Animation | Jobs cancelled |
| Production budget | Each new project after verified payment | Sets the project's spend ceiling (a % of the package price; editable in the catalog) | Production cannot start |
| Storyboard | Storyboard Director | Allows rendering (Premium also needs the client's approval in the portal) | Back to storyboard |
| Spending above project budget | Render or retry that would exceed the budget | Raises the budget by the requested amount | Spend blocked |
| Nonstandard discount | Proposal with a discount | Creates a single-use WooCommerce coupon linked from the proposal | Proposal at list price |
| Refund | Order refund request | Issues the refund through WooCommerce/Stripe and records it in the ledger | Nothing refunded |
| Publish client work | Portfolio request (only possible if the client granted permission) | Marks it publishable | Stays private |
| New subscription or credit purchase | Settings → Request a new subscription | Records the decision only. The studio never buys anything: you purchase it with the vendor, then add the cost under Finance. | — |

## Budgets

- **Operating budget** (default $100/month, set in Settings) covers Claude, Places and demo generation. Calls that would exceed it are refused before they run.
- **Project production budget** is approved per video and covers renders, voice and other production costs. Failed render attempts count too.
