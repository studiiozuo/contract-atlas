import { handle, ok } from "@/lib/api";
import { clearDemo, hasDemo, loadDemo } from "@/lib/demo";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST() {
  return handle(async () => {
    if (await hasDemo()) return ok({ loaded: false, message: "Demo data is already loaded" });
    await loadDemo();
    return ok({ loaded: true });
  });
}
export async function DELETE() {
  return handle(async () => ok({ removed: await clearDemo() }));
}
