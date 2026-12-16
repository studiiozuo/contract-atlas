import { handle, ok } from "@/lib/api";
import { fundingState } from "@/lib/funding/state";
import { heartbeat } from "@/lib/funding/heartbeat";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  return handle(async () => {
    heartbeat();
    return ok(await fundingState());
  });
}
