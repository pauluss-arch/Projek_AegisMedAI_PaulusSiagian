export default function MasukLoading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto max-w-md space-y-5 px-4 py-12 sm:px-6"
    >
      <span className="sr-only">Memuat halaman masuk…</span>
      <div className="space-y-3">
        <div className="h-3 w-28 animate-pulse rounded bg-slate-800" />
        <div className="h-9 w-56 animate-pulse rounded bg-slate-800" />
        <div className="h-5 w-full animate-pulse rounded bg-slate-800" />
      </div>
      <div className="h-64 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/80" />
    </main>
  );
}
