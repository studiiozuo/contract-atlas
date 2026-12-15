import { prisma, COMPANY_STATUSES } from "@sp/db";

export const dynamic = "force-dynamic";

// Phase 1 placeholder: proves the dashboard can read the seeded database.
// The real Overview (KPIs, funnel, leads over time) arrives in Phase 4.
export default async function Home() {
  const [settings, byStatus, drafts] = await Promise.all([
    prisma.settings.findUnique({ where: { id: "default" } }),
    prisma.company.groupBy({ by: ["status"], _count: true }),
    prisma.message.count({ where: { status: "draft" } }),
  ]);
  const counts = Object.fromEntries(byStatus.map((r) => [r.status, r._count]));

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">{settings?.studioName ?? "Studio"} · Prospector</h1>
      <p className="mt-1 text-sm text-neutral-500">Scaffold check: database connected. {drafts} drafts waiting for approval.</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {COMPANY_STATUSES.map((s) => (
          <li key={s} className="rounded-lg border border-neutral-200 bg-white p-4">
            <div className="text-xs uppercase tracking-wide text-neutral-500">{s}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{counts[s] ?? 0}</div>
          </li>
        ))}
      </ul>
    </main>
  );
}
