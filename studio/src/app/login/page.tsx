import { LoginForm } from "@/components/login-form";

export const metadata = { title: "Sign in — Studio Command Center" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-900 text-[13px] font-bold text-white">SC</span>
          <div>
            <div className="text-[15px] font-semibold">Studio Command Center</div>
            <div className="text-[12px] text-muted">Operator sign-in</div>
          </div>
        </div>
        <LoginForm next={safeNext} />
      </div>
    </div>
  );
}
