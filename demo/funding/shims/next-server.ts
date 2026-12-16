// Browser stand-in for next/server used by the interactive demo build.
export const NextResponse = {
  json: (data: unknown, init?: ResponseInit) => new Response(JSON.stringify(data), { ...init, headers: { "Content-Type": "application/json" } }),
};
export function after(fn: () => unknown) {
  void Promise.resolve().then(fn);
}
