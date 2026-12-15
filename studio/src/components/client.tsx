"use client";
// Client-side helpers: API calls, action buttons and a generic record form. All mutations go through
// the server API (validated there); the UI only refreshes server components afterwards.
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { clsx } from "clsx";

export async function api<T = unknown>(url: string, method: string, data?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: data !== undefined ? { "content-type": "application/json" } : undefined, body: data !== undefined ? JSON.stringify(data) : undefined });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((json as { error?: string }).error ?? `Request failed (${r.status})`);
  return json as T;
}

/** Resolves "/proposals/{proposal.id}" against a JSON response. Serializable, so server pages can pass it. */
function resolvePath(template: string | undefined, res: unknown): string | undefined {
  if (!template) return undefined;
  let missing = false;
  const out = template.replace(/\{([\w.]+)\}/g, (_, path: string) => {
    const v = path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), res);
    if (v === undefined || v === null) missing = true;
    return encodeURIComponent(String(v ?? ""));
  });
  return missing ? undefined : out;
}

export const btn = {
  base: "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap",
  primary: "bg-slate-900 text-white hover:bg-slate-700",
  blue: "bg-blue-600 text-white hover:bg-blue-700",
  secondary: "border border-line bg-white text-slate-700 hover:bg-slate-50",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
  green: "bg-emerald-600 text-white hover:bg-emerald-700",
};
export type BtnTone = Exclude<keyof typeof btn, "base">;

