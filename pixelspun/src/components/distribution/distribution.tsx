"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Copy, Download, ExternalLink, Info, Send } from "lucide-react";
import { api, ApiError, errText } from "../api";
import { Badge, Button, Card, CardHeader, cn, Empty, Field, Input, Label, PageHeader, Select, statusTone } from "../ui";
import type { DistributionView } from "@/lib/views/distribution";
import { num, pct, usd } from "@/lib/format";

type Job = DistributionView["jobs"][number];
type Post = DistributionView["posts"][number];
type Sub = DistributionView["submissions"][number];
type Account = DistributionView["accounts"][number];

const FRIENDLY: Record<string, string> = {
  not_approved: "Refused: this exact render has no valid signed human approval. Re-approve it in the Approval Queue.",
  duplicate_url: "This URL is already registered.",
  platform_not_permitted: "This platform is not permitted by the campaign terms.",
  account_daily_limit: "That account reached its daily post limit. Post tomorrow or use another account you own.",
  emergency_stop: "Emergency stop is active. Publishing is disabled until an admin clears it.",
  url_platform_mismatch: "The URL host does not match the selected platform.",
  duplicate_submission: "This post was already submitted to this campaign.",
  campaign_expired: "The campaign has expired, so submission was refused.",
};
function message(e: unknown) {
  if (e instanceof ApiError && FRIENDLY[e.code]) return `${FRIENDLY[e.code]} (${e.status})`;
  return errText(e);
}

function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: message(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }
  const view = msg && <p role="status" className={cn("mt-2 whitespace-pre-line text-xs", msg.ok ? "text-accent" : "text-err")}>{msg.text}</p>;
  return { busy, run, view };
}
const form = (e: React.FormEvent<HTMLFormElement>) => Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
const optNum = (v: string | undefined) => (v === undefined || v === "" ? null : Number(v));

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button size="sm" variant="ghost" type="button" onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}>
      {done ? <Check size={13} /> : <Copy size={13} />} {done ? "Copied" : "Copy caption"}
    </Button>
  );
}

export function Distribution({ view, emergency, canWrite }: { view: DistributionView; emergency: boolean; canWrite: boolean }) {
  const [tab, setTab] = useState<"ready" | "posts" | "subs">("ready");
  const tabs = [
    { k: "ready" as const, l: "Ready to publish", n: view.jobs.length },
    { k: "posts" as const, l: "Published posts", n: view.posts.length },
    { k: "subs" as const, l: "Submissions", n: view.submissions.length },
  ];
  return (
    <div>
      <PageHeader n="07" title="Distribution" sub="Publish approved clips, record real metrics, and track campaign submissions." />
      <Card className="mb-4 flex gap-3 p-3 text-xs text-muted">
        <Info size={16} className="mt-0.5 shrink-0 text-accent-2" aria-hidden />
        <div className="space-y-1">
          <p><b className="text-fg">Publishing is manual.</b> No TikTok or Instagram publishing integration is connected, so Dax prepares a package and you post it from an account you already own.</p>
          <p>The system refuses to register any post that lacks a signed human approval for the exact render being published. Any edit or re-render invalidates that approval.</p>
          <p><b className="text-fg">Submission is manual too.</b> Whop / Content Rewards has no supported submission API, so you submit the post URL on the campaign page and record it here.</p>
          {emergency && <p className="font-semibold text-err">Emergency stop is active. Registering new posts is disabled.</p>}
        </div>
      </Card>
      <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg border border-line p-1" role="tablist">
        {tabs.map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)} className={cn("flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm", tab === t.k ? "bg-accent/15 text-accent" : "text-muted hover:text-fg")}>
            {t.l} <span className="num text-xs opacity-70">{t.n}</span>
          </button>
        ))}
      </div>
      {tab === "ready" && (view.jobs.length ? <div className="grid gap-4 xl:grid-cols-2">{view.jobs.map((j) => <JobCard key={j.id} job={j} accounts={view.accounts} disabled={!canWrite || emergency} />)}</div> : <Empty title="Nothing ready to publish">Clips appear here after QA passes and you approve them in the Approval Queue.</Empty>)}
      {tab === "posts" && (view.posts.length ? <div className="grid gap-4 xl:grid-cols-2">{view.posts.map((p) => <PostCard key={p.id} post={p} disabled={!canWrite} />)}</div> : <Empty title="No published posts yet">Register a post URL from the Ready to publish tab after you post it.</Empty>)}
      {tab === "subs" && (view.submissions.length ? <div className="grid gap-4 xl:grid-cols-2">{view.submissions.map((s) => <SubCard key={s.id} sub={s} disabled={!canWrite} />)}</div> : <Empty title="No submissions yet">Record a submission from a published post after you submit its URL on the campaign page.</Empty>)}
    </div>
  );
}

