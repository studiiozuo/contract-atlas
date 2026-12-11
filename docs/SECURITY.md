# Security & data handling

## Access
- `APP_PASSWORD` gates the whole app (`src/proxy.ts`). The session cookie is a SHA-256 digest of the password and `AUTH_SECRET`, httpOnly, SameSite=Lax, Secure in production. Changing either value signs everyone out.
- `/api/cron/tick` is excluded from the password gate and instead requires `Authorization: Bearer $CRON_SECRET`; it returns 503 if `CRON_SECRET` isn't set.
- `/api/widget` is also excluded from the password gate and requires `Authorization: Bearer $WIDGET_TOKEN` (503 if unset). It is read-only and returns only titles, buyers, scores and deadlines of open records. Rotate the token if your phone is lost.
- For multi-user access, put the app behind Vercel Deployment Protection or replace the gate with Supabase Auth.

## Secrets
- All keys come from environment variables, read only in server code (`server-only` imports). None are stored in the database or sent to the browser. The Integrations page shows whether a key is set, never its value.
- The Supabase service-role key bypasses RLS — keep it server-side only. Tables have RLS enabled with no anon policies.

## AI processing
- Notices matching restricted-content patterns (classified, ITAR/EAR, CUI, weapons development, controlled technical data) are flagged `restricted` and every AI handler refuses them (`assertAiAllowed`).
- Uploaded documents are sent to the Anthropic API for extraction. Don't upload anything you aren't permitted to share with a third-party processor.
- Monthly AI spend is capped globally and per agent.

## Human approval
- Outbound communication (supplier RFQs, clarification questions) and proposals are drafts in the approvals queue. The app has no send or submit integration; you send them yourself after approving.

## Source terms
- SAM.gov and USAspending are public APIs used within their published rate limits. Web research uses the Claude web search tool; the app does not log into or scrape authenticated portals.
