import { plain, requireSession } from "@/lib/page";
import { settingsView } from "@/lib/views/settings";
import { SettingsForm } from "@/components/settings/settings-form";

export const metadata = { title: "Settings" };

export default async function Page() {
  const s = await requireSession();
  return <SettingsForm data={plain(await settingsView(s.orgId))} role={s.role} />;
}
