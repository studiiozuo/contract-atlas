# API setup guide

Everything here is optional. Without any keys, LOCALRADAR runs in Demo mode.

Put every key in **`localradar/.env.local`**. That file is git-ignored, so it is never committed. Start from the template:

```bash
cp .env.example .env.local
```

After editing `.env.local`, restart `npm run dev`. To check what the app detected, open Settings → **Integrations**.

---

## 1. Google Maps Platform (business data + map)

You will create **two keys**:

- a secret **server** key for the Places data
- a public **browser** key for drawing the map

### 1.1 Create a project and enable billing

1. Go to <https://console.cloud.google.com/> and create a project (for example `localradar`).
2. Go to **Billing** and link a billing account. Google requires billing even when your usage stays inside the free monthly allowance.

### 1.2 Enable the APIs

Go to **APIs & Services → Library** and enable:

| API | Used for |
|---|---|
| **Places API (New)** | Nearby Search, Text Search, Place Details, Photos, Autocomplete |
| **Geocoding API** | Turning a city, ZIP or address into coordinates |
| **Maps JavaScript API** | The interactive map (browser key only) |

> Enable **Places API (New)**, not the legacy "Places API". LOCALRADAR only calls `places.googleapis.com/v1`.

### 1.3 Server key → `GOOGLE_PLACES_API_KEY`

1. Go to **APIs & Services → Credentials → Create credentials → API key**, and rename it to `localradar-server`.
2. **API restrictions → Restrict key**: select **Places API (New)** and **Geocoding API** only.
3. **Application restrictions:**
   - Local use: choose **None**. The key never leaves your Mac's server process.
   - Production: if your host has fixed outbound IPs, restrict to those IPs.
4. Paste the key into `.env.local`:
   ```
   GOOGLE_PLACES_API_KEY=AIza...
   ```

### 1.4 Browser key → `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`

This key is sent to every visitor's browser, so lock it down:

1. Create another API key and name it `localradar-browser`.
2. **API restrictions:** select **Maps JavaScript API** only.
3. **Application restrictions → Websites:** add these referrers:
   ```
   http://localhost:3000/*
   https://<your-app>.vercel.app/*
   ```
4. Paste it into `.env.local`:
   ```
   NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=AIza...
   ```
5. Optional: create a **Map ID** under **Map Management** (vector type) and set it as `NEXT_PUBLIC_GOOGLE_MAP_ID`. If you don't, Google's `DEMO_MAP_ID` is used.

If the map fails to load because of a wrong restriction, LOCALRADAR shows a notice and falls back to its schematic map.

### 1.5 Switch to live

Open Settings → General → **Data mode → Live**. Switching modes clears the current results, so demo and live data never mix.

---

## 2. Claude (COMMANDER + ANALYST)

LOCALRADAR uses Claude for two things:

- turning free-form instructions into a validated search plan
- writing short research notes from structured facts

Without Claude, a deterministic rule parser handles instructions.

**On your Mac (easiest):** sign in through your browser. You don't need to copy a key.

```bash
brew install anthropics/tap/ant     # if `ant` isn't installed yet
ant auth login
```

> If you also use Claude Code on this Mac and it warns that its own `/login` is expiring or has ended, run `/login` there first. Otherwise Claude Code can switch to this Console sign-in without asking, and its usage would then be billed to that Console organization.

**On Vercel, or if you prefer a key:** create one at <https://platform.claude.com/settings/keys>, then add it to `.env.local`:

```
ANTHROPIC_API_KEY=sk-ant-...
```

Then turn on Settings → General → **Claude command parsing**. Claude is only used in Live mode.

The model defaults to `claude-opus-5-5`. You can override it with `ANTHROPIC_MODEL`.

**What Claude sees:** only the instruction you typed, or structured booleans and numbers about a business. It never sees raw website text. Content from businesses is treated as untrusted.

---

## 3. Supabase (sign-in + sync), optional

