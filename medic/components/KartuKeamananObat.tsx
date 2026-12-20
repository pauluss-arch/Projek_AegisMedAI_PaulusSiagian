import { ambilInfoObat } from '../lib/eksternal/obat';

export default async function KartuKeamananObat() {
  const info = await ambilInfoObat('amoxicillin');

  if (!info) {
    return (
      <p
        role="status"
        className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
      >
        Referensi keamanan obat OpenFDA belum tersedia saat ini. Katalog klinis tetap dapat digunakan.
      </p>
    );
  }

  return (
    <div className="rounded-xl border border-cyan-500/30 bg-slate-900/80 px-4 py-3 text-sm text-slate-300">
      <p className="font-medium text-cyan-200">
        Referensi Keamanan Obat (OpenFDA): {info.namaGenerik}
        {info.namaMerek ? ` (${info.namaMerek})` : ''}
      </p>
      <p className="mt-1 text-xs leading-5 text-slate-300">{info.peringatan}</p>
    </div>
  );
}