function JobCard({ job, accounts, disabled }: { job: Job; accounts: Account[]; disabled: boolean }) {
  const a = useAction();
  const full = [job.caption, job.hashtags.filter((h) => !job.caption.includes(h)).join(" ")].filter(Boolean).join("\n\n");
  const mine = accounts.filter((x) => x.platform === job.platform);
  return (
    <Card>
      <CardHeader title={job.title} sub={job.campaign} action={<Badge tone="blue">{job.platform}</Badge>} />
      <div className="space-y-3 p-4">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-muted">Caption + hashtags</span>
            <CopyButton text={full} />
          </div>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-panel-2 p-2 text-xs">{full || "(empty caption)"}</pre>
        </div>
        <details>
          <summary className="cursor-pointer text-xs font-semibold text-muted">Manual publishing instructions</summary>
          <pre className="mt-1 whitespace-pre-wrap rounded-lg border border-line bg-panel-2 p-2 text-xs text-muted">{job.instructions}</pre>
        </details>
        <a href={`/api/clips/${job.clip_project_id}/download`} download><Button type="button" size="sm"><Download size={14} /> Download approved MP4</Button></a>
        <form
          className="grid gap-2 border-t border-line/70 pt-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = form(e);
            const target = e.currentTarget;
            const ok = await a.run(() => api(`/api/clips/${job.clip_project_id}/publish`, { method: "POST", json: { platform: f.platform, url: f.url, social_account_id: f.social_account_id || null, ...(f.published_at ? { published_at: new Date(f.published_at).toISOString() } : {}) } }), "Post registered.");
            if (ok) target.reset();
          }}
        >
          <div className="text-xs font-semibold sm:col-span-2">Register published post</div>
          <Field label="Platform">
            <Select name="platform" defaultValue={job.platform}>
              {["tiktok", "instagram", "youtube", "other"].map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Field>
          <Field label="Your account (optional)">
            <Select name="social_account_id" defaultValue="">
              <option value="">Not specified</option>
              {mine.map((x) => <option key={x.id} value={x.id}>@{x.handle} (limit {x.daily_post_limit}/day)</option>)}
            </Select>
          </Field>
          <Field label="Public post URL" className="sm:col-span-2"><Input name="url" type="url" required placeholder="https://… (public post URL on the selected platform)" /></Field>
          <Field label="Published at (optional)"><Input name="published_at" type="datetime-local" /></Field>
          <div className="flex items-end"><Button variant="primary" className="w-full" disabled={disabled || a.busy}><Send size={14} /> Register post</Button></div>
          <div className="sm:col-span-2">{a.view}</div>
        </form>
      </div>
    </Card>
  );
}

