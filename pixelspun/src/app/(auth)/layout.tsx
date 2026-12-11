export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid-bg flex min-h-dvh items-center justify-center p-4 safe-t">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="font-display text-3xl font-bold tracking-tight">PIXEL<span className="text-accent">SPUN</span></div>
          <div className="num mt-1 text-[11px] tracking-[0.3em] text-muted">TURN CONTENT INTO CAPITAL.</div>
        </div>
        {children}
      </div>
    </main>
  );
}
