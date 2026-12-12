import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import type { Approval } from "@/lib/types";
import { BEAUMONT } from "@/lib/missions/beaumont";
import { getMission } from "@/lib/missions/state";
import { MissionClient } from "@/components/mission-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "FCC Beaumont bread · Contract Atlas" };

export default async function Mission({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== BEAUMONT.id) notFound();
  const [state, approvals] = await Promise.all([getMission(id), db.list<Approval>("approvals")]);
  const mine = approvals.filter((a) => a.opportunityId === id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((a) => ({ id: a.id, title: a.title, status: a.status, to: a.to }));
  return <MissionClient initial={state} approvals={mine} />;
}