function PostCard({ post, disabled }: { post: Post; disabled: boolean }) {
  const m = useAction();
  const sub = useAction();
  const l = post.latest;
  return (
    <Card>
      <CardHeader title={post.title || "Published post"} sub={post.campaign} action={<Badge tone="blue">{post.platform}</Badge>} />
      <div className="space-y-3 p-4 text-sm">
        <a href={post.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 break-all text-xs text-accent-2"><ExternalLink size={12} className="shrink-0" />{post.url}</a>
        <div className="num text-[11px] text-muted">Published {new Date(post.published_at).toLocaleString()}</div>
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {[["Views", num(l?.views)], ["Eligible", num(l?.eligible_views)], ["Completion", pct(l?.completion_rate)], ["Likes", num(l?.likes)], ["Comments", num(l?.comments)], ["Shares", num(l?.shares)]].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-line p-2"><div className="text-[10px] uppercase tracking-wider text-muted">{k}</div><div className="num">{v}</div></div>
          ))}
        </div>
        <div className="text-[11px] text-muted">{l ? `Last recorded ${new Date(l.captured_at).toLocaleString()} (${l.source})` : "No metrics recorded yet."}</div>
        <details>
          <summary className="cursor-pointer text-xs font-semibold">Record metrics</summary>
          <form
            className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = form(e);
              await m.run(() => api(`/api/posts/${post.id}/metrics`, { method: "POST", json: { views: Number(f.views), eligible_views: Number(f.eligible_views), avg_watch_seconds: optNum(f.avg_watch_seconds), completion_rate: f.completion_rate ? Number(f.completion_rate) / 100 : null, likes: Number(f.likes || 0), comments: Number(f.comments || 0), shares: Number(f.shares || 0) } }), "Metrics recorded.");
            }}
          >
            <p className="col-span-full text-[11px] text-warn">Copy these numbers from the platform or campaign dashboard. Never estimate or invent them.</p>
            <Field label="Views"><Input name="views" type="number" min={0} required /></Field>
            <Field label="Eligible views"><Input name="eligible_views" type="number" min={0} required /></Field>
            <Field label="Avg watch (s)"><Input name="avg_watch_seconds" type="number" min={0} step="0.1" /></Field>
            <Field label="Completion %"><Input name="completion_rate" type="number" min={0} max={100} step="0.1" /></Field>
            <Field label="Likes"><Input name="likes" type="number" min={0} /></Field>
            <Field label="Comments"><Input name="comments" type="number" min={0} /></Field>
            <Field label="Shares"><Input name="shares" type="number" min={0} /></Field>
            <div className="flex items-end"><Button className="w-full" disabled={disabled || m.busy}>Save</Button></div>
            <div className="col-span-full">{m.view}</div>
          </form>
        </details>
        {post.submission_id ? (
          <Badge tone="green">Submitted to campaign</Badge>
        ) : (
          <form
            className="flex flex-wrap items-end gap-2 border-t border-line/70 pt-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = form(e);
              await sub.run(() => api(`/api/posts/${post.id}/submission`, { method: "POST", json: { external_reference: f.external_reference || null } }), "Submission recorded.");
            }}
          >
            <Field label="Campaign submission reference (optional)" className="min-w-0 flex-1"><Input name="external_reference" maxLength={300} placeholder="ID shown after submitting on the campaign page" /></Field>
            <Button variant="primary" disabled={disabled || sub.busy}>Record submission</Button>
            <div className="w-full">{sub.view}</div>
          </form>
        )}
      </div>
    </Card>
  );
}

function SubCard({ sub, disabled }: { sub: Sub; disabled: boolean }) {
  const ap = useAction();
  const rj = useAction();
  const open = sub.status === "submitted" || sub.status === "approved";
  return (
    <Card>
      <CardHeader title={sub.title || sub.url} sub={sub.campaign} action={<Badge tone={statusTone(sub.status)}>{sub.status}</Badge>} />
      <div className="space-y-3 p-4 text-sm">
        <a href={sub.url} target="_blank" rel="noopener noreferrer nofollow" className="block break-all text-xs text-accent-2">{sub.url}</a>
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div><div className="text-muted">Views</div><div className="num">{num(sub.total_views)}</div></div>
          <div><div className="text-muted">Eligible</div><div className="num">{num(sub.eligible_views)}</div></div>
          <div><div className="text-muted">Estimated <Label kind="prediction" /></div><div className="num">{usd(sub.estimated_reward_usd)}</div></div>
          <div><div className="text-muted">Approved (not cash)</div><div className="num">{usd(sub.approved_reward_usd)}</div></div>
        </div>
        {sub.rejection_reason && <p className="text-xs text-err">Rejected: {sub.rejection_reason}</p>}
        {sub.external_reference && <p className="num text-[11px] text-muted">Ref {sub.external_reference}</p>}
        {sub.campaign_url && <a href={sub.campaign_url} target="_blank" rel="noopener noreferrer nofollow" className="text-xs text-accent-2">Open campaign page →</a>}
        {open && (
          <div className="grid gap-3 border-t border-line/70 pt-3 sm:grid-cols-2">
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = form(e);
                await ap.run(() => api(`/api/submissions/${sub.id}`, { method: "PATCH", json: { status: "approved", approved_reward_usd: Number(f.approved_reward_usd) } }), "Marked approved. Record the payout in the Revenue Center once the cash arrives.");
              }}
            >
              <Field label="Approved reward (USD)" hint="Copy the amount the campaign shows."><Input name="approved_reward_usd" type="number" min={0} step="0.01" required defaultValue={sub.approved_reward_usd ?? ""} /></Field>
              <Button size="sm" variant="primary" className="w-full" disabled={disabled || ap.busy}>Mark approved</Button>
              {ap.view}
            </form>
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = form(e);
                await rj.run(() => api(`/api/submissions/${sub.id}`, { method: "PATCH", json: { status: "rejected", rejection_reason: f.rejection_reason } }), "Marked rejected.");
              }}
            >
              <Field label="Rejection reason"><Input name="rejection_reason" required maxLength={1000} /></Field>
              <Button size="sm" variant="danger" className="w-full" disabled={disabled || rj.busy}>Mark rejected</Button>
              {rj.view}
            </form>
          </div>
        )}
      </div>
    </Card>
  );
}
