export default function Loading() {
  return (
    <main
      className="mx-auto max-w-5xl px-4 py-10 sm:px-6"
      aria-busy="true"
    >
      <p role="status" className="text-sm text-slate-400">
        Memuat halaman...
      </p>
    </main>
  );
}
