import { notFound } from "next/navigation";
import { plain, requireSession, uuidOr404 } from "@/lib/page";
import { clipDetail } from "@/lib/views/studio";
import { ClipEditor } from "@/components/studio/clip-editor";

export const metadata = { title: "Clip editor" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const d = await clipDetail(s.orgId, uuidOr404((await params).id));
  if (!d || !d.asset) notFound();
  const canEdit = s.role !== "viewer";
  return <ClipEditor key={d.project.updated_at} d={plain(d) as never} canEdit={canEdit} />;
}
