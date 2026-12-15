import Link from "next/link";

/** Explains whether the page includes demonstration records and lets the operator switch. */
export function DemoScope({ scope }: { scope: { include: boolean; real: number; demo: number } }) {
  if (!scope.demo) return null;
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-2 rounded-lg border px-3.5 py-2 text-[13px] ${scope.include ? "border-red-200 bg-red-50 text-red-800" : "border-line bg-white text-muted"}`}>
      {scope.include ? (
        <>
          <b>Demonstration data shown.</b> {scope.demo} fictional companies (marked DEMO, using reserved .example domains) are included. They are not real prospects and can never be contacted.
          {scope.real > 0 && <Link href="?demo=0" className="font-medium underline">Show real data only</Link>}
        </>
      ) : (
        <>
          Showing real records only ({scope.real} companies). {scope.demo} demo records hidden. <Link href="?demo=1" className="font-medium underline">Include demo data</Link>
        </>
      )}
    </div>
  );
}
