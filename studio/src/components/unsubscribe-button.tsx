"use client";
import { useState } from "react";
import { btn, Spinner } from "./client";

export function UnsubscribeButton({ token }: { token: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  if (state === "done") return <p className="font-medium text-emerald-700">You have been unsubscribed. You will not receive further emails.</p>;
  return (
    <>
      <button
        disabled={state === "busy"}
        className={`${btn.base} ${btn.primary} w-full py-2`}
        onClick={async () => {
          setState("busy");
          const r = await fetch(`/api/unsubscribe?t=${encodeURIComponent(token)}`, { method: "POST" });
          setState(r.ok ? "done" : "error");
        }}
      >
        {state === "busy" && <Spinner />}Unsubscribe me
      </button>
      {state === "error" && <p className="mt-2 text-[13px] text-red-600">The link is invalid or expired. Reply to the email with “unsubscribe” instead.</p>}
    </>
  );
}
