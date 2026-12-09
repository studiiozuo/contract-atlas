import { z } from "zod";
import { demoWebsiteCheck, DEMO_DOMAIN } from "@/lib/demo";
import { errorResponse, json, requireCaller } from "@/lib/server/http";
import { cached, remember } from "@/lib/server/usage";
import { checkWebsite } from "@/lib/website-check";

const Body = z.object({ url: z.string().url().max(500) });

export async function POST(req: Request) {
  try {
    const { url } = Body.parse(await req.json());
    if (new URL(url).hostname.endsWith(`.${DEMO_DOMAIN}`)) return json(demoWebsiteCheck(url));
    await requireCaller(req);
    const hit = cached(`site|${url}`);
    if (hit) return json(hit);
    const result = await checkWebsite(url);
    remember(`site|${url}`, result);
    return json(result);
  } catch (e) {
    return errorResponse(e);
  }
}
