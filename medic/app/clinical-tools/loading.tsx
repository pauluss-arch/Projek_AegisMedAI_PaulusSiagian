export default function ClinicalToolsLoading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6"
    >
      <span className="sr-only">Memuat perangkat klinis…</span>
      <div className="h-8 w-64 animate-pulse rounded bg-slate-800" />
      <div className="h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/80" />
    </main>
  );
}
