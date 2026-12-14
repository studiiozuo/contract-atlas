"use client";
import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from "@tanstack/react-query";
import { toast } from "sonner";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown; form?: FormData }): Promise<T> {
  const r = await fetch(path, {
    method: init?.method ?? (init?.body || init?.form ? "POST" : "GET"),
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.form ?? (init?.body !== undefined ? JSON.stringify(init.body) : undefined),
    credentials: "same-origin",
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && typeof window !== "undefined" && !path.startsWith("/api/review")) {
    window.location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
  }
  if (!r.ok) throw new ApiError(r.status, (data as { error?: string }).error ?? `Request failed (${r.status})`);
  return data as T;
}

export function useApi<T>(path: string | null, opts: Omit<UseQueryOptions<T>, "queryKey" | "queryFn"> = {}) {
  return useQuery<T>({ queryKey: [path], queryFn: () => api<T>(path!), enabled: !!path, ...opts });
}

/** Mutation with toast feedback and cache invalidation of every query (keeps all views consistent). */
export function useAction<V, R = unknown>(fn: (v: V) => Promise<R>, opts: { success?: string | ((r: R, v: V) => string | null); onDone?: (r: R, v: V) => void; silent?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation<R, Error, V>({
    mutationFn: fn,
    onSuccess: (r, v) => {
      const msg = typeof opts.success === "function" ? opts.success(r, v) : opts.success;
      if (msg) toast.success(msg);
      opts.onDone?.(r, v);
      qc.invalidateQueries();
    },
    onError: (e) => {
      if (!opts.silent) toast.error(e.message);
    },
  });
}

export async function copyText(text: string, label = "Link copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(label);
  } catch {
    window.prompt("Copy this link", text);
  }
}
export const absUrl = (p: string) => (typeof window === "undefined" ? p : new URL(p, window.location.origin).toString());
