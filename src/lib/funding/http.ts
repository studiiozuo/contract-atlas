import "server-only";
import { fail, handle } from "../api";
import { RuleError } from "./service";

/** Like handle(), but business-rule violations return 409 with their message. */
export function guarded(fn: () => Promise<Response>) {
  return handle(() =>
    fn().catch((e: unknown) => {
      if (e instanceof RuleError) return fail(e.message, 409);
      throw e;
    }),
  );
}
