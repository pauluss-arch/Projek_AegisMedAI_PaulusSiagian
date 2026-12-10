export default function AssessmentDetailLoading() {
  return (
    <main
      aria-busy="true"
      className="mx-auto min-h-screen max-w-4xl space-y-6 px-4 py-8 sm:px-6"
    >
      <span className="sr-only">Memuat detail asesmen pasien…</span>
      <div className="h-6 w-48 animate-pulse rounded bg-slate-800" />
      <div className="space-y-2">
        <div className="h-4 w-40 animate-pulse rounded bg-slate-800" />
        <div className="h-9 w-72 animate-pulse rounded bg-slate-800" />
        <div className="h-4 w-56 animate-pulse rounded bg-slate-800" />
      </div>
      <div className="h-44 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
      <div className="h-56 animate-pulse rounded-xl border border-slate-800 bg-slate-900/60" />
    </main>
  );
}