1. Create a project at <https://supabase.com/dashboard>.
2. Go to **SQL Editor**, paste the contents of `supabase/migrations/0001_localradar.sql`, and run it. Then do the same with `0002_business_contacts.sql` (the owner / email you enter per business). This creates:
   - 11 tables, each with row-level security
   - a trigger that creates a profile for each new user

   Or use the CLI: `npx supabase link --project-ref <ref> && npx supabase db push`.
3. Go to **Project Settings → API** and copy these into `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   SUPABASE_SERVICE_ROLE_KEY=eyJ...   # secret: server only
   ```
4. Go to **Authentication → URL Configuration** and add `http://localhost:3000` and your Vercel URL as redirect URLs.
5. In the app, open Settings → **Account** and sign in with the emailed link or code.

**What changes once Supabase is configured:**

- **Paid API routes require a signed-in user.**
- **Usage ledger:** the shared usage ledger moves to the `api_usage` table. It is written only by the server using the service role.
- **What syncs:** your saved place IDs, notes, the owner/email contacts you entered, campaigns and search preferences sync across devices.
- **What is never stored:** Google business content (names, addresses, phone numbers, ratings, photos).

---

## 4. Protect yourself: quotas and budget alerts

LOCALRADAR's budget guard (Settings → Budget) is an **estimate**. It cannot stop Google from billing you. Set real limits in Google Cloud as well:

1. **Budget alert:** go to **Billing → Budgets & alerts → Create budget**.
   - Scope it to your `localradar` project and set the amount to, say, **$25/month**.
   - Turn on email alerts at 50%, 90% and 100%.
   - Note that alerts notify you; they don't stop usage.
2. **Hard quotas:** go to **APIs & Services → Places API (New) → Quotas & system limits**.
   - Lower the per-minute and per-day request quotas. For example, 60 requests/minute and 500/day for Text Search and Nearby Search.
   - Do the same for the Geocoding API. Requests beyond a quota fail with `429`. LOCALRADAR shows this as **Rate limited** and backs off.
3. **Key restrictions:** keep both keys restricted as described in §1.3 and §1.4.
4. **Rotate keys if they leak:** go to **Credentials**, open the key, choose **Regenerate key**, then update `.env.local` and Vercel.

Google offers a free monthly usage allowance for each SKU. LOCALRADAR's estimates ignore it on purpose, so they err high. The per-request prices are listed in `src/lib/pricing.ts`; check them against <https://mapsplatform.google.com/pricing/>.

---

## 5. MCP servers for development (`.mcp.json`)

These are only for tools like Claude Code. The web app doesn't use them.

```bash
export GOOGLE_PLACES_API_KEY=AIza...          # localradar-places
export SUPABASE_PROJECT_REF=<ref>              # supabase (read-only; OAuth on first use)
export GITHUB_PERSONAL_ACCESS_TOKEN=ghp_...    # github (fine-grained token, repo read)
claude                                         # from the localradar/ folder; approve the project servers when asked
```

To check the Places server by hand:

```bash
npx @modelcontextprotocol/inspector npx tsx mcp/google-places/server.ts
```

---

## 6. Troubleshooting

| Symptom | Fix |
|---|---|
| "Live mode needs GOOGLE_PLACES_API_KEY" | Add the key to `.env.local` and restart `npm run dev` |
| Scan fails with `API key not valid` / `auth` | Places API (New) isn't enabled, or the key's API restrictions exclude it |
| Map shows "Google Maps failed to load" | The browser key is missing Maps JavaScript API, or `http://localhost:3000/*` isn't in its referrers |
| Agents show **Rate limited** | You hit a Google quota. LOCALRADAR retries with backoff. Raise the quota or wait |
| "Approval needed: over budget" | Approve the scan once, or raise your limits in Settings → Budget |
| `401 Sign in required` on Vercel | Supabase is configured, so sign in under Settings → Account |
