export default function Loading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6"
    >
      <span className="sr-only">Memuat katalog…</span>
      <header className="space-y-3">
        <div className="h-3 w-36 animate-pulse rounded bg-slate-800" />
        <div className="h-9 w-72 animate-pulse rounded bg-slate-800" />
        <div className="h-5 w-full max-w-md animate-pulse rounded bg-slate-800" />
      </header>
      <section className="space-y-4">
        <div className="h-7 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-24 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/80" />
        <div className="h-7 w-48 animate-pulse rounded bg-slate-800" />
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="min-h-44 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
            >
              <div className="h-5 w-2/3 rounded bg-slate-800" />
              <div className="mt-4 h-4 w-full rounded bg-slate-800" />
              <div className="mt-2 h-4 w-4/5 rounded bg-slate-800" />
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
