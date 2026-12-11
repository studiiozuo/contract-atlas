"use client";
// Tiny fetch helper for client islands. Throws with the server's message.
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) { super(message); }
}
export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, { ...rest, headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) }, body: json !== undefined ? JSON.stringify(json) : rest.body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "error", data.message ?? res.statusText, data.details);
  return data as T;
}
export function errText(e: unknown) {
  if (e instanceof ApiError) {
    const d = Array.isArray(e.details) ? e.details.map((x) => (typeof x === "string" ? x : (x as { message?: string; path?: string[] }).path?.join(".") + ": " + (x as { message?: string }).message)).join("\n") : "";
    return d ? `${e.message}\n${d}` : e.message;
  }
  return (e as Error).message ?? String(e);
}
