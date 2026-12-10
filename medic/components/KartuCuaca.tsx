import { ambilCuaca } from '../lib/eksternal/cuaca';

export default async function KartuCuaca() {
  const cuaca = await ambilCuaca();

  if (!cuaca) {
    return (
      <p
        role="status"
        className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
      >
        Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.
      </p>
    );
  }

  const waktu = cuaca.waktu.split('T')[1]?.slice(0, 5) ?? cuaca.waktu;

  return (
    <p className="rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 text-sm text-slate-300">
      Suhu di sekitar kampus: {cuaca.suhuC} °C (data pukul {waktu} WIB, sumber Open-Meteo)
    </p>
  );
}
