import Link from "next/link";
import { notFound } from "next/navigation";
import { plain, requireSession, uuidOr404 } from "@/lib/page";
import { sourceDetail } from "@/lib/views/studio";
import { Badge, Card, CardHeader, Empty, PageHeader, statusTone } from "@/components/ui";
import { num, secs } from "@/lib/format";
import { RunCycle } from "@/components/studio/run-cycle";
import { TranscriptUpload } from "@/components/studio/transcript-upload";
import { Candidates, ManualClip } from "@/components/studio/candidates";

export const metadata = { title: "Source" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const d = await sourceDetail(s.orgId, uuidOr404((await params).id));
  if (!d) notFound();
  const { asset: a, chain, transcription: tr } = d;
  const [, trTask] = chain;
  const needsTranscript = !!trTask && ["blocked", "dead_letter", "failed"].includes(trTask.status);
  const duration = a.duration_s ?? 0;
  return (
    <div>
      <Link href="/studio" className="text-xs text-accent-2">← Production Studio</Link>
      <PageHeader title={d.source?.title || a.original_filename} sub={<>{d.campaign?.name} · {a.original_filename} · rights: {d.source?.rights_basis.replace(/_/g, " ")}</>} action={<RunCycle />} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Probe" sub="Measured by ffprobe" />
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 p-4 text-sm">
            <dt className="text-muted">Duration</dt><dd className="num">{a.duration_s !== null ? secs(a.duration_s) : "—"}</dd>
            <dt className="text-muted">Resolution</dt><dd className="num">{a.width ? `${a.width}×${a.height}` : "—"}</dd>
            <dt className="text-muted">FPS</dt><dd className="num">{a.fps ? a.fps.toFixed(2) : "—"}</dd>
            <dt className="text-muted">Audio</dt><dd>{a.has_audio === null ? "—" : a.has_audio ? "yes" : "no"}</dd>
            <dt className="text-muted">Size</dt><dd className="num">{a.size_bytes ? `${(a.size_bytes / 1e6).toFixed(1)} MB` : "—"}</dd>
            <dt className="text-muted">SHA-256</dt><dd className="num truncate text-[11px]" title={a.sha256}>{a.sha256 ? a.sha256.slice(0, 16) + "…" : "—"}</dd>
            <dt className="text-muted">Status</dt><dd><Badge tone={statusTone(a.status)}>{a.status}</Badge></dd>
          </dl>
          {a.error && <p className="px-4 pb-3 text-xs text-err">{a.error}</p>}
        </Card>

        <Card>
          <CardHeader title="Pipeline" sub="probe → transcribe → analyze" />
          <ol className="space-y-2 p-4 text-sm">
            {(["Probe (Iris)", "Transcribe (Iris)", "Analyze moments (Vee)"] as const).map((label, i) => {
              const t = chain[i];
              return (
                <li key={label} className="rounded-lg border border-line/60 p-2">
                  <div className="flex items-center justify-between gap-2"><span>{label}</span><Badge tone={statusTone(t?.status ?? "queued")}>{t?.status.replace(/_/g, " ") ?? "not queued"}</Badge></div>
                  {t?.error && <p className="mt-1 text-xs text-warn">{t.error}</p>}
                  {t && t.retry_count > 0 && <p className="num mt-0.5 text-[10px] text-muted">retries {t.retry_count}/{t.max_retries}</p>}
                </li>
              );
            })}
          </ol>
        </Card>

        <Card>
          <CardHeader title="Transcript" sub={tr ? `${tr.engine}${tr.model ? ` · ${tr.model}` : ""} · ${num(tr.word_count)} words` : "Not transcribed yet"} />
          <div className="p-4">
            {tr && <Badge tone={statusTone(tr.status)}>{tr.status}</Badge>}
            {needsTranscript && <p className="mt-2 text-xs text-warn">Transcription is {trTask!.status.replace("_", " ")}: {trTask!.error}</p>}
            <TranscriptUpload assetId={a.id} prominent={needsTranscript || !tr} />
          </div>
        </Card>
      </div>

      {d.segments.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Transcript segments" sub={`${d.segments.length} segments · verbatim`} />
          <ol className="max-h-72 overflow-y-auto p-2 text-sm">
            {d.segments.map((g) => (
              <li key={g.id} className="flex gap-3 border-b border-line/40 px-2 py-1.5">
                <span className="num w-24 shrink-0 text-[11px] text-muted">{secs(g.start_s)}–{secs(g.end_s)}</span>
                <span>{g.speaker && <b className="mr-1 text-accent-2">{g.speaker}:</b>}{g.text}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <h2 className="mb-2 text-lg font-semibold">Viral moment candidates</h2>
          {d.candidates.length === 0 ? (
            <Empty title="No candidates yet">Candidates appear after the transcript is available and Vee analyzes it. Use “Run cycle” to advance the queue.</Empty>
          ) : (
            <Candidates candidates={plain(d.candidates)} />
          )}
        </div>
        <div className="space-y-4">
          <ManualClip assetId={a.id} duration={duration} disabled={!tr || tr.status !== "completed"} />
          {d.projects.length > 0 && (
            <Card>
              <CardHeader title="Clips from this source" />
              <ul className="p-2 text-sm">
                {d.projects.map((p) => (
                  <li key={p.id}><Link href={`/studio/${p.id}`} className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-panel-2"><span className="truncate">{p.title}</span><Badge tone={statusTone(p.stage)}>{p.stage.replace(/_/g, " ")}</Badge></Link></li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