export function ActionButton({ url, method = "POST", data, children, tone = "secondary", confirm, onDone, className, title, disabled, navigate }: {
  url: string; method?: string; data?: unknown; children: ReactNode; tone?: BtnTone; confirm?: string; onDone?: (res: unknown) => void; className?: string; title?: string; disabled?: boolean; navigate?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [, start] = useTransition();
  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        title={title}
        disabled={busy || disabled}
        className={clsx(btn.base, btn[tone], className)}
        onClick={async () => {
          if (confirm && !window.confirm(confirm)) return;
          setBusy(true);
          setMsg(null);
          try {
            const res = await api(url, method, data);
            const r = res as { message?: string; run?: { status?: string; summary?: string; error?: string } };
            const text = r?.message ?? (r?.run ? (r.run.error ?? r.run.summary ?? `Run ${r.run.status}`) : undefined);
            if (text) setMsg({ ok: !(r.run && (r.run.status === "failed" || r.run.error)), text });
            onDone?.(res);
            const to = resolvePath(navigate, res);
            start(() => (to ? router.push(to) : router.refresh()));
          } catch (e) {
            setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? <Spinner /> : null}
        {children}
      </button>
      {msg && <span className={clsx("mt-1 max-w-xs text-[11.5px] leading-snug", msg.ok ? "text-emerald-700" : "text-red-600")}>{msg.text}</span>}
    </span>
  );
}

export function Spinner() {
  return <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />;
}

export const inputCls = "w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-ink outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100";
export const labelCls = "mb-1 block text-[12px] font-medium text-slate-600";

export type Field =
  | { name: string; label: string; type?: "text" | "url" | "email" | "number" | "date" | "datetime-local" | "textarea" | "tags"; required?: boolean; placeholder?: string; help?: string; default?: string | number; wide?: boolean }
  | { name: string; label: string; type: "select"; options: { value: string; label: string }[]; required?: boolean; help?: string; default?: string; wide?: boolean }
  | { name: string; label: string; type: "checkbox"; help?: string; default?: boolean; wide?: boolean }
  | { name: string; type: "hidden"; value: string; label?: string; wide?: boolean };

/** Generic validated form posting JSON to an API endpoint. Server-side zod schemas are authoritative. */
export function RecordForm({ url, method = "POST", fields, submit = "Save", onDone, resetOnDone = true, extra, navigate }: {
  url: string; method?: string; fields: Field[]; submit?: string; onDone?: (res: unknown) => void; resetOnDone?: boolean; extra?: Record<string, unknown>; navigate?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOk] = useState<string | null>(null);
  return (
    <form
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        const out: Record<string, unknown> = { ...extra };
        for (const f of fields) {
          if (f.type === "hidden") { out[f.name] = f.value; continue; }
          if (f.type === "checkbox") { out[f.name] = fd.get(f.name) === "on"; continue; }
          const v = String(fd.get(f.name) ?? "").trim();
          if (v === "" && !("required" in f && f.required)) continue;
          if (f.type === "number") out[f.name] = Number(v);
          else if (f.type === "tags") out[f.name] = v.split(",").map((s) => s.trim()).filter(Boolean);
          else if (f.type === "datetime-local") out[f.name] = v ? new Date(v).toISOString() : v;
          else out[f.name] = v;
        }
        setBusy(true);
        setErr(null);
        setOk(null);
        try {
          const res = await api(url, method, out);
          if (resetOnDone) form.reset();
          setOk("Saved");
          onDone?.(res);
          const to = resolvePath(navigate, res);
          if (to) router.push(to);
          else router.refresh();
        } catch (e2) {
          setErr(e2 instanceof Error ? e2.message : String(e2));
        } finally {
          setBusy(false);
        }
      }}
    >
      {fields.map((f) => {
        if (f.type === "hidden") return null;
        const wide = f.wide || f.type === "textarea";
        return (
          <label key={f.name} className={clsx("block", wide && "sm:col-span-2", f.type === "checkbox" && "flex items-center gap-2")}>
            {f.type === "checkbox" ? (
              <>
                <input type="checkbox" name={f.name} defaultChecked={f.default} className="h-4 w-4" />
                <span className="text-[13px]">{f.label}</span>
              </>
            ) : (
              <>
                <span className={labelCls}>
                  {f.label}
                  {"required" in f && f.required ? <span className="text-red-500"> *</span> : null}
                </span>
                {f.type === "select" ? (
                  <select name={f.name} required={f.required} defaultValue={f.default ?? ""} className={inputCls}>
                    {!f.required && <option value="">—</option>}
                    {f.options.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea name={f.name} required={f.required} placeholder={f.placeholder} defaultValue={f.default as string | undefined} rows={4} className={inputCls} />
                ) : (
                  <input name={f.name} type={f.type === "tags" ? "text" : f.type ?? "text"} step={f.type === "number" ? "any" : undefined} required={f.required} placeholder={f.placeholder} defaultValue={f.default as string | undefined} className={inputCls} />
                )}
              </>
            )}
            {"help" in f && f.help && <span className="mt-0.5 block text-[11.5px] text-muted">{f.help}</span>}
          </label>
        );
      })}
      <div className="flex items-center gap-3 sm:col-span-2">
        <button type="submit" disabled={busy} className={clsx(btn.base, btn.primary)}>
          {busy && <Spinner />}
          {submit}
        </button>
        {err && <span className="text-[12.5px] text-red-600">{err}</span>}
        {okMsg && !err && <span className="text-[12.5px] text-emerald-700">{okMsg}</span>}
      </div>
    </form>
  );
}

/** Collapsible panel used for "Add …" forms so pages stay compact on phones. */
export function Disclosure({ label, children, defaultOpen = false, tone = "secondary" }: { label: string; children: ReactNode; defaultOpen?: boolean; tone?: BtnTone }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} className={clsx(btn.base, btn[tone])}>
        {open ? "Close" : label}
      </button>
      {open && <div className="mt-3 rounded-xl border border-line bg-slate-50/60 p-4">{children}</div>}
    </div>
  );
}

export function Upload({ onUrl, accept = "image/*,video/mp4,video/webm,video/quicktime", label = "Upload file" }: { onUrl: (url: string) => void; accept?: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <label className={clsx(btn.base, btn.secondary, "cursor-pointer")}>
        {busy && <Spinner />}
        {label}
        <input
          type="file"
          accept={accept}
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            setErr(null);
            try {
              const fd = new FormData();
              fd.append("file", file);
              const r = await fetch("/api/upload", { method: "POST", body: fd });
              const j = (await r.json()) as { url?: string; error?: string };
              if (!r.ok || !j.url) throw new Error(j.error ?? "Upload failed");
              onUrl(j.url);
            } catch (e2) {
              setErr(e2 instanceof Error ? e2.message : String(e2));
            } finally {
              setBusy(false);
              e.target.value = "";
            }
          }}
        />
      </label>
      {err && <span className="mt-1 text-[11.5px] text-red-600">{err}</span>}
    </span>
  );
}
