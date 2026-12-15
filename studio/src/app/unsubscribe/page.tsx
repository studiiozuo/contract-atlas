import { UnsubscribeButton } from "@/components/unsubscribe-button";
import { getSettings } from "@/lib/services";

export const metadata = { title: "Unsubscribe" };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const settings = await getSettings();
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 text-[14px] shadow-sm">
        <h1 className="mb-2 text-[18px] font-semibold">Unsubscribe</h1>
        {t ? (
          <>
            <p className="mb-4 text-muted">Confirm that you no longer want to receive emails from {settings.studioName || "this studio"}. Your address will be added to a permanent do-not-contact list.</p>
            <UnsubscribeButton token={t} />
          </>
        ) : (
          <p className="text-muted">This unsubscribe link is incomplete. Reply to the email with “unsubscribe” and you will be removed.</p>
        )}
      </div>
    </div>
  );
}
