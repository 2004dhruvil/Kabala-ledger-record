import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
      <h1 className="text-2xl font-bold text-stone-900">Page Not Found</h1>
      <p className="text-sm text-stone-600">The requested page does not exist.</p>
      <Link
        href="/"
        className="px-5 py-2.5 bg-emerald-700 text-white rounded-xl font-semibold text-sm"
      >
        Back to Dashboard
      </Link>
    </div>
  );
}

