export type Peran = 'PENGGUNA' | 'ADMIN';

export type Pengguna = {
  id: string;
  peran: Peran;
};

export const IZIN = {
  'item:buat': ['PENGGUNA', 'ADMIN'],
  'item:kelola-semua': ['ADMIN'],
  'pengguna:lihat': ['ADMIN'],
  'pengguna:ubah-peran': ['ADMIN'],
} as const satisfies Record<string, readonly Peran[]>;

export type Izin = keyof typeof IZIN;

export function boleh(p: Pengguna, izin: Izin): boolean {
  const daftarPeran: readonly Peran[] = IZIN[izin];
  return daftarPeran.includes(p.peran);
}

export function cakupanItem(p: Pengguna): Record<string, never> | { pemilikId: string } {
  if (boleh(p, 'item:kelola-semua')) {
    return {};
  }
  return { pemilikId: p.id };
}
