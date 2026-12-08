import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto mt-24 max-w-md text-center">
      <div className="text-4xl font-semibold text-muted">404</div>
      <p className="mt-2 text-sm text-muted">That record or page doesn’t exist — it may have been removed or never imported.</p>
      <Link href="/" className="mt-4 inline-block text-sm text-accent hover:underline">Back to Command Center</Link>
    </div>
  );
}
